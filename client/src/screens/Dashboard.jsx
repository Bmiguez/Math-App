import { useMemo, useState } from 'react';
import SpeedChart from '../components/SpeedChart.jsx';
import { OPS, levelInfo } from '../lib/generator.js';
import { aggregateByOp, weakestOps, totals, weeklyProgress, speedSeries, recentSessions, accuracy, HISTORY_SIZE } from '../lib/stats.js';
import { CountUp } from '../components/Motion.jsx';
import { fmt, formatMs } from '../lib/numbers.js';

const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function Dashboard({ data }) {
  const { sessions, profile } = data;
  const t = useMemo(() => totals(sessions), [sessions]);
  const agg = useMemo(() => aggregateByOp(sessions), [sessions]);
  const ops = useMemo(() => weakestOps(agg, 1), [agg]);
  const weak = ops.filter((o) => o.n >= 3 && o.accuracy < 0.9).slice(0, 3);
  const series = useMemo(() => speedSeries(sessions), [sessions]);
  const history = useMemo(() => recentSessions(sessions).reverse(), [sessions]);
  const week = weeklyProgress(sessions, profile.weeklyGoal);

  // Trend: average of the last 5 sessions vs the 5 before them.
  const trend = useMemo(() => {
    const v = series.map((p) => p.avgMs).filter(Number.isFinite);
    if (v.length < 6) return null;
    const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    const recent = avg(v.slice(-5));
    const before = avg(v.slice(-10, -5));
    return (recent - before) / before;
  }, [series]);

  if (!sessions.length) {
    return (
      <div className="card">
        <h2>Painel</h2>
        <p className="muted" style={{ marginBottom: 0 }}>Complete sua primeira sessão de treino para ver velocidade, acurácia por operação e evolução.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="kpis">
        <div className="card kpi">
          <div className="label">Nível recomendado</div>
          <div className="value">{profile.level}</div>
          <div className="sub">{levelInfo(profile.level).name}</div>
        </div>
        <div className="card kpi">
          <div className="label">Acurácia</div>
          <div className="value"><CountUp value={t.accuracy * 100} format={(v) => `${fmt(v, 0)}%`} /></div>
          <div className="sub">{t.correct} de {t.total} questões</div>
        </div>
        <div className="card kpi">
          <div className="label">Tempo médio</div>
          <div className="value"><CountUp value={t.avgMs} format={formatMs} /></div>
          <div className="sub">
            {trend == null ? 'por questão' : `${trend <= 0 ? '−' : '+'}${fmt(Math.abs(trend) * 100, 0)}% vs. 5 sessões anteriores`}
          </div>
        </div>
        <div className="card kpi">
          <div className="label">Sessões</div>
          <div className="value"><CountUp value={t.sessions} format={(v) => String(Math.round(v))} /></div>
          <div className="sub">no total</div>
        </div>
      </div>

      <div className="grid-2">
        <WeeklyGoal week={week} onSave={data.setWeeklyGoal} />
        <div className="card">
          <h2>Onde você mais erra</h2>
          {weak.length ? (
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {weak.map((w) => (
                <li key={w.op} style={{ padding: '3px 0' }}>
                  <strong>{w.label}</strong>{' '}
                  <span className="muted small">— {fmt(w.accuracy * 100, 0)}% de acerto em {w.n} questões, {formatMs(w.avgMs)} em média</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>Nenhuma operação abaixo de 90% de acerto (mínimo de 3 questões).</p>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Evolução da velocidade <span className="muted small" style={{ fontWeight: 400 }}>· segundos por questão, últimas {HISTORY_SIZE} sessões (menor é melhor)</span></h2>
        <SpeedChart series={series} />
      </div>

      <div className="card">
        <h2>Acurácia por operação</h2>
        <div className="bars">
          {[...ops].sort((a, b) => b.accuracy - a.accuracy).map((o) => (
            <div className="bar-row" key={o.op}>
              <span>{o.label} <span className="muted small">({o.n})</span></span>
              <div className="bar-track" title={`${fmt(o.accuracy * 100, 1)}% · ${formatMs(o.avgMs)} por questão`}>
                <div className="bar-fill" style={{ width: `${o.accuracy * 100}%` }} />
              </div>
              <span className="v">{fmt(o.accuracy * 100, 0)}%</span>
            </div>
          ))}
        </div>
        {Object.keys(OPS).length > ops.length && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            Ainda sem dados: {Object.entries(OPS).filter(([op]) => !agg[op]).map(([, l]) => l).join(', ')}.
          </p>
        )}
      </div>

      <div className="card">
        <h2>Histórico <span className="muted small" style={{ fontWeight: 400 }}>· últimas {HISTORY_SIZE} sessões</span></h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Data</th><th>Nível</th><th>Modo</th><th className="r">Acertos</th><th className="r">Acurácia</th><th className="r">Tempo médio</th></tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td>{dateTime.format(s.endedAt)}</td>
                  <td>{s.level}{s.focusOp ? ` · ${OPS[s.focusOp]}` : ''}</td>
                  <td>{s.mode === 'timed' ? 'Contra-relógio' : 'Livre'}</td>
                  <td className="r">{s.correct}/{s.total}</td>
                  <td className="r">{fmt(accuracy(s) * 100, 0)}%</td>
                  <td className="r">{formatMs(s.totalMs / s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WeeklyGoal({ week, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(week.goal));
  const save = (e) => {
    e.preventDefault();
    const n = Math.round(Number(value));
    if (n >= 1 && n <= 10000) {
      onSave(n);
      setEditing(false);
    }
  };
  return (
    <div className="card">
      <h2>Meta semanal</h2>
      <div className="num" style={{ fontSize: 22, fontWeight: 700 }}>
        {week.done} <span className="muted small" style={{ fontWeight: 500 }}>de {week.goal} questões · {fmt(week.ratio * 100, 0)}%</span>
      </div>
      <div className="meter" style={{ marginTop: 8 }} role="progressbar" aria-valuenow={week.done} aria-valuemin={0} aria-valuemax={week.goal}>
        <span style={{ width: `${week.ratio * 100}%` }} />
      </div>
      {editing ? (
        <form onSubmit={save} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <input className="input" type="number" min="1" max="10000" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Questões por semana" />
          <button className="btn btn-primary" type="submit">Salvar</button>
        </form>
      ) : (
        <p className="small" style={{ marginBottom: 0 }}>
          <span className="muted">{week.sessions} sessões nesta semana. </span>
          <button type="button" className="btn-link" onClick={() => { setValue(String(week.goal)); setEditing(true); }}>Alterar meta</button>
        </p>
      )}
    </div>
  );
}
