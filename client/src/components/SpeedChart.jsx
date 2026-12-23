import { useEffect, useRef, useState } from 'react';
import { fmt } from '../lib/numbers.js';

const H = 200;
const PAD = { top: 14, right: 14, bottom: 26, left: 40 };

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

function niceMax(v) {
  if (v <= 5) return Math.max(1, Math.ceil(v));
  return Math.ceil(v / 5) * 5;
}

/**
 * Single-series line: average seconds per question for each recent session.
 * Drawn in real pixels (measured width) so axis text stays at 12px on phones.
 */
export default function SpeedChart({ series }) {
  const wrap = useRef(null);
  const [W, setW] = useState(600);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pts = series.filter((p) => Number.isFinite(p.avgMs));
  if (pts.length < 2) {
    return <p className="small muted" ref={wrap}>Complete pelo menos duas sessões para ver a evolução.</p>;
  }

  const secs = pts.map((p) => p.avgMs / 1000);
  const yMax = niceMax(Math.max(...secs) * 1.1);
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (i / (pts.length - 1)) * iw;
  const y = (v) => PAD.top + ih - (v / yMax) * ih;
  const ticks = [0, yMax / 2, yMax];
  const d = secs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${d} L${x(pts.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const last = pts.length - 1;

  const onMove = (e) => {
    const rect = wrap.current.getBoundingClientRect();
    const i = Math.round(((e.clientX - rect.left - PAD.left) / iw) * (pts.length - 1));
    setHover(Math.max(0, Math.min(pts.length - 1, i)));
  };

  const h = hover != null ? pts[hover] : null;

  return (
    <div className="chart" ref={wrap}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Tempo médio por questão nas últimas ${pts.length} sessões: de ${fmt(secs[0], 1)}s para ${fmt(secs[last], 1)}s`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="axis-label" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{fmt(t, 1)}s</text>
          </g>
        ))}
        <text className="axis-label" x={PAD.left} y={H - 6}>{dateFmt.format(pts[0].endedAt)}</text>
        <text className="axis-label" x={W - PAD.right} y={H - 6} textAnchor="end">{dateFmt.format(pts[last].endedAt)}</text>
        <path className="area" d={area} />
        {h && <line className="cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} />}
        <path className="line" d={d} pathLength="1" />
        {secs.map((v, i) => (
          <circle key={pts[i].id} className="pt" cx={x(i)} cy={y(v)} r={hover === i || i === last ? 5 : 3.5} />
        ))}
        <rect
          className="hit" x={PAD.left} y={0} width={iw} height={H}
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}
        />
      </svg>
      {h && (
        <div className="tooltip" style={{ left: x(hover), top: y(secs[hover]) - 10 }}>
          {dateFmt.format(h.endedAt)} · {fmt(secs[hover], 1)}s/questão · {fmt(h.accuracy * 100, 0)}% · nível {h.level}
        </div>
      )}
    </div>
  );
}
