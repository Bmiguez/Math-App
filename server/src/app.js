import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { openDb } from './db.js';
import {
  hashPassword, verifyPassword, hashToken, newToken, newId, normalizeEmail, validateCredentials, rateLimiter,
} from './auth.js';

const OPS = new Set(['percent', 'margin', 'mult', 'div', 'addsub', 'proportion', 'interest', 'sequence', 'equation']);
const MODES = new Set(['practice', 'timed']);
const MAX_LEVEL = 5;
const MAX_SYNC_BATCH = 500;

const nonNeg = (v) => Number.isFinite(v) && v >= 0;
const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Returns a clean session summary or null if the payload is invalid. */
export function sanitizeSession(s) {
  if (!s || typeof s !== 'object') return null;
  if (typeof s.id !== 'string' || !/^[\w-]{8,64}$/.test(s.id)) return null;
  if (!nonNeg(s.startedAt) || !nonNeg(s.endedAt)) return null;
  if (!intIn(s.level, 1, MAX_LEVEL) || !MODES.has(s.mode)) return null;
  if (s.focusOp != null && !OPS.has(s.focusOp)) return null;
  if (!intIn(s.total, 0, 1000) || !intIn(s.correct, 0, s.total) || !nonNeg(s.totalMs)) return null;
  if (!s.byOp || typeof s.byOp !== 'object') return null;
  const byOp = {};
  for (const [op, v] of Object.entries(s.byOp)) {
    if (!OPS.has(op) || !v || !intIn(v.n, 0, 1000) || !intIn(v.correct, 0, v.n) || !nonNeg(v.ms)) return null;
    byOp[op] = { n: v.n, correct: v.correct, ms: v.ms };
  }
  return {
    id: s.id,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    level: s.level,
    mode: s.mode,
    focusOp: s.focusOp ?? null,
    total: s.total,
    correct: s.correct,
    totalMs: s.totalMs,
    byOp,
  };
}

