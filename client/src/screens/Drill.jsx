import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { generateQuestion, isCorrect, formatAnswer, OPS } from '../lib/generator.js';
import { parseNumber, fmt, money, moneyCompact, pct } from '../lib/numbers.js';
import { IconCheck, IconX, IconBulb } from '../components/Icons.jsx';
import OpIcon from '../components/OpIcon.jsx';
import Equation from '../components/Equation.jsx';

// Keep "R$" on the same line as its value.
const tie = (s) => s.replace(/R\$ /g, 'R$\u00a0').replace(/(\d) (mil?|bi)\b/g, '$1\u00a0$2');

const KEYS = ['7', '8', '9', 'del', '4', '5', '6', 'mil', '1', '2', '3', 'mi', '-', '0', ',', 'ok'];

function formatGiven(q, v) {
  if (v == null) return '—';
  if (q.unit === '%') return pct(v, 2);
  if (q.unit === 'R$') return q.level >= 5 ? moneyCompact(v) : money(v);
  return fmt(v, 2);
}

// Touch devices get an in-app keypad (with mil/mi keys) instead of the OS keyboard.
function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  const mq = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
  return mq('(pointer: coarse)') || mq('(hover: none)') || (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
}

export default function Drill({ level, mode, count, focusOp, onFinish, onQuit }) {
  const coarse = useMemo(isTouchDevice, []);
  const timed = mode === 'timed';
  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState(() => generateQuestion(level, { op: focusOp }));
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const attemptsRef = useRef([]);
  const startedAtRef = useRef(Date.now());
  const startRef = useRef(0);
  const inputRef = useRef('');
  const resultRef = useRef(null);
  const timerEl = useRef(null);
  const barEl = useRef(null);
  const inputEl = useRef(null);
  const nextBtn = useRef(null);
  const limitMs = question.timeLimit * 1000;

  inputRef.current = input;

  const submit = useCallback((timeout = false) => {
    if (resultRef.current) return;
    const elapsed = Math.round(performance.now() - startRef.current);
    const given = parseNumber(inputRef.current);
    if (!timeout && given == null) {
      setError('Digite um número válido (ex.: 1.250,50 ou 2,5 mi).');
      return;
    }
    const attempt = {
      op: question.op,
      ms: timed ? Math.min(elapsed, limitMs) : elapsed,
      correct: !timeout && isCorrect(question, given),
      timeout,
      given: timeout ? null : given,
      prompt: question.prompt,
      answer: formatAnswer(question),
      givenText: timeout ? '—' : formatGiven(question, given),
    };
    attemptsRef.current.push(attempt);
    resultRef.current = attempt;
    setError('');
    setResult(attempt);
  }, [question, timed, limitMs]);

  // Start the clock when a question is painted.
  useLayoutEffect(() => {
    startRef.current = performance.now();
    resultRef.current = null;
    if (!coarse) inputEl.current?.focus();
  }, [question, coarse]);

  // Timer loop: writes to the DOM directly to avoid re-rendering each frame.
  useEffect(() => {
    if (result) {
      nextBtn.current?.focus();
      return undefined;
    }
    let raf;
    const tick = () => {
      const elapsed = performance.now() - startRef.current;
      if (timed) {
        const remaining = Math.max(0, limitMs - elapsed);
        const urgent = remaining < 2000;
        if (timerEl.current) {
          timerEl.current.textContent = `${fmt(remaining / 1000, 1)}s`;
          timerEl.current.dataset.urgent = urgent;
        }
        if (barEl.current) {
          barEl.current.firstChild.style.transform = `scaleX(${remaining / limitMs})`;
          barEl.current.dataset.urgent = urgent;
        }
        if (remaining <= 0) {
          submit(true);
          return;
        }
      } else if (timerEl.current) {
        timerEl.current.textContent = `${fmt(elapsed / 1000, 1)}s`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result, timed, limitMs, submit]);

  const next = useCallback(() => {
    if (index + 1 >= count) {
      onFinish(attemptsRef.current, startedAtRef.current);
      return;
    }
    setIndex(index + 1);
    setInput('');
    setResult(null);
    setQuestion(generateQuestion(level, { op: focusOp }));
  }, [index, count, level, focusOp, onFinish]);

  const onKey = (k) => {
    if (result) {
      if (k === 'ok') next();
      return;
    }
    setError('');
    if (k === 'ok') submit();
    else if (k === 'del') setInput((s) => s.replace(/(mil|mi|.)$/, ''));
    else if (k === '-') setInput((s) => (s.startsWith('-') ? s.slice(1) : `-${s}`));
    else if (k === 'mil' || k === 'mi') setInput((s) => (s && !/[a-z]$/.test(s) ? `${s} ${k}` : s));
    else setInput((s) => (/[a-z]$/.test(s) ? s : s + k));
  };

  const quit = () => onQuit(attemptsRef.current, startedAtRef.current);

  const unitBefore = question.unit === 'R$';
  const unitLabel = question.unit === 'un' ? 'un.' : question.unit;

  return (
    <div className="drill">
      <div className="drill-toolbar">
        <button type="button" className="btn-link" onClick={quit}>Encerrar</button>
        <div className="drill-progress">
          <strong>{index + 1}</strong> de {count} · Nível {level}
        </div>
        <div className="timer" ref={timerEl} role="timer" aria-label="Cronômetro">{timed ? `${question.timeLimit}s` : '0,0s'}</div>
      </div>
      <div className="marks" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => {
          const a = attemptsRef.current[i];
          return <span key={i} data-state={a ? (a.correct ? 'ok' : 'err') : i === index ? 'now' : undefined} />;
        })}
      </div>

      <div className="drill-card">
        <div className="q-panel">
          <div key={question.id} className="q-enter">
            <div className="q-op"><OpIcon op={question.op} size={28} />{OPS[question.op]}</div>
            {question.equation ? (
              <>
                {question.context && <p className="q-prompt q-context">{tie(question.context)}</p>}
                <Equation text={question.equation} />
              </>
            ) : <p className="q-prompt">{tie(question.prompt)}</p>}
          </div>
          {timed && <div className="timebar" ref={barEl}><span /></div>}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); if (!result) submit(); }}>
          <div className="answer-row" data-wrong={!!result && !result.correct}>
            {question.equation && <span className="unit"><var>x</var>&nbsp;=</span>}
            {unitBefore && !question.equation && <span className="unit">R$</span>}
            <input
              ref={inputEl}
              className="input answer-input"
              aria-label="Sua resposta"
              value={input}
              readOnly={coarse || !!result}
              inputMode={coarse ? 'none' : 'decimal'}
              autoComplete="off"
              placeholder="Resposta"
              onChange={(e) => { setError(''); setInput(e.target.value); }}
            />
            {!unitBefore && unitLabel && <span className="unit">{unitLabel}</span>}
            {!coarse && !result && <button className="btn btn-primary" type="submit">Responder</button>}
          </div>
        </form>
        {!coarse && !result && <div className="hint">Enter para responder · aceita 1.250,50 · 15 mil · 2,5 mi</div>}
        {error && <div className="alert alert-err" role="alert" style={{ marginTop: 8 }}>{error}</div>}

        {result && (
          <div className={`feedback ${result.correct ? 'ok' : 'err'}`} role="status">
            <div className="feedback-head">
              <span className="verdict">
                {result.correct ? <IconCheck /> : <IconX />}
                {result.correct ? 'Correto' : result.timeout ? 'Tempo esgotado' : 'Errado'}
              </span>
              <span className="num">{fmt(result.ms / 1000, 1)}s</span>
            </div>
            <div className="feedback-meta">
              {!result.correct && <>Sua resposta: <strong>{result.givenText}</strong> · </>}
              Resposta: <strong>{result.answer}</strong>
            </div>
          </div>
        )}

        {result && (
          <section className="howto" aria-label="Como resolver">
            <h3>{result.correct ? 'Um jeito mais rápido' : 'Como resolver'}</h3>
            {question.tip && (
              <div className="tip"><IconBulb /><span>{question.tip}</span></div>
            )}
            <ul className="steps">
              {question.steps.map((s) => <li key={s}>{s}</li>)}
            </ul>
            {!question.equation && <div className="expr">Cálculo: {question.expr}</div>}
          </section>
        )}

        {result && (
          <button ref={nextBtn} type="button" className="btn btn-primary btn-block next" style={{ marginTop: 12 }} onClick={next}>
            {index + 1 >= count ? 'Ver resultado' : 'Próxima'}
          </button>
        )}

        {coarse && !result && (
          <div className="keypad">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={k === 'ok' ? 'go' : ['del', 'mil', 'mi', '-'].includes(k) ? 'fn' : ''}
                onClick={() => onKey(k)}
                aria-label={k === 'del' ? 'Apagar' : k === '-' ? 'Negativo' : undefined}
              >
                {k === 'del' ? '⌫' : k === 'ok' ? 'OK' : k === '-' ? '±' : k}
              </button>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
