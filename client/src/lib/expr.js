// Safe arithmetic evaluator for the meeting calculator.
// Supports pt-BR numbers, + − × ÷ ( ), postfix %, suffixes k/mil/mi/bi and
// "20% de 500" (percent of), and "500 - 10%" = 450.
// Example: "20% de 500 - 50" -> 50.
import { parseNumber } from './numbers.js';

function tokenize(input) {
  const s = input.toLowerCase().replace(/r\$/g, ' ');
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = /^\d[\d.,]*(?:\s*(?:bilh[oõ]es|bilh[aã]o|milh[oõ]es|milh[aã]o|bi|mi|mil|k)(?![a-z]))?/.exec(s.slice(i));
    if (num) {
      const value = parseNumber(num[0]);
      if (value == null) throw new Error(`Número inválido: ${num[0].trim()}`);
      tokens.push({ t: 'num', v: value });
      i += num[0].length;
      continue;
    }
    if (s.startsWith('de', i) && !/[a-z]/.test(s[i + 2] || '')) {
      tokens.push({ t: 'op', v: 'of' });
      i += 2;
      continue;
    }
    const map = { '+': '+', '-': '-', '−': '-', '*': '*', 'x': '*', '×': '*', '/': '/', '÷': '/', '(': '(', ')': ')', '%': '%' };
    if (map[ch]) {
      tokens.push({ t: map[ch] === '(' || map[ch] === ')' ? map[ch] : 'op', v: map[ch] });
      i++;
      continue;
    }
    throw new Error(`Caractere inválido: ${ch}`);
  }
  return tokens;
}

/** Recursive-descent evaluation. Grammar:
 *  expr   := term (('+'|'-') term)*
 *  term   := unary (('*'|'/'|'of') unary)*
 *  unary  := '-' unary | postfix
 *  postfix:= primary '%'*
 */
export function evaluate(input) {
  const tokens = tokenize(input);
  if (!tokens.length) return null;
  let pos = 0;
  let lastWasPct = false;
  const peek = () => tokens[pos];
  const isOp = (v) => peek()?.t === 'op' && peek().v === v;

  function primary() {
    const tok = tokens[pos++];
    if (!tok) throw new Error('Expressão incompleta');
    if (tok.t === 'num') return tok.v;
    if (tok.t === '(') {
      const v = expr();
      if (tokens[pos++]?.t !== ')') throw new Error('Parêntese sem fechamento');
      return v;
    }
    throw new Error('Expressão inválida');
  }
  function postfix() {
    let v = primary();
    lastWasPct = false;
    while (isOp('%')) { pos++; v /= 100; lastWasPct = true; }
    return v;
  }
  function unary() {
    if (isOp('-')) { pos++; return -unary(); }
    if (isOp('+')) { pos++; return unary(); }
    return postfix();
  }
  function term() {
    let v = unary();
    let isPct = lastWasPct;
    while (isOp('*') || isOp('/') || isOp('of')) {
      isPct = false;
      const op = tokens[pos++].v;
      const r = unary();
      if (op === '/') {
        if (r === 0) throw new Error('Divisão por zero');
        v /= r;
      } else v *= r;
    }
    return [v, isPct];
  }
  // "500 + 10%" means 500 × 1,10 (business-calculator convention).
  function expr() {
    let [v] = term();
    while (isOp('+') || isOp('-')) {
      const op = tokens[pos++].v;
      let [r, isPct] = term();
      if (isPct) r *= v;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  const result = expr();
  if (pos !== tokens.length) throw new Error('Expressão inválida');
  return result;
}
