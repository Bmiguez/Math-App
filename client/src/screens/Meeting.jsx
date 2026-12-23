import { useState } from 'react';
import { evaluate } from '../lib/expr.js';
import { SegThumb } from '../components/Motion.jsx';
import OpIcon from '../components/OpIcon.jsx';
import { parseNumber, fmt, money, pct } from '../lib/numbers.js';

const TOOLS = [
  { id: 'expr', label: 'Expressão', icon: 'addsub' },
  { id: 'discount', label: 'Desconto / acréscimo', icon: 'percent' },
  { id: 'margin', label: 'Margem', icon: 'margin' },
  { id: 'price', label: 'Preço-alvo', icon: 'mult' },
  { id: 'rule3', label: 'Regra de três', icon: 'proportion' },
  { id: 'interest', label: 'Juros simples', icon: 'interest' },
];

const TOOL_KEY = 'ca.meetingTool';

export default function Meeting() {
  const [tool, setTool] = useState(() => {
    try { return localStorage.getItem(TOOL_KEY) || 'expr'; } catch { return 'expr'; }
  });
  const choose = (id) => {
    setTool(id);
    try { localStorage.setItem(TOOL_KEY, id); } catch { /* ignore */ }
  };
  const Tool = { expr: Expr, discount: Discount, margin: Margin, price: Price, rule3: Rule3, interest: Interest }[tool];

  return (
    <div>
      <p className="footnote" style={{ margin: '-8px 4px 14px' }}>Contas prontas para usar durante a reunião.</p>
      <div className="calc-tabs" role="group" aria-label="Ferramenta">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tool === t.id} onClick={() => choose(t.id)}><OpIcon op={t.icon} size={28} />{t.label}</button>
        ))}
      </div>
      <div className="card"><Tool /></div>
    </div>
  );
}

function NumField({ label, value, onChange, suffix, placeholder }) {
  return (
    <label className="field">
      <span>{label}{suffix ? ` (${suffix})` : ''}</span>
      <input
        className="input" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

const allValid = (...xs) => xs.every((x) => x != null && Number.isFinite(x));

function Result({ label, value, rows = [], formula }) {
  return (
    <div className="result" aria-live="polite">
      <div className="label">{label}</div>
      <div className="big">{value ?? '—'}</div>
      {rows.length > 0 && (
        <div className="rows">
          {rows.map(([k, v]) => <div key={k}><span className="muted">{k}</span><strong>{v}</strong></div>)}
        </div>
      )}
      {formula && <div className="formula">{formula}</div>}
    </div>
  );
}

// ---------- tools ----------
const HISTORY_KEY = 'ca.exprHistory';

function Expr() {
  const [text, setText] = useState('');
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; }
  });
  let value = null;
  let error = '';
  if (text.trim()) {
    try { value = evaluate(text); } catch (e) { error = e.message; }
  }
  const save = (e) => {
    e.preventDefault();
    if (value == null) return;
    const next = [{ text, value }, ...history.filter((h) => h.text !== text)].slice(0, 8);
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return (
    <form onSubmit={save}>
      <label className="field">
        <span>Expressão</span>
        <input
          className="input" style={{ fontSize: 20 }} autoComplete="off" autoCapitalize="off" spellCheck={false}
          placeholder="20% de 500 - 50" value={text} onChange={(e) => setText(e.target.value)} autoFocus
        />
      </label>
      <Result label="Resultado" value={value != null ? fmt(value, 4) : null} formula={error || 'Use + − × ÷ ( ), %, "de", mil, mi. Ex.: 1,2 mi × 15%  ·  500 + 10%'} />
      {history.length > 0 && (
        <ul className="history">
          {history.map((h) => (
            <li key={h.text}>
              <button type="button" className="btn-link" style={{ fontWeight: 400, color: 'inherit' }} onClick={() => setText(h.text)}>{h.text}</button>
              <strong>{fmt(h.value, 4)}</strong>
            </li>
          ))}
        </ul>
      )}
      <p className="small muted" style={{ marginBottom: 0 }}>Enter salva no histórico.</p>
    </form>
  );
}

function Discount() {
  const [v, setV] = useState('');
  const [p, setP] = useState('');
  const [dir, setDir] = useState('down');
  const value = parseNumber(v);
  const rate = parseNumber(p);
  const ok = allValid(value, rate);
  const diff = ok ? (value * rate) / 100 : null;
  const final = ok ? (dir === 'down' ? value - diff : value + diff) : null;
  return (
    <>
      <div className="segmented" style={{ marginBottom: 12 }}>
        <SegThumb />
        <button type="button" aria-pressed={dir === 'down'} onClick={() => setDir('down')}>Desconto</button>
        <button type="button" aria-pressed={dir === 'up'} onClick={() => setDir('up')}>Acréscimo</button>
      </div>
      <div className="inputs-2">
        <NumField label="Valor" suffix="R$" value={v} onChange={setV} placeholder="1.250" />
        <NumField label="Percentual" suffix="%" value={p} onChange={setP} placeholder="15" />
      </div>
      <Result
        label="Valor final" value={ok ? money(final) : null}
        rows={ok ? [[dir === 'down' ? 'Desconto' : 'Acréscimo', money(diff)], ['Fator', fmt(1 + (dir === 'down' ? -rate : rate) / 100, 4)]] : []}
        formula={`Valor × (1 ${dir === 'down' ? '−' : '+'} %)`}
      />
    </>
  );
}

