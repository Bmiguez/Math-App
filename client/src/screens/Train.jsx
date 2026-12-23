import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Drill from './Drill.jsx';
import { LEVELS, OPS, levelInfo, MAX_LEVEL, PROMOTION_ACCURACY, PROMOTION_MIN_QUESTIONS, timeLimitFor } from '../lib/generator.js';
import { summarizeSession, promotedLevel, aggregateByOp, weeklyProgress, weekDays, accuracy } from '../lib/stats.js';
import { SegThumb, CountUp } from '../components/Motion.jsx';
import OpIcon from '../components/OpIcon.jsx';
import Ring from '../components/Ring.jsx';
import WeekCard from '../components/WeekCard.jsx';
import { fmt, formatMs } from '../lib/numbers.js';

const PREFS_KEY = 'ca.trainPrefs';
const MIN_SAVED_ATTEMPTS = 3;
const OP_ORDER = ['equation', ...Object.keys(OPS).filter((op) => op !== 'equation')];

function loadPrefs() {
  try {
    return { mode: 'timed', count: 10, level: null, ...JSON.parse(localStorage.getItem(PREFS_KEY)) };
  } catch {
    return { mode: 'timed', count: 10, level: null };
  }
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

export default function Train({ data, onImmersive }) {
  const { profile, sessions } = data;
  const [prefs, setPrefs] = useState(loadPrefs);
  const [run, setRun] = useState(null); // { level, mode, count, focusOp, key }
  const [summary, setSummary] = useState(null);

  const updatePrefs = (patch) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const agg = useMemo(() => aggregateByOp(sessions), [sessions]);
  const week = weeklyProgress(sessions, profile.weeklyGoal);
  // Any level can be chosen; without a saved choice, start at the recommended one.
  const selectedLevel = prefs.level || profile.level;
  const setLevel = (n) => updatePrefs({ level: n });
  const info = levelInfo(selectedLevel);

  // The drill is a focused task: hide page title and tab bar while it runs.
  useEffect(() => {
    onImmersive?.(!!run);
    return () => onImmersive?.(false);
  }, [run, onImmersive]);

  // Each step of the flow opens at the top.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [run, summary]);

  const start = (focusOp = null) => {
    setSummary(null);
    setRun({ level: selectedLevel, mode: prefs.mode, count: prefs.count, focusOp, key: Date.now() });
  };

  const finish = async (attempts, startedAt) => {
    const current = run;
    setRun(null);
    if (attempts.length < MIN_SAVED_ATTEMPTS) return;
    const s = summarizeSession({
      id: newId(), startedAt, endedAt: Date.now(), level: current.level, mode: current.mode, focusOp: current.focusOp, attempts,
    });
    const newLevel = promotedLevel(s, profile.level);
    await data.addSession(s, newLevel);
    setSummary({ session: s, attempts, newLevel, run: current, recommended: profile.level });
  };

  if (run) {
    return (
      <Drill
        key={run.key} level={run.level} mode={run.mode} count={run.count} focusOp={run.focusOp}
        onFinish={finish} onQuit={finish}
      />
    );
  }

  if (summary) {
    const again = (level) => {
      setLevel(level);
      setRun({ ...summary.run, level, key: Date.now() });
      setSummary(null);
    };
    return <Summary summary={summary} onAgain={again} onBack={() => setSummary(null)} />;
  }

  const limit = info.timeLimit;
  const eqLimit = timeLimitFor(selectedLevel, 'equation');

  return (
    <div className="stack">
      <section className="hero" aria-label="Próximo treino">
        <span key={`n${selectedLevel}`} className="hero-num" aria-hidden="true">{selectedLevel}</span>
        <div className="hero-tag">
          {selectedLevel === profile.level ? 'Nível recomendado para você' : `Recomendado para você: nível ${profile.level}`}
        </div>
        <div key={selectedLevel} className="text-swap hero-text">
          <h2>{info.name}</h2>
          <p>{info.desc}.</p>
        </div>
        <div className="segmented on-hero" role="group" aria-label="Nível de dificuldade">
          <SegThumb />
          {LEVELS.map((l) => (
            <button
              key={l.n} type="button" aria-pressed={selectedLevel === l.n} onClick={() => setLevel(l.n)}
              aria-label={`Nível ${l.n}: ${l.name}${l.n === profile.level ? ' (recomendado)' : ''}`}
            >
              {l.n}
              {l.n === profile.level && selectedLevel !== l.n && <span className="mark" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-hero btn-block" onClick={() => start()}>Começar treino</button>
        <p className="hero-note">
          {profile.level < MAX_LEVEL
            ? `Acerte ${fmt(PROMOTION_ACCURACY * 100, 0)}% em ${PROMOTION_MIN_QUESTIONS} ou mais questões para avançar a recomendação.`
            : 'Você chegou ao nível máximo recomendado.'}
        </p>
      </section>

      <div className="card">
        <div className="section-row">
          <h2>Treinar uma operação</h2>
          <span className="footnote">no nível {selectedLevel}</span>
        </div>
        <div className="op-grid">
          {OP_ORDER.map((op) => {
            const a = agg[op];
            const acc = a && a.n >= 3 ? a.correct / a.n : null;
            return (
              <button key={op} type="button" className="op-tile" onClick={() => start(op)}>
                <OpIcon op={op} />
                <span className="op-name">{OPS[op]}</span>
                <span className="op-acc" data-low={acc != null && acc < 0.7}>{acc == null ? 'Sem dados' : `${fmt(acc * 100, 0)}% de acerto`}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Ajustes do treino</h2>
          <span className="group-label">Modo</span>
          <div className="segmented" role="group" aria-label="Modo">
            <SegThumb />
            <button type="button" aria-pressed={prefs.mode === 'timed'} onClick={() => updatePrefs({ mode: 'timed' })}>
              Contra-relógio
            </button>
            <button type="button" aria-pressed={prefs.mode === 'practice'} onClick={() => updatePrefs({ mode: 'practice' })}>
              Treino livre
            </button>
          </div>
          <p key={`${prefs.mode}-${selectedLevel}`} className="footnote text-swap" style={{ margin: '8px 4px 0' }}>
            {prefs.mode === 'timed'
              ? `${limit} segundos por questão no nível ${selectedLevel}${eqLimit !== limit ? `; ${eqLimit} nas equações` : ''}.`
              : 'Sem limite de tempo; o cronômetro mede sua velocidade.'}
          </p>
          <span className="group-label" style={{ marginTop: 16 }}>Questões</span>
          <div className="segmented" role="group" aria-label="Número de questões">
            <SegThumb />
            {[10, 20, 30].map((n) => (
              <button key={n} type="button" aria-pressed={prefs.count === n} onClick={() => updatePrefs({ count: n })}>{n}</button>
            ))}
          </div>
        </div>
        <WeekCard week={week} days={weekDays(sessions)} />
      </div>
    </div>
  );
}

function Summary({ summary, onAgain, onBack }) {
  const { session: s, attempts, newLevel, recommended } = summary;
  const errors = attempts.filter((a) => !a.correct);
  const acc = accuracy(s);
  return (
    <div className="stack">
      {newLevel && (
        <div className="alert alert-ok" role="status">
          <strong>Nível {newLevel} recomendado:</strong> {levelInfo(newLevel).name}. Você atingiu {fmt(PROMOTION_ACCURACY * 100, 0)}%+ nesta sessão.
        </div>
      )}
      <section className="hero hero-result" aria-label="Resultado">
        <div className="hero-tag">Nível {s.level} · {s.mode === 'timed' ? 'Contra-relógio' : 'Treino livre'}{s.focusOp ? ` · ${OPS[s.focusOp]}` : ''}</div>
        <div className="result-body">
          <Ring ratio={acc} size={148} stroke={14} label={`Acurácia de ${fmt(acc * 100, 0)}%`}>
            <strong className="ring-big"><CountUp value={acc * 100} format={(v) => `${fmt(v, 0)}%`} /></strong>
            <span className="ring-small">acurácia</span>
          </Ring>
          <dl className="hero-stats">
            <div><dt>Acertos</dt><dd><CountUp value={s.correct} format={(v) => `${Math.round(v)}/${s.total}`} /></dd></div>
            <div><dt>Tempo médio</dt><dd><CountUp value={s.totalMs / s.total} format={formatMs} /></dd></div>
            <div><dt>Tempo total</dt><dd><CountUp value={s.totalMs} format={formatMs} /></dd></div>
          </dl>
        </div>
        {!newLevel && !s.focusOp && s.level >= recommended && s.level < MAX_LEVEL && s.total >= PROMOTION_MIN_QUESTIONS && acc < PROMOTION_ACCURACY && (
          <p className="hero-note" style={{ margin: 0 }}>Faltou {fmt((PROMOTION_ACCURACY - acc) * 100, 0)} p.p. para avançar de nível.</p>
        )}
        <div className="btn-row" style={{ marginTop: 16 }}>
          {newLevel ? (
            <>
              <button type="button" className="btn btn-hero" onClick={() => onAgain(newLevel)}>Treinar no nível {newLevel}</button>
              <button type="button" className="btn" onClick={() => onAgain(s.level)}>Repetir nível {s.level}</button>
            </>
          ) : (
            <button type="button" className="btn btn-hero" onClick={() => onAgain(s.level)}>Treinar de novo</button>
          )}
          <button type="button" className="btn" onClick={onBack}>Voltar</button>
        </div>
      </section>

      <div className="card">
        <h2>Por operação</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Operação</th><th className="r">Acertos</th><th className="r">Acurácia</th><th className="r">Tempo médio</th></tr></thead>
            <tbody>
              {Object.entries(s.byOp).map(([op, v]) => (
                <tr key={op}>
                  <td><span className="op-cell"><OpIcon op={op} size={26} />{OPS[op]}</span></td>
                  <td className="r">{v.correct}/{v.n}</td>
                  <td className="r">{fmt((v.correct / v.n) * 100, 0)}%</td>
                  <td className="r">{formatMs(v.ms / v.n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="card">
          <h2>Revise os erros</h2>
          <ul className="error-list">
            {errors.map((a, i) => (
              <li key={i}>
                <OpIcon op={a.op} size={30} />
                <div>
                <div>{a.prompt}</div>
                <div className="small" style={{ marginTop: 4 }}>
                  <span className="tag-err">{a.timeout ? 'Tempo esgotado' : `Você: ${a.givenText}`}</span>
                  <span className="muted"> · </span>
                  <span className="tag-ok">Correto: {a.answer}</span>
                </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
