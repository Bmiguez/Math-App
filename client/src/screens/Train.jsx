import { useEffect, useMemo, useState } from 'react';
import Drill from './Drill.jsx';
import { LEVELS, OPS, levelInfo, MAX_LEVEL, PROMOTION_ACCURACY, PROMOTION_MIN_QUESTIONS } from '../lib/generator.js';
import { summarizeSession, promotedLevel, aggregateByOp, weakestOps, weeklyProgress, accuracy } from '../lib/stats.js';
import { SegThumb, CountUp } from '../components/Motion.jsx';
import { fmt, formatMs } from '../lib/numbers.js';

const PREFS_KEY = 'ca.trainPrefs';
const MIN_SAVED_ATTEMPTS = 3;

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

  const weak = useMemo(() => weakestOps(aggregateByOp(sessions)).filter((w) => w.accuracy < 0.9).slice(0, 3), [sessions]);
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

  return (
    <div className="stack">
      <div className="card">
        <div className="level-head">
          <p className="eyebrow">Nível de dificuldade</p>
          {selectedLevel === profile.level && <span className="level-badge">Recomendado</span>}
        </div>
        <div key={selectedLevel} className="text-swap">
          <h1>{selectedLevel} · {info.name}</h1>
          <p className="muted small" style={{ margin: 0 }}>{info.desc}.</p>
        </div>

        <div className="option-group">
          <div className="segmented" role="group" aria-label="Nível de dificuldade">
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
          <p className="footnote" style={{ margin: '8px 4px 0' }}>
            {profile.level < MAX_LEVEL
              ? `Recomendado: nível ${profile.level}. ${fmt(PROMOTION_ACCURACY * 100, 0)}%+ numa sessão de ${PROMOTION_MIN_QUESTIONS}+ questões nele ou acima avança a recomendação.`
              : 'Você chegou ao nível máximo recomendado.'}
          </p>
        </div>

        <div className="option-group">
          <span className="label">Modo</span>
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
            {prefs.mode === 'timed' ? `${info.timeLimit} segundos por questão no nível ${selectedLevel}.` : 'Sem limite de tempo; o cronômetro mede sua velocidade.'}
          </p>
        </div>

        <div className="option-group">
          <span className="label">Questões</span>
          <div className="segmented" role="group" aria-label="Número de questões">
            <SegThumb />
            {[10, 20, 30].map((n) => (
              <button key={n} type="button" aria-pressed={prefs.count === n} onClick={() => updatePrefs({ count: n })}>{n}</button>
            ))}
          </div>
        </div>

        <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 18 }} onClick={() => start()}>
          Começar treino
        </button>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Reforço dirigido</h2>
          {weak.length ? (
            <>
              <p className="small muted" style={{ marginTop: -6 }}>Operações com menor acerto. Treine só uma delas:</p>
              <div className="chips">
                {weak.map((w) => (
                  <button key={w.op} type="button" className="chip" onClick={() => start(w.op)}>
                    {w.label}<span className="num">{fmt(w.accuracy * 100, 0)}%</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="small muted" style={{ marginTop: -6 }}>Escolha uma operação para treinar isoladamente:</p>
              <div className="chips">
                {Object.entries(OPS).map(([op, label]) => (
                  <button key={op} type="button" className="chip" onClick={() => start(op)}>{label}</button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="card">
          <h2>Meta semanal</h2>
          <div className="num" style={{ fontSize: 22, fontWeight: 700 }}>
            {week.done} <span className="muted small" style={{ fontWeight: 500 }}>de {week.goal} questões</span>
          </div>
          <div className="meter" style={{ marginTop: 8 }} role="progressbar" aria-valuenow={week.done} aria-valuemin={0} aria-valuemax={week.goal}>
            <span style={{ width: `${week.ratio * 100}%` }} />
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>{week.sessions} sessões nesta semana (desde segunda-feira).</p>
        </div>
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
      <div className="card">
        <p className="eyebrow">Resultado · Nível {s.level} · {s.mode === 'timed' ? 'Contra-relógio' : 'Treino livre'}{s.focusOp ? ` · ${OPS[s.focusOp]}` : ''}</p>
        <div className="kpis" style={{ marginTop: 8 }}>
          <div className="kpi"><div className="label">Acurácia</div><div className="value"><CountUp value={acc * 100} format={(v) => `${fmt(v, 0)}%`} /></div></div>
          <div className="kpi"><div className="label">Acertos</div><div className="value"><CountUp value={s.correct} format={(v) => `${Math.round(v)}/${s.total}`} /></div></div>
          <div className="kpi"><div className="label">Tempo médio</div><div className="value"><CountUp value={s.totalMs / s.total} format={formatMs} /></div></div>
          <div className="kpi"><div className="label">Tempo total</div><div className="value"><CountUp value={s.totalMs} format={formatMs} /></div></div>
        </div>
        {!newLevel && !s.focusOp && s.level >= recommended && s.level < MAX_LEVEL && s.total >= PROMOTION_MIN_QUESTIONS && acc < PROMOTION_ACCURACY && (
          <p className="small muted" style={{ marginBottom: 0 }}>Faltou {fmt((PROMOTION_ACCURACY - acc) * 100, 0)} p.p. para avançar de nível.</p>
        )}
        <div className="btn-row" style={{ marginTop: 16 }}>
          {newLevel ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => onAgain(newLevel)}>Treinar no nível {newLevel}</button>
              <button type="button" className="btn" onClick={() => onAgain(s.level)}>Repetir nível {s.level}</button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => onAgain(s.level)}>Treinar de novo</button>
          )}
          <button type="button" className="btn" onClick={onBack}>Voltar</button>
        </div>
      </div>

      <div className="card">
        <h2>Por operação</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Operação</th><th className="r">Acertos</th><th className="r">Acurácia</th><th className="r">Tempo médio</th></tr></thead>
            <tbody>
              {Object.entries(s.byOp).map(([op, v]) => (
                <tr key={op}>
                  <td>{OPS[op]}</td>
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
                <div>{a.prompt}</div>
                <div className="small" style={{ marginTop: 4 }}>
                  <span className="tag-err">{a.timeout ? 'Tempo esgotado' : `Você: ${a.givenText}`}</span>
                  <span className="muted"> · </span>
                  <span className="tag-ok">Correto: {a.answer}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