function Margin() {
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const P = parseNumber(price);
  const C = parseNumber(cost);
  const ok = allValid(P, C) && P !== 0 && C !== 0;
  return (
    <>
      <div className="inputs-2">
        <NumField label="Preço de venda" suffix="R$" value={price} onChange={setPrice} />
        <NumField label="Custo" suffix="R$" value={cost} onChange={setCost} />
      </div>
      <Result
        label="Margem sobre o preço" value={ok ? pct(((P - C) / P) * 100, 2) : null}
        rows={ok ? [['Lucro bruto', money(P - C)], ['Markup sobre o custo', pct(((P - C) / C) * 100, 2)]] : []}
        formula="Margem = (preço − custo) ÷ preço  ·  Markup = (preço − custo) ÷ custo"
      />
    </>
  );
}

function Price() {
  const [cost, setCost] = useState('');
  const [rate, setRate] = useState('');
  const [basis, setBasis] = useState('margin');
  const C = parseNumber(cost);
  const r = parseNumber(rate);
  const ok = allValid(C, r) && (basis === 'markup' || r < 100);
  const P = ok ? (basis === 'margin' ? C / (1 - r / 100) : C * (1 + r / 100)) : null;
  return (
    <>
      <div className="segmented" style={{ marginBottom: 12 }}>
        <SegThumb />
        <button type="button" aria-pressed={basis === 'margin'} onClick={() => setBasis('margin')}>Margem desejada</button>
        <button type="button" aria-pressed={basis === 'markup'} onClick={() => setBasis('markup')}>Markup</button>
      </div>
      <div className="inputs-2">
        <NumField label="Custo" suffix="R$" value={cost} onChange={setCost} />
        <NumField label={basis === 'margin' ? 'Margem' : 'Markup'} suffix="%" value={rate} onChange={setRate} />
      </div>
      <Result
        label="Preço de venda" value={ok ? money(P) : null}
        rows={ok ? [['Lucro', money(P - C)], [basis === 'margin' ? 'Markup equivalente' : 'Margem equivalente', pct(basis === 'margin' ? ((P - C) / C) * 100 : ((P - C) / P) * 100, 2)]] : []}
        formula={basis === 'margin' ? 'Preço = custo ÷ (1 − margem)' : 'Preço = custo × (1 + markup)'}
      />
    </>
  );
}

function Rule3() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [c, setC] = useState('');
  const [inverse, setInverse] = useState(false);
  const A = parseNumber(a);
  const B = parseNumber(b);
  const Cn = parseNumber(c);
  const ok = allValid(A, B, Cn) && (inverse ? Cn !== 0 : A !== 0);
  const X = ok ? (inverse ? (A * B) / Cn : (B * Cn) / A) : null;
  return (
    <>
      <div className="segmented" style={{ marginBottom: 12 }}>
        <SegThumb />
        <button type="button" aria-pressed={!inverse} onClick={() => setInverse(false)}>Direta</button>
        <button type="button" aria-pressed={inverse} onClick={() => setInverse(true)}>Inversa</button>
      </div>
      <div className="inputs-2">
        <NumField label="Se A" value={a} onChange={setA} placeholder="5 licenças" />
        <NumField label="corresponde a B" value={b} onChange={setB} placeholder="R$ 1.500" />
        <NumField label="então C" value={c} onChange={setC} placeholder="8 licenças" />
        <div />
      </div>
      <Result
        label="Corresponde a X" value={ok ? fmt(X, 4) : null}
        formula={inverse ? 'Inversa: X = A × B ÷ C (ex.: mais pessoas, menos dias)' : 'Direta: X = B × C ÷ A'}
      />
    </>
  );
}

function Interest() {
  const [cap, setCap] = useState('');
  const [rate, setRate] = useState('');
  const [months, setMonths] = useState('');
  const [per, setPer] = useState('month');
  const C = parseNumber(cap);
  const i = parseNumber(rate);
  const t = parseNumber(months);
  const ok = allValid(C, i, t);
  const monthly = ok ? (per === 'month' ? i : i / 12) : null;
  const J = ok ? C * (monthly / 100) * t : null;
  return (
    <>
      <div className="segmented" style={{ marginBottom: 12 }}>
        <SegThumb />
        <button type="button" aria-pressed={per === 'month'} onClick={() => setPer('month')}>Taxa ao mês</button>
        <button type="button" aria-pressed={per === 'year'} onClick={() => setPer('year')}>Taxa ao ano</button>
      </div>
      <div className="inputs-2">
        <NumField label="Capital" suffix="R$" value={cap} onChange={setCap} />
        <NumField label="Taxa" suffix={per === 'month' ? '% a.m.' : '% a.a.'} value={rate} onChange={setRate} />
        <NumField label="Prazo" suffix="meses" value={months} onChange={setMonths} />
      </div>
      <Result
        label="Juros" value={ok ? money(J) : null}
        rows={ok ? [['Montante', money(C + J)], ['Taxa mensal', pct(monthly, 3)]] : []}
        formula="J = C × i × t  ·  M = C + J"
      />
    </>
  );
}
