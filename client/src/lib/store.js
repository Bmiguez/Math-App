// Offline-first persistence (IndexedDB) and server synchronization.
import { openDB } from 'idb';
import { DEFAULT_WEEKLY_GOAL } from './stats.js';

const AUTH_KEY = 'ca.auth';

/** Standalone build: no server, no login; data stays in this browser. */
export const LOCAL_MODE = import.meta.env?.VITE_LOCAL_MODE === '1';
export const LOCAL_AUTH = { user: { id: 'local', email: 'Este navegador' }, token: null };
const API = import.meta.env?.VITE_API_URL ?? '/api';

// ---------- auth (small, synchronous, read at boot) ----------
export function loadAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY)) || null;
  } catch {
    return null;
  }
}

export function saveAuth(auth) {
  try {
    if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* storage unavailable: session lasts until the tab closes */
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(path, { body, token, method = 'POST', timeoutMs = 10_000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API + path, {
      method,
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(data?.error || `Erro ${res.status}`, res.status);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Sem conexão com o servidor.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export const authApi = {
  register: (email, password) => api('/auth/register', { body: { email, password } }),
  login: (email, password) => api('/auth/login', { body: { email, password } }),
  logout: (token) => api('/auth/logout', { token }).catch(() => null),
};

// ---------- per-user IndexedDB ----------
export function defaultProfile() {
  return { level: 1, weeklyGoal: DEFAULT_WEEKLY_GOAL, goalUpdatedAt: 0, cursor: 0, lastSyncAt: 0 };
}

/** In-memory fallback when the browser blocks IndexedDB (private mode, previews). */
function memoryStore() {
  const sessions = new Map();
  const outbox = new Map();
  let profile = null;
  return {
    memory: true,
    allSessions: async () => [...sessions.values()],
    getProfile: async () => ({ ...defaultProfile(), ...(profile || {}) }),
    setProfile: async (p) => { profile = p; },
    addSession: async (s) => { sessions.set(s.id, s); outbox.set(s.id, s); },
    pending: async () => [...outbox.values()],
    pendingCount: async () => outbox.size,
    applySync: async (sentIds, remote) => {
      sentIds.forEach((id) => outbox.delete(id));
      remote.forEach((s) => sessions.set(s.id, s));
    },
    close() {},
  };
}

export async function openUserStore(userId) {
  try {
    return await openIdbStore(userId);
  } catch {
    return memoryStore();
  }
}

async function openIdbStore(userId) {
  const db = await openDB(`calculo-agil-${userId}`, 1, {
    upgrade(d) {
      d.createObjectStore('sessions', { keyPath: 'id' });
      d.createObjectStore('outbox', { keyPath: 'id' });
      d.createObjectStore('kv');
    },
  });

  return {
    db,
    async allSessions() {
      return db.getAll('sessions');
    },
    async getProfile() {
      return { ...defaultProfile(), ...((await db.get('kv', 'profile')) || {}) };
    },
    async setProfile(profile) {
      await db.put('kv', profile, 'profile');
    },
    /** Stores a finished session and queues it for upload in one transaction. */
    async addSession(session) {
      const tx = db.transaction(['sessions', 'outbox'], 'readwrite');
      await Promise.all([tx.objectStore('sessions').put(session), tx.objectStore('outbox').put(session), tx.done]);
    },
    async pending() {
      return db.getAll('outbox');
    },
    async pendingCount() {
      return db.count('outbox');
    },
    async applySync(sentIds, remoteSessions) {
      const tx = db.transaction(['sessions', 'outbox'], 'readwrite');
      const sessions = tx.objectStore('sessions');
      const outbox = tx.objectStore('outbox');
      for (const id of sentIds) outbox.delete(id);
      for (const s of remoteSessions) sessions.put(s);
      await tx.done;
    },
    close() {
      db.close();
    },
  };
}

/** Local merge rules, mirrored on the server. */
export function mergeProfile(local, remote) {
  const merged = { ...local, level: Math.max(local.level, remote.level) };
  if (remote.goalUpdatedAt > local.goalUpdatedAt) {
    merged.weeklyGoal = remote.weeklyGoal;
    merged.goalUpdatedAt = remote.goalUpdatedAt;
  }
  return merged;
}

/**
 * Pushes queued sessions and the profile, pulls new remote sessions.
 * Returns the merged profile, or throws ApiError (status 0 = offline).
 */
export async function syncNow(store, token) {
  const pending = await store.pending();
  const profile = await store.getProfile();
  const res = await api('/sync', {
    token,
    timeoutMs: 15_000,
    body: {
      since: profile.cursor,
      sessions: pending,
      profile: { level: profile.level, weeklyGoal: profile.weeklyGoal, goalUpdatedAt: profile.goalUpdatedAt },
    },
  });
  // Rejected sessions are dropped from the outbox too: they would be refused forever.
  await store.applySync(pending.map((s) => s.id), res.sessions);
  // Re-read in case the profile changed locally while the request was in flight.
  const latest = await store.getProfile();
  const merged = { ...mergeProfile(latest, res.profile), cursor: res.cursor, lastSyncAt: Date.now() };
  await store.setProfile(merged);
  return merged;
}