export function createApp({ dbFile = ':memory:', staticDir } = {}) {
  const db = openDb(dbFile);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    insertUser: db.prepare('INSERT INTO users (id, email, pw_hash, created_at) VALUES (?, ?, ?, ?)'),
    insertToken: db.prepare('INSERT INTO tokens (hash, user_id, created_at, last_used_at) VALUES (?, ?, ?, ?)'),
    tokenUser: db.prepare(
      'SELECT u.id, u.email, t.last_used_at FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ?',
    ),
    touchToken: db.prepare('UPDATE tokens SET last_used_at = ? WHERE hash = ?'),
    deleteToken: db.prepare('DELETE FROM tokens WHERE hash = ?'),
    insertProfile: db.prepare('INSERT OR IGNORE INTO profiles (user_id) VALUES (?)'),
    getProfile: db.prepare('SELECT level, weekly_goal, goal_updated_at FROM profiles WHERE user_id = ?'),
    updateProfile: db.prepare(
      'UPDATE profiles SET level = ?, weekly_goal = ?, goal_updated_at = ? WHERE user_id = ?',
    ),
    insertSession: db.prepare(
      'INSERT OR IGNORE INTO sessions (user_id, id, ended_at, data) VALUES (?, ?, ?, ?)',
    ),
    sessionsSince: db.prepare(
      'SELECT seq, data FROM sessions WHERE user_id = ? AND seq > ? ORDER BY seq',
    ),
  };

  const loginLimit = rateLimiter({ windowMs: 15 * 60_000, max: 20 });

  const profileOf = (userId) => {
    const p = q.getProfile.get(userId);
    return { level: p.level, weeklyGoal: p.weekly_goal, goalUpdatedAt: p.goal_updated_at };
  };

  const issueToken = (userId) => {
    const token = newToken();
    const now = Date.now();
    q.insertToken.run(hashToken(token), userId, now, now);
    return token;
  };

  const requireAuth = (req, res, next) => {
    const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
    const row = m && q.tokenUser.get(hashToken(m[1]));
    if (!row) return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    const now = Date.now();
    // Persistent session: tokens don't expire, but track usage (write at most once per hour).
    if (now - row.last_used_at > 3_600_000) q.touchToken.run(now, hashToken(m[1]));
    req.user = { id: row.id, email: row.email };
    req.tokenHash = hashToken(m[1]);
    next();
  };

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.post('/api/auth/register', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    const err = validateCredentials(email, password);
    if (err) return res.status(400).json({ error: err });
    if (!loginLimit(`reg:${req.ip}`)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
    if (q.userByEmail.get(email)) return res.status(409).json({ error: 'Este email já está cadastrado.' });
    const id = newId();
    q.insertUser.run(id, email, await hashPassword(password), Date.now());
    q.insertProfile.run(id);
    res.status(201).json({ token: issueToken(id), user: { id, email }, profile: profileOf(id) });
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? '');
    if (!loginLimit(`login:${req.ip}:${email}`)) {
      return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    const user = q.userByEmail.get(email);
    if (!user || !(await verifyPassword(password, user.pw_hash))) {
      return res.status(401).json({ error: 'Email ou senha incorretos.' });
    }
    q.insertProfile.run(user.id);
    res.json({ token: issueToken(user.id), user: { id: user.id, email: user.email }, profile: profileOf(user.id) });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    q.deleteToken.run(req.tokenHash);
    res.status(204).end();
  });

  app.get('/api/me', requireAuth, (req, res) => {
    res.json({ user: req.user, profile: profileOf(req.user.id) });
  });

  /**
   * Bidirectional sync. The client pushes sessions it hasn't uploaded yet
   * (idempotent by id) plus its profile, and pulls every session stored after
   * its cursor. Level merges by max (it only goes up); the weekly goal is
   * last-write-wins by goalUpdatedAt.
   */
  app.post('/api/sync', requireAuth, (req, res) => {
    const { sessions = [], profile, since = 0 } = req.body || {};
    if (!Array.isArray(sessions) || sessions.length > MAX_SYNC_BATCH) {
      return res.status(400).json({ error: 'Lote de sincronização inválido.' });
    }
    const userId = req.user.id;
    const clean = sessions.map(sanitizeSession);
    const rejected = sessions.filter((_, i) => !clean[i]).map((s) => s?.id).filter(Boolean);

    db.exec('BEGIN');
    try {
      for (const s of clean) {
        if (s) q.insertSession.run(userId, s.id, s.endedAt, JSON.stringify(s));
      }
      const current = profileOf(userId);
      const merged = { ...current };
      if (profile && typeof profile === 'object') {
        if (intIn(profile.level, 1, MAX_LEVEL)) merged.level = Math.max(current.level, profile.level);
        if (intIn(profile.weeklyGoal, 1, 10_000) && nonNeg(profile.goalUpdatedAt)
          && profile.goalUpdatedAt > current.goalUpdatedAt) {
          merged.weeklyGoal = profile.weeklyGoal;
          merged.goalUpdatedAt = profile.goalUpdatedAt;
        }
      }
      q.updateProfile.run(merged.level, merged.weeklyGoal, merged.goalUpdatedAt, userId);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const rows = q.sessionsSince.all(userId, Number.isInteger(since) && since >= 0 ? since : 0);
    res.json({
      sessions: rows.map((r) => JSON.parse(r.data)),
      cursor: rows.length ? rows[rows.length - 1].seq : since,
      profile: profileOf(userId),
      rejected,
    });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Não encontrado.' }));

  if (staticDir && existsSync(staticDir)) {
    app.use(express.static(staticDir, {
      setHeaders(res, file) {
        // The service worker and HTML must always revalidate; hashed assets can be cached forever.
        if (/\/assets\//.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno.' });
  });

  return { app, db };
}
