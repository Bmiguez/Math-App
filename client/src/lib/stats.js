// Session summaries, progression and dashboard aggregates.
import { MAX_LEVEL, OPS, PROMOTION_ACCURACY, PROMOTION_MIN_QUESTIONS } from './generator.js';

export const HISTORY_SIZE = 20;
export const DEFAULT_WEEKLY_GOAL = 150; // questions per week

/** Builds a persisted session summary from the attempts of a finished session. */
export function summarizeSession({ id, startedAt, endedAt, level, mode, focusOp = null, attempts }) {
  const byOp = {};
  let correct = 0;
  let totalMs = 0;
  for (const a of attempts) {
    const o = (byOp[a.op] ||= { n: 0, correct: 0, ms: 0 });
    o.n += 1;
    o.ms += a.ms;
    if (a.correct) {
      o.correct += 1;
      correct += 1;
    }
    totalMs += a.ms;
  }
  return {
    id,
    startedAt,
    endedAt,
    level,
    mode,
    focusOp,
    total: attempts.length,
    correct,
    totalMs,
    byOp,
  };
}

export function accuracy(s) {
  return s.total ? s.correct / s.total : 0;
}

/**
 * Promotion rule: any level can be trained, and the recommended level advances
 * when a regular session (not an operation drill) at or above it reaches 85%+
 * with enough questions. Returns the new recommended level, or null.
 */
export function promotedLevel(session, currentLevel) {
  const ok = (
    !session.focusOp &&
    session.level >= currentLevel &&
    session.level < MAX_LEVEL &&
    session.total >= PROMOTION_MIN_QUESTIONS &&
    accuracy(session) >= PROMOTION_ACCURACY
  );
  return ok ? session.level + 1 : null;
}

export function sortByDate(sessions) {
  return [...sessions].sort((a, b) => a.endedAt - b.endedAt);
}

export function recentSessions(sessions, n = HISTORY_SIZE) {
  return sortByDate(sessions).slice(-n);
}

export function aggregateByOp(sessions) {
  const agg = {};
  for (const s of sessions) {
    for (const [op, v] of Object.entries(s.byOp || {})) {
      const o = (agg[op] ||= { n: 0, correct: 0, ms: 0 });
      o.n += v.n;
      o.correct += v.correct;
      o.ms += v.ms;
    }
  }
  return agg;
}

/** Operations ordered from worst to best accuracy (min sample size). */
export function weakestOps(agg, minSample = 3) {
  return Object.entries(agg)
    .filter(([op, v]) => OPS[op] && v.n >= minSample)
    .map(([op, v]) => ({ op, label: OPS[op], n: v.n, accuracy: v.correct / v.n, avgMs: v.ms / v.n }))
    .sort((a, b) => a.accuracy - b.accuracy || b.avgMs - a.avgMs);
}

export function totals(sessions) {
  let total = 0;
  let correct = 0;
  let ms = 0;
  for (const s of sessions) {
    total += s.total;
    correct += s.correct;
    ms += s.totalMs;
  }
  return { sessions: sessions.length, total, correct, accuracy: total ? correct / total : 0, avgMs: total ? ms / total : NaN };
}

/** Monday 00:00 local time of the week containing `date`. */
export function weekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function weeklyProgress(sessions, goal, now = new Date()) {
  const start = weekStart(now);
  const week = sessions.filter((s) => s.endedAt >= start);
  const done = week.reduce((acc, s) => acc + s.total, 0);
  return { done, goal, ratio: goal ? Math.min(done / goal, 1) : 0, sessions: week.length };
}

/** Questions answered on each day of the current week, Monday first. */
export function weekDays(sessions, now = new Date()) {
  const start = weekStart(now);
  const days = Array(7).fill(0);
  for (const s of sessions) {
    if (s.endedAt >= start) days[(new Date(s.endedAt).getDay() + 6) % 7] += s.total;
  }
  return days;
}

/** Per-session speed/accuracy series for charts (oldest first). */
export function speedSeries(sessions, n = HISTORY_SIZE) {
  return recentSessions(sessions, n).map((s) => ({
    id: s.id,
    endedAt: s.endedAt,
    avgMs: s.total ? s.totalMs / s.total : NaN,
    accuracy: accuracy(s),
    level: s.level,
  }));
}
