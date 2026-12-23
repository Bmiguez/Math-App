import { describe, it, expect } from 'vitest';
import { parseNumber, money, moneyCompact } from '../numbers.js';
import { generateQuestion, isCorrect, OPS, LEVELS, formatAnswer, timeLimitFor } from '../generator.js';
import { evaluate } from '../expr.js';
import { summarizeSession, promotedLevel, aggregateByOp, weakestOps, weeklyProgress, weekStart, weekDays } from '../stats.js';
import { mergeProfile } from '../store.js';

// Deterministic PRNG (mulberry32).
const seeded = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('parseNumber', () => {
  it.each([
    ['1.234,56', 1234.56], ['1234.5', 1234.5], ['1.500', 1500], ['0.500', 0.5], ['R$ 2,5 mi', 2.5e6],
    ['15k', 15000], ['37,5%', 37.5], ['-12', -12], ['3 mil', 3000], ['1.234.567', 1234567], ['12,', 12],
  ])('%s -> %s', (raw, expected) => expect(parseNumber(raw)).toBeCloseTo(expected, 6));
  it.each(['', 'abc', '1,2,3', '--1', '.'])('rejects %s', (raw) => expect(parseNumber(raw)).toBeNull());
});

describe('format', () => {
  it('money', () => {
    expect(money(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(money(100)).toBe('R$ 100');
    expect(moneyCompact(2_500_000)).toBe('R$ 2,5 mi');
  });
});

describe('generator', () => {
  it('produces valid, self-consistent questions for every level and op', () => {
    const rng = seeded(42);
    for (const { n } of LEVELS) {
      for (const op of Object.keys(OPS)) {
        for (let i = 0; i < 200; i++) {
          const q = generateQuestion(n, { op, rng });
          expect(q.op).toBe(op);
          expect(Number.isFinite(q.answer)).toBe(true);
          expect(q.prompt.length).toBeGreaterThan(10);
          expect(q.prompt).not.toMatch(/NaN|undefined|Infinity/);
          expect(q.steps.join(' ')).not.toMatch(/NaN|undefined|Infinity/);
          expect(q.tip, `${op} level ${n}`).toBeTruthy();
          expect(q.tip).not.toMatch(/NaN|undefined|Infinity/);
          expect(isCorrect(q, q.answer)).toBe(true);
          // The displayed answer must itself be accepted when typed back.
          expect(isCorrect(q, parseNumber(formatAnswer(q).replace(/ (dias|unidades|h)$/, '')))).toBe(true);
          expect(isCorrect(q, q.answer + Math.max(1, Math.abs(q.answer) * 0.05))).toBe(false);
        }
      }
    }
  });

  it('level 1 percentages stay within spec (≤ R$ 1.000, simple rates)', () => {
    const rng = seeded(7);
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion(1, { op: 'percent', rng });
      const [p, v] = q.expr.split(' × ');
      expect(['10%', '20%', '25%', '50%', '5%']).toContain(p);
      expect(parseNumber(v)).toBeLessThanOrEqual(1000);
    }
  });

  it('uses the level mix when no op is forced', () => {
    const rng = seeded(1);
    const ops = new Set(Array.from({ length: 300 }, () => generateQuestion(4, { rng }).op));
    expect(ops.has('sequence')).toBe(true);
  });
});

// Independent check: plug the answer into both sides of the displayed equation.
function side(text, x) {
  const js = text
    .replace(/\./g, '').replace(/,/g, '.')
    .replace(/([\d.]+) mil/g, '($1*1000)')
    .replace(/([\d.]+)\(/g, '$1*(')
    .replace(/([\d.]+)x/g, '$1*x')
    .replace(/−/g, '-').replace(/÷/g, '/');
  return Function('x', `return ${js}`)(x);
}

describe('equations', () => {
  it('the answer solves the displayed equation at every level', () => {
    const rng = seeded(11);
    for (const { n } of LEVELS) {
      for (let i = 0; i < 1000; i++) {
        const q = generateQuestion(n, { op: 'equation', rng });
        const [l, r] = q.equation.split(' = ');
        const [a, b] = [side(l, q.answer), side(r, q.answer)];
        expect(Math.abs(a - b), `${q.equation} | x = ${q.answer}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(b)));
        expect(q.answer).toBeGreaterThan(0);
        expect(Number.isInteger(q.answer)).toBe(true);
        expect(q.equation).not.toMatch(/(?:^|\s)-|[+−] 0(\s|$)/);
      }
    }
  });

  it('checks shown in the steps are true equalities', () => {
    const rng = seeded(5);
    for (const { n } of LEVELS) {
      for (let i = 0; i < 500; i++) {
        const q = generateQuestion(n, { op: 'equation', rng });
        const check = q.steps.at(-1).replace('Confira: ', '');
        for (const part of check.split(' e ').filter((p) => !/^[AB] = /.test(p))) {
          const [l, r] = part.split(' = ').map((t) => side(t.replace(/×/g, '*'), 0));
          expect(l, check).toBeCloseTo(r, 4);
        }
      }
    }
  });

  it('time limits stay within 5–10 seconds', () => {
    for (const { n } of LEVELS) for (const op of Object.keys(OPS)) {
      expect(timeLimitFor(n, op)).toBeGreaterThanOrEqual(5);
      expect(timeLimitFor(n, op)).toBeLessThanOrEqual(10);
    }
  });
});

describe('evaluate', () => {
  it.each([
    ['20% de 500 - 50', 50], ['500 - 10%', 450], ['1.200 + 15%', 1380], ['2,5mi / 12', 208333.3333],
    ['(3 + 2) x 4', 20], ['1.000 × 1,1 × 0,9', 990], ['-5 + 3', -2], ['10% × 200', 20], ['R$ 300 ÷ 3', 100],
  ])('%s = %s', (e, v) => expect(evaluate(e)).toBeCloseTo(v, 3));
  it('throws on bad input', () => {
    expect(() => evaluate('5 +')).toThrow();
    expect(() => evaluate('5 / 0')).toThrow();
    expect(() => evaluate('abc')).toThrow();
  });
});

describe('stats', () => {
  const attempts = (n, correct, op = 'percent') =>
    Array.from({ length: n }, (_, i) => ({ op, ms: 3000, correct: i < correct }));

  it('advances the recommended level at >= 85% with >= 10 questions at or above it', () => {
    const s = summarizeSession({ id: 'a', startedAt: 0, endedAt: 1, level: 2, mode: 'timed', attempts: attempts(20, 17) });
    expect(promotedLevel(s, 2)).toBe(3);
    expect(promotedLevel(s, 1)).toBe(3); // trained above the recommendation
    expect(promotedLevel(s, 3)).toBeNull(); // below the recommendation
    const low = summarizeSession({ id: 'b', startedAt: 0, endedAt: 1, level: 2, mode: 'timed', attempts: attempts(20, 16) });
    expect(promotedLevel(low, 2)).toBeNull();
    const short = summarizeSession({ id: 'c', startedAt: 0, endedAt: 1, level: 2, mode: 'timed', attempts: attempts(5, 5) });
    expect(promotedLevel(short, 2)).toBeNull();
    const drill = summarizeSession({ id: 'd', startedAt: 0, endedAt: 1, level: 2, mode: 'timed', focusOp: 'margin', attempts: attempts(10, 10) });
    expect(promotedLevel(drill, 2)).toBeNull();
    const top = summarizeSession({ id: 'e', startedAt: 0, endedAt: 1, level: 5, mode: 'timed', attempts: attempts(10, 10) });
    expect(promotedLevel(top, 5)).toBeNull();
  });

  it('finds the weakest operations', () => {
    const s1 = summarizeSession({ id: 'a', startedAt: 0, endedAt: 1, level: 1, mode: 'timed', attempts: [...attempts(10, 9), ...attempts(10, 4, 'margin')] });
    const weak = weakestOps(aggregateByOp([s1]));
    expect(weak[0].op).toBe('margin');
    expect(weak[0].accuracy).toBeCloseTo(0.4);
  });

  it('splits the current week by day', () => {
    const now = new Date(2026, 0, 14, 12); // Wednesday
    const at = (d) => new Date(2026, 0, d, 9).getTime();
    expect(weekDays([{ endedAt: at(12), total: 10 }, { endedAt: at(14), total: 5 }, { endedAt: at(14), total: 7 }, { endedAt: at(11), total: 99 }], now))
      .toEqual([10, 0, 12, 0, 0, 0, 0]);
  });

  it('weekly progress counts questions since Monday', () => {
    const now = new Date('2026-09-30T12:00:00'); // Wednesday
    const start = weekStart(now);
    expect(new Date(start).getDay()).toBe(1);
    const sessions = [{ endedAt: start + 1000, total: 20 }, { endedAt: start - 1000, total: 50 }];
    expect(weeklyProgress(sessions, 100, now)).toMatchObject({ done: 20, ratio: 0.2 });
  });
});

describe('mergeProfile', () => {
  it('keeps the max level and newest goal', () => {
    const local = { level: 3, weeklyGoal: 100, goalUpdatedAt: 50, cursor: 4 };
    expect(mergeProfile(local, { level: 2, weeklyGoal: 300, goalUpdatedAt: 60 })).toEqual({ level: 3, weeklyGoal: 300, goalUpdatedAt: 60, cursor: 4 });
    expect(mergeProfile(local, { level: 4, weeklyGoal: 300, goalUpdatedAt: 10 })).toEqual({ level: 4, weeklyGoal: 100, goalUpdatedAt: 50, cursor: 4 });
  });
});
