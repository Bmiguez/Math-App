// Business-scenario question generator.
import { money, moneyCompact, fmt, pct, roundTo, roundStep } from './numbers.js';

export const OPS = {
  percent: 'Percentual',
  margin: 'Margem e markup',
  mult: 'Multiplicação',
  div: 'Divisão',
  addsub: 'Soma e subtração',
  proportion: 'Regra de três',
  interest: 'Juros simples',
  sequence: 'Cálculo em sequência',
  equation: 'Equações (achar\u00a0o\u00a0X)',
};

export const LEVELS = [
  { n: 1, name: 'Percentuais simples', desc: '10%, 20%, 25%, 50% de valores até R$\u00a01.000', timeLimit: 6, focus: ['percent'], review: ['addsub', 'mult', 'equation'] },
  { n: 2, name: 'Margem e markup', desc: 'Margem bruta/líquida, markup, preço unitário', timeLimit: 8, focus: ['margin'], review: ['percent', 'div', 'mult', 'equation'] },
  { n: 3, name: 'Proporção e juros', desc: 'Regra de três, scaling e juros simples', timeLimit: 8, focus: ['proportion', 'interest'], review: ['margin', 'percent', 'div', 'equation'] },
  { n: 4, name: 'Sequências', desc: 'Desconto + imposto, markup + comissão', timeLimit: 10, focus: ['sequence'], review: ['proportion', 'margin', 'interest', 'equation'] },
  { n: 5, name: 'Números reais', desc: 'Milhões, decimais e percentuais quebrados', timeLimit: 10, focus: Object.keys(OPS), review: [] },
];

export const MAX_LEVEL = LEVELS.length;
export const PROMOTION_ACCURACY = 0.85;
export const PROMOTION_MIN_QUESTIONS = 10;

export function levelInfo(n) {
  return LEVELS[Math.min(Math.max(n, 1), MAX_LEVEL) - 1];
}

/** Seconds allowed per question. Equations take more steps, so they get a little longer. */
export function timeLimitFor(level, op) {
  const info = levelInfo(level);
  if (op === 'equation') return info.n <= 1 ? 8 : 10;
  return info.timeLimit;
}

// ---------- random helpers ----------
const int = (rng, min, max) => Math.floor(rng() * (max - min + 1)) + min;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function ctx(rng, level) {
  const big = level >= 5;
  return {
    rng,
    level,
    big,
    M: big ? moneyCompact : money,
    // A "business amount": round hundreds at low levels, millions with one decimal at level 5.
    amount(lowMin, lowMax, step = 10) {
      if (big) return int(rng, 12, 950) / 10 * 1e6; // R$ 1,2 mi .. R$ 95 mi
      return int(rng, Math.ceil(lowMin / step), Math.floor(lowMax / step)) * step;
    },
    rate(simple, hard) {
      return pick(rng, big ? hard : simple);
    },
  };
}


// Mental-math tips that use the question's own numbers.
function multTip(q, p, M) {
  if (!Number.isInteger(p) || !Number.isInteger(q)) {
    const rp = Math.round(p);
    return `Estime: ${fmt(q, 0)} × ${M(rp)} ≈ ${M(q * rp)}; depois ajuste a diferença (${fmt(q, 0)} × ${M(Math.abs(p - rp))}).`;
  }
  const [big, small] = q >= p ? [q, p] : [p, q];
  const tens = Math.floor(big / 10) * 10;
  const units = big - tens;
  const fmtN = (x) => fmt(x, 0);
  if (!units || !tens) return `${fmtN(big)} × ${fmtN(small)}: multiplique ${fmtN(big / (tens ? 10 : 1))} × ${fmtN(small)} e acrescente o zero.`;
  return `Quebre em partes: ${fmtN(small)} × ${fmtN(tens)} = ${fmtN(small * tens)} e ${fmtN(small)} × ${fmtN(units)} = ${fmtN(small * units)}; some ${fmtN(small * tens)} + ${fmtN(small * units)}.`;
}

function divTip(total, n, unit, M) {
  const guess = Math.floor(unit / 10) * 10 || Math.floor(unit);
  return `Teste um valor redondo: ${fmt(n, 0)} × ${M(guess)} = ${M(n * guess)}; faltam ${M(total - n * guess)}, que ÷ ${fmt(n, 0)} dá ${M(unit - guess)}.`;
}

// ---------- equations ----------
// Every equation is built from its solution, so x is always a clean number.
// `equation` is displayed on its own; `context` is the optional business story.

const n0 = (v) => fmt(v, 2);
const mil = (v) => (v >= 1000 && v % 100 === 0 ? `${fmt(v / 1000, 1)} mil` : fmt(v, 0));
const coef = (k) => (k === 1 ? 'x' : `${n0(k)}x`);

function eq({ equation, context = '', x, unit = '', steps, tip, check }) {
  return {
    op: 'equation',
    equation,
    context,
    prompt: `${context ? `${context} ` : 'Ache o x: '}${equation}`,
    expr: equation,
    answer: x,
    unit,
    steps: [...steps, `Confira: ${check}`],
    tip,
  };
}

const equationsByLevel = {
  // One operation to undo.
  1(rng) {
    const kind = pick(rng, ['add', 'sub', 'mul', 'div']);
    if (kind === 'add' || kind === 'sub') {
      const plus = kind === 'add';
      const x = int(rng, 6, 80);
      const a = plus ? int(rng, 3, 60) : int(rng, 2, x - 1);
      const b = plus ? x + a : x - a;
      return eq({
        equation: `x ${plus ? '+' : '−'} ${a} = ${n0(b)}`, x,
        steps: [`x = ${n0(b)} ${plus ? '−' : '+'} ${a}`, `x = ${x}`],
        tip: plus
          ? `O ${a} está somando: passe para o outro lado subtraindo.`
          : `O ${a} está subtraindo: passe para o outro lado somando.`,
        check: `${x} ${plus ? '+' : '−'} ${a} = ${n0(b)}`,
      });
    }
    const a = int(rng, 2, 9);
    if (kind === 'mul') {
      const x = int(rng, 3, 30);
      return eq({
        equation: `${a}x = ${a * x}`, x,
        steps: [`x = ${a * x} ÷ ${a}`, `x = ${x}`],
        tip: `O ${a} multiplica o x: divida os dois lados por ${a}.`,
        check: `${a} × ${x} = ${a * x}`,
      });
    }
    const r = int(rng, 3, 25);
    return eq({
      equation: `x ÷ ${a} = ${r}`, x: a * r,
      steps: [`x = ${r} × ${a}`, `x = ${a * r}`],
      tip: `O ${a} divide o x: multiplique os dois lados por ${a}.`,
      check: `${a * r} ÷ ${a} = ${r}`,
    });
  },

  // Two operations: undo the sum first, then the product.
  2(rng) {
    const a = int(rng, 2, 9);
    if (rng() < 0.25) {
      const r = int(rng, 4, 20);
      const b = int(rng, 2, 30);
      return eq({
        equation: `x ÷ ${a} + ${b} = ${r + b}`, x: a * r,
        steps: [`x ÷ ${a} = ${r + b} − ${b} = ${r}`, `x = ${r} × ${a} = ${a * r}`],
        tip: `Desfaça de fora para dentro: primeiro tire o ${b}, depois multiplique por ${a}.`,
        check: `${a * r} ÷ ${a} + ${b} = ${r + b}`,
      });
    }
    const x = int(rng, 3, 25);
    const plus = rng() < 0.6;
    const b = plus ? int(rng, 2, 12) * 5 : int(rng, 1, a * x - 1);
    const c = plus ? a * x + b : a * x - b;
    const [sign, undo] = plus ? ['+', '−'] : ['−', '+'];
    return eq({
      equation: `${a}x ${sign} ${b} = ${c}`, x,
      steps: [`${a}x = ${c} ${undo} ${b} = ${a * x}`, `x = ${a * x} ÷ ${a} = ${x}`],
      tip: `Isole o termo com x antes de dividir: ${c} ${undo} ${b} = ${a * x}; só então ÷ ${a}.`,
      check: `${a} × ${x} ${sign} ${b} = ${c}`,
    });
  },

  // x on both sides, or parentheses.
  3(rng) {
    const x = int(rng, 2, 20);
    if (rng() < 0.35) {
      const a = int(rng, 2, 9);
      const b = int(rng, 1, 15);
      const total = a * (x + b);
      return eq({
        equation: `${a}(x + ${b}) = ${total}`, x,
        steps: [`x + ${b} = ${total} ÷ ${a} = ${x + b}`, `x = ${x + b} − ${b} = ${x}`],
        tip: `Não precisa distribuir: divida tudo por ${a} primeiro (${total} ÷ ${a} = ${x + b}).`,
        check: `${a} × (${x} + ${b}) = ${total}`,
      });
    }
    const c = int(rng, 1, 5);
    const k = int(rng, 2, 6); // a - c
    const a = c + k;
    const b = int(rng, 1, k * x - 1);
    const d = k * x - b; // ax − b = cx + d
    return eq({
      equation: `${a}x − ${b} = ${coef(c)} + ${d}`, x,
      steps: [`${a}x − ${coef(c)} = ${d} + ${b}`, `${k}x = ${k * x}`, `x = ${k * x} ÷ ${k} = ${x}`],
      tip: `Junte os x de um lado e os números do outro: ${a}x − ${coef(c)} = ${k}x e ${d} + ${b} = ${k * x}.`,
      check: `${a} × ${x} − ${b} = ${a * x - b} e ${c === 1 ? x : `${c} × ${x}`} + ${d} = ${c * x + d}`,
    });
  },

  // Decimal coefficients from everyday pricing.
  4(rng) {
    const kind = pick(rng, ['discount', 'raise', 'margin', 'commission']);
    const x = int(rng, 2, 40) * 100;
    if (kind === 'discount' || kind === 'raise') {
      const p = pick(rng, [10, 20, 25, 30, 50]);
      const down = kind === 'discount';
      const f = roundTo(down ? 1 - p / 100 : 1 + p / 100, 2);
      const r = roundTo(f * x, 2);
      return eq({
        context: down
          ? `Com ${p}% de desconto, o cliente pagou ${money(r)}. Preço original (x)?`
          : `Após reajuste de ${p}%, o contrato foi para ${money(r)}. Valor anterior (x)?`,
        equation: `${n0(f)}x = ${n0(r)}`, x, unit: 'R$',
        steps: [`x = ${n0(r)} ÷ ${n0(f)}`, `x = ${money(x)}`],
        tip: `${money(r)} é ${n0(f * 100)}% do valor original. 10% dele = ${money(r)} ÷ ${n0(f * 10)} = ${money(x / 10)}; × 10 = ${money(x)}.`,
        check: `${n0(f)} × ${n0(x)} = ${n0(r)}`,
      });
    }
    if (kind === 'margin') {
      const m = pick(rng, [10, 20, 30, 40, 50, 60]);
      const cost = roundTo(x * (1 - m / 100), 2);
      return eq({
        context: `Custo de ${money(cost)} e margem de ${m}% sobre o preço. Preço de venda (x)?`,
        equation: `x − ${n0(m / 100)}x = ${n0(cost)}`, x, unit: 'R$',
        steps: [`${n0(1 - m / 100)}x = ${n0(cost)}`, `x = ${n0(cost)} ÷ ${n0(1 - m / 100)} = ${money(x)}`],
        tip: `x é 1x: 1 − ${n0(m / 100)} = ${n0(1 - m / 100)}. O custo é ${100 - m}% do preço.`,
        check: `${n0(x)} − ${n0(roundTo(x * m / 100, 2))} = ${n0(cost)}`,
      });
    }
    const p = pick(rng, [5, 10, 20]);
    const fixed = int(rng, 4, 40) * 50;
    const sales = x * 10;
    const total = fixed + (sales * p) / 100;
    return eq({
      context: `Fixo de ${money(fixed)} mais ${p}% de comissão deu ${money(total)}. Total vendido (x)?`,
      equation: `${n0(p / 100)}x + ${n0(fixed)} = ${n0(total)}`, x: sales, unit: 'R$',
      steps: [`${n0(p / 100)}x = ${n0(total)} − ${n0(fixed)} = ${n0(total - fixed)}`, `x = ${n0(total - fixed)} ÷ ${n0(p / 100)} = ${money(sales)}`],
      tip: `Tire o fixo; o que sobra (${money(total - fixed)}) é ${p}% das vendas. Dividir por ${n0(p / 100)} é multiplicar por ${100 / p}.`,
      check: `${n0(p / 100)} × ${n0(sales)} + ${n0(fixed)} = ${n0(total)}`,
    });
  },

  // Business equations: break-even, target profit, comparing proposals.
  5(rng) {
    const kind = pick(rng, ['breakeven', 'target', 'compare', 'netRevenue']);
    if (kind === 'breakeven') {
      const unit = pick(rng, [10, 20, 25, 30, 40, 50]);
      const cost = int(rng, 1, 12) * 5;
      const x = int(rng, 2, 60) * 100;
      const fixed = unit * x;
      return eq({
        context: `Preço de ${money(unit + cost)}, custo variável de ${money(cost)} e custo fixo de R$ ${mil(fixed)}. Unidades para empatar (x)?`,
        equation: `${unit + cost}x = ${mil(fixed)} + ${cost}x`, x, unit: 'un',
        steps: [`${unit + cost}x − ${cost}x = ${mil(fixed)}`, `${unit}x = ${mil(fixed)}`, `x = ${mil(fixed)} ÷ ${unit} = ${fmt(x, 0)} unidades`],
        tip: `Cada unidade deixa ${money(unit + cost)} − ${money(cost)} = ${money(unit)}. Divida o custo fixo por esse valor.`,
        check: `${unit} × ${fmt(x, 0)} = ${fmt(fixed, 0)}`,
      });
    }
    if (kind === 'target') {
      const unit = pick(rng, [20, 25, 40, 50, 80]);
      const x = int(rng, 10, 60) * 100;
      const revenue = unit * x;
      const fixed = Math.max(1, Math.round((revenue * pick(rng, [0.3, 0.4, 0.5, 0.6])) / 1000)) * 1000;
      const profit = revenue - fixed;
      return eq({
        context: `Cada venda deixa ${money(unit)} e o custo fixo é R$ ${mil(fixed)}. Vendas para lucrar R$ ${mil(profit)} (x)?`,
        equation: `${unit}x − ${mil(fixed)} = ${mil(profit)}`, x, unit: 'un',
        steps: [`${unit}x = ${mil(profit)} + ${mil(fixed)} = ${mil(revenue)}`, `x = ${mil(revenue)} ÷ ${unit} = ${fmt(x, 0)}`],
        tip: `Some lucro e custo fixo (${mil(revenue)}) e divida pelo que cada venda deixa (${unit}).`,
        check: `${unit} × ${fmt(x, 0)} − ${fmt(fixed, 0)} = ${fmt(profit, 0)}`,
      });
    }
    if (kind === 'compare') {
      const low = int(rng, 2, 12) * 10;
      const diff = pick(rng, [10, 20, 25, 50]);
      const x = int(rng, 2, 30) * 10;
      const fixedB = int(rng, 1, 20) * 500;
      const fixedA = fixedB + diff * x;
      return eq({
        context: `Proposta A: R$ ${fmt(fixedA, 0)} + ${money(low)} por hora. B: R$ ${fmt(fixedB, 0)} + ${money(low + diff)} por hora. Com quantas horas (x) empatam?`,
        equation: `${fmt(fixedA, 0)} + ${low}x = ${fmt(fixedB, 0)} + ${low + diff}x`, x, unit: 'h',
        steps: [`${fmt(fixedA, 0)} − ${fmt(fixedB, 0)} = ${low + diff}x − ${low}x`, `${fmt(diff * x, 0)} = ${diff}x`, `x = ${fmt(diff * x, 0)} ÷ ${diff} = ${x} horas`],
        tip: `Compare só as diferenças: ${fmt(diff * x, 0)} a mais no fixo ÷ ${diff} a menos por hora.`,
        check: `A = ${fmt(fixedA + low * x, 0)} e B = ${fmt(fixedB + (low + diff) * x, 0)}`,
      });
    }
    const t = pick(rng, [10, 20, 25]);
    const f = roundTo(1 - t / 100, 2);
    const x = int(rng, 1, 20) * (t === 25 ? 40000 : 50000);
    const net = roundTo(f * x, 2);
    const cost = Math.max(1, Math.round((net * pick(rng, [0.3, 0.4, 0.5])) / 5000)) * 5000;
    return eq({
      context: `Impostos levam ${t}% da receita e os custos são R$ ${mil(cost)}. Receita (x) para sobrar R$ ${mil(net - cost)}?`,
      equation: `${n0(f)}x − ${mil(cost)} = ${mil(net - cost)}`, x, unit: 'R$',
      steps: [`${n0(f)}x = ${mil(net - cost)} + ${mil(cost)} = ${mil(net)}`, `x = ${mil(net)} ÷ ${n0(f)} = R$ ${mil(x)}`],
      tip: `Some custos e resultado (${mil(net)}): isso é ${100 - t}% da receita. Divida por ${n0(f)}.`,
      check: `${n0(f)} × ${mil(x)} = ${mil(net)}`,
    });
  },
};

// ---------- generators ----------
// Each returns { op, prompt, expr, answer, unit, steps, tip? }.
// Equations also return { equation, context }.

const gen = {
  percent(c) {
    const { rng, level, M } = c;
    if (level <= 1) {
      const p = pick(rng, [10, 20, 25, 50, 5]);
      const v = int(rng, 1, 50) * 20;
      const ans = (v * p) / 100;
      const scenario = pick(rng, [
        `Cliente pede ${p}% de desconto num pedido de ${M(v)}. Quanto é o desconto?`,
        `A comissão é de ${p}% sobre uma venda de ${M(v)}. Qual o valor da comissão?`,
        `O fornecedor reajustou ${p}% sobre ${M(v)}. Quanto é o aumento?`,
      ]);
      const ten = v / 10;
      const tips = {
        10: `10% é mover a vírgula uma casa: ${M(v)} → ${M(ten)}.`,
        20: `Ache 10% (${M(ten)}) e dobre: ${M(ten)} × 2 = ${M(ans)}.`,
        25: `25% é um quarto: ${M(v)} ÷ 2 = ${M(v / 2)}; ÷ 2 de novo = ${M(ans)}.`,
        50: `50% é a metade: ${M(v)} ÷ 2 = ${M(ans)}.`,
        5: `5% é metade de 10%: 10% = ${M(ten)}, metade = ${M(ans)}.`,
      };
      return {
        op: 'percent', prompt: scenario, expr: `${p}% × ${M(v)}`, answer: ans, unit: 'R$',
        steps: [`${p}% × ${M(v)} = ${M(ans)}`], tip: tips[p],
      };
    }
    const kind = pick(rng, ['final', 'growth']);
    if (kind === 'final') {
      const p = c.rate([15, 30, 12, 40, 35, 8], [7.5, 12.5, 3.5, 18, 22, 6.5]);
      const v = c.amount(100, 3000, 50);
      const disc = (v * p) / 100;
      const ans = v - disc;
      return {
        op: 'percent',
        prompt: `Proposta de ${M(v)} com ${fmt(p, 1)}% de desconto. Qual o valor final?`,
        expr: `${M(v)} × (1 − ${fmt(p, 1)}%)`, answer: ans, unit: 'R$',
        steps: [`${fmt(p, 1)}% × ${M(v)} = ${M(disc)}`, `${M(v)} − ${M(disc)} = ${M(ans)}`],
        tip: `Pague ${fmt(100 - p, 1)}% do valor: multiplique direto por ${fmt(1 - p / 100, 3)} em vez de calcular o desconto e subtrair.`,
      };
    }
    const g = c.rate([10, 20, 25, 40, 50, -20, -10, 15], [7.5, 12.5, -2.5, 3.2, 18, -8.4]);
    const a = c.amount(200, 5000, 100);
    const b = roundTo(a * (1 + g / 100), 2);
    return {
      op: 'percent',
      prompt: `O faturamento passou de ${M(a)} para ${M(b)}. Qual a variação percentual?`,
      expr: `(${M(b)} ÷ ${M(a)} − 1) × 100`, answer: g, unit: '%',
      steps: [`${M(b)} − ${M(a)} = ${M(b - a)}`, `${M(b - a)} ÷ ${M(a)} = ${pct(g)}`],
      tip: `Divida a diferença pelo valor inicial (${M(a)}), não pelo final. Confira: ${M(a)} × ${fmt(1 + g / 100, 3)} = ${M(b)}.`,
    };
  },

  margin(c) {
    const { rng, M } = c;
    const m = c.rate([10, 20, 25, 30, 40, 50, 60], [12.5, 17.5, 22, 35, 37.5, 42]);
    const kind = pick(rng, ['gross', 'net', 'markupPrice', 'costFromMargin', 'priceFromMargin']);
    if (kind === 'gross' || kind === 'net') {
      const price = c.amount(100, 2000, 20);
      const cost = roundTo(price * (1 - m / 100), 2);
      const net = kind === 'net';
      return {
        op: 'margin',
        prompt: net
          ? `Receita do projeto de ${M(price)} e custos totais de ${M(cost)}. Qual a margem líquida?`
          : `Produto vendido a ${M(price)} com custo de ${M(cost)}. Qual a margem bruta?`,
        expr: `(${M(price)} − ${M(cost)}) ÷ ${M(price)}`, answer: m, unit: '%',
        steps: [`${M(price)} − ${M(cost)} = ${M(price - cost)}`, `${M(price - cost)} ÷ ${M(price)} = ${pct(m)}`],
        tip: `Margem se mede sobre o preço: lucro ${M(price - cost)} ÷ preço ${M(price)}. Dividir pelo custo daria o markup (${pct((price - cost) / cost * 100)}).`,
      };
    }
    if (kind === 'markupPrice') {
      const mk = c.rate([20, 25, 30, 40, 50, 100], [15, 35, 45, 60, 12.5]);
      const cost = c.amount(40, 1500, 20);
      const ans = cost * (1 + mk / 100);
      return {
        op: 'margin',
        prompt: `Custo de ${M(cost)} e markup de ${fmt(mk, 1)}%. Qual o preço de venda?`,
        expr: `${M(cost)} × (1 + ${fmt(mk, 1)}%)`, answer: ans, unit: 'R$',
        steps: [`${fmt(mk, 1)}% × ${M(cost)} = ${M(cost * mk / 100)}`, `${M(cost)} + ${M(cost * mk / 100)} = ${M(ans)}`],
        tip: `Markup incide sobre o custo: multiplique por ${fmt(1 + mk / 100, 3)} (${M(cost)} × ${fmt(1 + mk / 100, 3)}).`,
      };
    }
    const price = c.amount(100, 2000, 20);
    const cost = roundTo(price * (1 - m / 100), 2);
    if (kind === 'costFromMargin') {
      return {
        op: 'margin',
        prompt: `Preço de venda de ${M(price)} com margem bruta de ${fmt(m, 1)}%. Qual o custo?`,
        expr: `${M(price)} × (1 − ${fmt(m, 1)}%)`, answer: cost, unit: 'R$',
        steps: [`${M(price)} × ${fmt(1 - m / 100, 3)} = ${M(cost)}`],
        tip: `Se a margem é ${fmt(m, 1)}%, o custo é ${fmt(100 - m, 1)}% do preço: ${M(price)} × ${fmt(1 - m / 100, 3)}.`,
      };
    }
    return {
      op: 'margin',
      prompt: `Custo de ${M(cost)}. Para ter margem de ${fmt(m, 1)}% sobre o preço, qual deve ser o preço de venda?`,
      expr: `${M(cost)} ÷ (1 − ${fmt(m, 1)}%)`, answer: price, unit: 'R$',
      steps: [`1 − ${pct(m)} = ${fmt(1 - m / 100, 3)}`, `${M(cost)} ÷ ${fmt(1 - m / 100, 3)} = ${M(price)}`],
      tip: `O custo é ${fmt(100 - m, 1)}% do preço, então divida por ${fmt(1 - m / 100, 3)}. Somar ${fmt(m, 1)}% ao custo daria um preço menor que o correto.`,
    };
  },

  mult(c) {
    const { rng, level, big, M } = c;
    let q, p;
    if (big) {
      q = int(rng, 12, 480) * 100;
      p = int(rng, 105, 9800) / 100;
    } else if (level <= 1) {
      q = int(rng, 2, 12);
      p = int(rng, 1, 19) * 5;
    } else {
      q = int(rng, 11, 40);
      p = int(rng, 12, 99);
    }
    const ans = q * p;
    const scenario = pick(rng, [
      [`Pedido de ${fmt(q, 0)} unidades a ${M(p)} cada. Qual o valor total?`, 'un'],
      [`Consultor cobra ${M(p)} por hora; projeto de ${fmt(q, 0)} horas. Qual o valor?`, 'h'],
      [`${fmt(q, 0)} licenças a ${M(p)} por mês. Quanto por mês no total?`, 'lic'],
    ]);
    return {
      op: 'mult', prompt: scenario[0], expr: `${fmt(q, 0)} × ${M(p)}`, answer: ans, unit: 'R$',
      steps: [`${fmt(q, 0)} × ${M(p)} = ${M(ans)}`],
      tip: multTip(q, p, M),
    };
  },

  div(c) {
    const { rng, big, M } = c;
    const kind = pick(rng, ['unit', 'monthly', 'split']);
    if (kind === 'monthly') {
      const m = big ? int(rng, 10, 900) * 1e4 : int(rng, 2, 90) * 50;
      const total = m * 12;
      return {
        op: 'div', prompt: `Contrato anual de ${M(total)}. Qual o valor mensal?`,
        expr: `${M(total)} ÷ 12`, answer: m, unit: 'R$',
        steps: [`${M(total)} ÷ 12 = ${M(m)}`],
        tip: `÷ 12 é ÷ 3 e depois ÷ 4: ${M(total)} ÷ 3 = ${M(total / 3)}; ÷ 4 = ${M(m)}.`,
      };
    }
    const n = big ? int(rng, 12, 250) * 100 : int(rng, 3, 25);
    const unit = big ? int(rng, 150, 9900) / 100 : int(rng, 4, 80);
    const total = roundTo(n * unit, 2);
    if (kind === 'split') {
      return {
        op: 'div', prompt: `Bônus de ${M(total)} dividido igualmente entre ${fmt(n, 0)} pessoas. Quanto cada uma recebe?`,
        expr: `${M(total)} ÷ ${fmt(n, 0)}`, answer: unit, unit: 'R$',
        steps: [`${M(total)} ÷ ${fmt(n, 0)} = ${M(unit)}`],
        tip: divTip(total, n, unit, M),
      };
    }
    return {
      op: 'div', prompt: `Lote de ${fmt(n, 0)} unidades custou ${M(total)}. Qual o custo unitário?`,
      expr: `${M(total)} ÷ ${fmt(n, 0)}`, answer: unit, unit: 'R$',
      steps: [`${M(total)} ÷ ${fmt(n, 0)} = ${M(unit)}`],
      tip: divTip(total, n, unit, M),
    };
  },

  addsub(c) {
    const { rng, level, big, M } = c;
    const val = () => (big ? int(rng, 120, 9800) * 1e4 : level <= 1 ? int(rng, 11, 95) * 5 : int(rng, 105, 990));
    if (rng() < 0.5) {
      const items = [val(), val(), val()];
      const ans = items.reduce((a, b) => a + b, 0);
      return {
        op: 'addsub',
        prompt: `Proposta com três itens: consultoria ${M(items[0])}, licenças ${M(items[1])} e treinamento ${M(items[2])}. Qual o total?`,
        expr: items.map(M).join(' + '), answer: ans, unit: 'R$',
        steps: [`${M(items[0])} + ${M(items[1])} = ${M(items[0] + items[1])}`, `+ ${M(items[2])} = ${M(ans)}`],
        tip: `Arredonde e ajuste: ${items.map((x) => M(roundStep(x, big ? 1e6 : 100))).join(' + ')} ≈ ${M(items.reduce((a, x) => a + roundStep(x, big ? 1e6 : 100), 0))}; depois corrija as sobras.`,
      };
    }
    const spent = [val(), val()];
    const budget = Math.ceil((spent[0] + spent[1]) * (1.2 + rng()) / (big ? 1e5 : 100)) * (big ? 1e5 : 100);
    const ans = budget - spent[0] - spent[1];
    return {
      op: 'addsub',
      prompt: `Orçamento de ${M(budget)}. Já foram gastos ${M(spent[0])} e ${M(spent[1])}. Quanto resta?`,
      expr: `${M(budget)} − ${M(spent[0])} − ${M(spent[1])}`, answer: ans, unit: 'R$',
      steps: [`${M(spent[0])} + ${M(spent[1])} = ${M(spent[0] + spent[1])}`, `${M(budget)} − ${M(spent[0] + spent[1])} = ${M(ans)}`],
      tip: `Some os gastos (${M(spent[0] + spent[1])}) e faça uma única subtração. Para subtrair, complete até o próximo número redondo.`,
    };
  },

  proportion(c) {
    const { rng, big, M } = c;
    const kind = pick(rng, ['price', 'inverse', 'production', 'projection']);
    if (kind === 'price') {
      const a = pick(rng, [4, 5, 6, 8, 12, 15, 20]);
      const u = big ? int(rng, 150, 4000) * 100 : int(rng, 3, 60) * 5;
      const b = a * u;
      const k = pick(rng, [2, 3, 5, 7, 9, 14, 18, 25, 30]);
      const ans = k * u;
      return {
        op: 'proportion',
        prompt: `Se ${a} licenças custam ${M(b)}, quanto custam ${k} licenças?`,
        expr: `${M(b)} × ${k} ÷ ${a}`, answer: ans, unit: 'R$',
        steps: [`${M(b)} ÷ ${a} = ${M(u)} por licença`, `${M(u)} × ${k} = ${M(ans)}`],
        tip: `Ache o valor de 1 licença (${M(b)} ÷ ${a} = ${M(u)}) e multiplique por ${k}.`,
      };
    }
    if (kind === 'inverse') {
      const a = pick(rng, [4, 6, 8, 10, 12]);
      const d = pick(rng, [6, 9, 10, 12, 15, 18, 20, 30]);
      const total = a * d;
      const divisors = [2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24, 30].filter((x) => x !== a && total % x === 0);
      const b = pick(rng, divisors);
      const ans = total / b;
      return {
        op: 'proportion',
        prompt: `Uma equipe de ${a} consultores conclui o diagnóstico em ${d} dias. Com ${b} consultores, em quantos dias?`,
        expr: `${a} × ${d} ÷ ${b}`, answer: ans, unit: 'dias',
        steps: [`Proporção inversa: ${a} × ${d} = ${total} dias-pessoa`, `${total} ÷ ${b} = ${fmt(ans)} dias`],
        tip: `Mais gente, menos tempo: o trabalho total (${total} dias-pessoa) é fixo; divida por ${b}.`,
      };
    }
    if (kind === 'production') {
      const h = pick(rng, [2, 3, 4, 5, 6, 8]);
      const perH = big ? int(rng, 12, 900) * 100 : int(rng, 3, 40) * 5;
      const a = perH * h;
      const k = pick(rng, [6, 7, 9, 10, 12, 16, 20, 24].filter((x) => x !== h));
      const ans = perH * k;
      return {
        op: 'proportion',
        prompt: `A fábrica produz ${fmt(a, 0)} unidades em ${h} horas. Quantas unidades em ${k} horas?`,
        expr: `${fmt(a, 0)} × ${k} ÷ ${h}`, answer: ans, unit: 'un',
        steps: [`${fmt(a, 0)} ÷ ${h} = ${fmt(perH, 0)} por hora`, `${fmt(perH, 0)} × ${k} = ${fmt(ans, 0)}`],
        tip: `Ache a produção por hora (${fmt(perH, 0)}) e multiplique por ${k}.`,
      };
    }
    const months = pick(rng, [2, 3, 4, 6]);
    const perMonth = big ? int(rng, 12, 400) * 1e5 : int(rng, 2, 60) * 50;
    const acc = perMonth * months;
    const ans = perMonth * 12;
    return {
      op: 'proportion',
      prompt: `Receita de ${M(acc)} nos primeiros ${months} meses. No mesmo ritmo, qual a projeção para 12 meses?`,
      expr: `${M(acc)} × 12 ÷ ${months}`, answer: ans, unit: 'R$',
      steps: [`12 ÷ ${months} = ${fmt(12 / months, 2)}`, `${M(acc)} × ${fmt(12 / months, 2)} = ${M(ans)}`],
      tip: `Ache o valor de 1 mês (${M(acc)} ÷ ${months} = ${M(perMonth)}) e multiplique por 12.`,
    };
  },

  interest(c) {
    const { rng, big, M } = c;
    const C = big ? int(rng, 10, 500) * 1e5 : int(rng, 1, 40) * 500;
    const kind = pick(rng, ['monthly', 'yearly', 'amount']);
    if (kind === 'yearly') {
      const i = c.rate([12, 24, 6, 18, 36], [9.6, 13.2, 10.8, 15]);
      const t = pick(rng, [3, 4, 6, 8, 9]);
      const ans = (C * i / 100 / 12) * t;
      return {
        op: 'interest',
        prompt: `Aplicação de ${M(C)} a ${fmt(i, 1)}% ao ano, juros simples, por ${t} meses. Quanto rende de juros?`,
        expr: `${M(C)} × ${fmt(i, 1)}% ÷ 12 × ${t}`, answer: ans, unit: 'R$',
        steps: [`${fmt(i, 1)}% a.a. = ${fmt(i / 12, 2)}% a.m.`, `${M(C)} × ${fmt(i / 12, 2)}% × ${t} = ${M(ans)}`],
        tip: `${t} meses são ${fmt(t / 12, 2)} do ano: aplique ${fmt(i * t / 12, 2)}% (${fmt(i, 1)}% × ${t}/12) sobre ${M(C)}.`,
      };
    }
    const i = c.rate([1, 2, 3, 5, 1.5], [0.8, 1.2, 2.5, 1.75]);
    const t = pick(rng, [2, 3, 4, 5, 6, 10, 12]);
    const J = C * (i / 100) * t;
    if (kind === 'amount') {
      return {
        op: 'interest',
        prompt: `Empréstimo de ${M(C)} a ${fmt(i, 2)}% ao mês, juros simples, por ${t} meses. Qual o montante a pagar?`,
        expr: `${M(C)} × (1 + ${fmt(i, 2)}% × ${t})`, answer: C + J, unit: 'R$',
        steps: [`Juros: ${M(C)} × ${fmt(i, 2)}% × ${t} = ${M(J)}`, `${M(C)} + ${M(J)} = ${M(C + J)}`],
        tip: `Fator único: ${M(C)} × (1 + ${fmt(i * t, 2)}%) = ${M(C)} × ${fmt(1 + i * t / 100, 4)}.`,
      };
    }
    return {
      op: 'interest',
      prompt: `Fatura de ${M(C)} paga com ${t} meses de atraso, juros simples de ${fmt(i, 2)}% ao mês. Qual o valor dos juros?`,
      expr: `${M(C)} × ${fmt(i, 2)}% × ${t}`, answer: J, unit: 'R$',
      steps: [`${fmt(i, 2)}% × ${t} = ${fmt(i * t, 2)}%`, `${fmt(i * t, 2)}% × ${M(C)} = ${M(J)}`],
      tip: `Juros simples: some as taxas (${fmt(i, 2)}% × ${t} = ${fmt(i * t, 2)}%) e aplique uma vez; 1% de ${M(C)} = ${M(C / 100)}.`,
    };
  },

  sequence(c) {
    const { rng, M } = c;
    const kind = pick(rng, ['pctMinus', 'discountTax', 'markupCommission', 'successive', 'taxCosts']);
    if (kind === 'pctMinus') {
      const p = c.rate([10, 20, 25, 30, 40], [12.5, 17.5, 35, 8]);
      const v = c.amount(200, 3000, 100);
      const part = (v * p) / 100;
      const d = c.big ? roundStep(part * pick(rng, [0.1, 0.2, 0.3]), 1e4) : pick(rng, [10, 20, 25, 50, 80]);
      const ans = part - d;
      return {
        op: 'sequence',
        prompt: `${fmt(p, 1)}% de ${M(v)} menos ${M(d)}. Quanto dá?`,
        expr: `${fmt(p, 1)}% × ${M(v)} − ${M(d)}`, answer: ans, unit: 'R$',
        steps: [`${fmt(p, 1)}% × ${M(v)} = ${M(part)}`, `${M(part)} − ${M(d)} = ${M(ans)}`],
        tip: `Parta de 10% (${M(v / 10)}) para chegar a ${fmt(p, 1)}% = ${M(part)}; só depois subtraia ${M(d)}.`,
      };
    }
    if (kind === 'discountTax') {
      const p = c.rate([10, 20, 25], [12, 15, 7.5]);
      const t = c.rate([10, 5, 20], [8.5, 12, 3.65]);
      const v = c.amount(200, 2000, 100);
      const after = v * (1 - p / 100);
      const ans = after * (1 + t / 100);
      return {
        op: 'sequence',
        prompt: `Produto de ${M(v)} com ${fmt(p, 1)}% de desconto e, em seguida, ${fmt(t, 2)}% de imposto sobre o valor com desconto. Qual o valor final?`,
        expr: `${M(v)} × (1 − ${fmt(p, 1)}%) × (1 + ${fmt(t, 2)}%)`, answer: ans, unit: 'R$',
        steps: [`${M(v)} × ${fmt(1 - p / 100, 3)} = ${M(after)}`, `${M(after)} × ${fmt(1 + t / 100, 4)} = ${M(ans)}`],
        tip: `Aplique um fator de cada vez. Cuidado: −${fmt(p, 1)}% e +${fmt(t, 2)}% não se anulam; o fator combinado é ${fmt((1 - p / 100) * (1 + t / 100), 4)}.`,
      };
    }
    if (kind === 'markupCommission') {
      const mk = c.rate([20, 25, 50, 100], [30, 40, 60]);
      const k = c.rate([5, 10], [3, 4, 6, 8]);
      const cost = c.amount(100, 1000, 20);
      const price = cost * (1 + mk / 100);
      const ans = price * (1 - k / 100);
      return {
        op: 'sequence',
        prompt: `Custo de ${M(cost)}, markup de ${fmt(mk, 1)}% e comissão de ${fmt(k, 1)}% sobre o preço de venda. Quanto sobra após a comissão?`,
        expr: `${M(cost)} × (1 + ${fmt(mk, 1)}%) × (1 − ${fmt(k, 1)}%)`, answer: ans, unit: 'R$',
        steps: [`Preço: ${M(cost)} × ${fmt(1 + mk / 100, 2)} = ${M(price)}`, `Comissão: ${fmt(k, 1)}% × ${M(price)} = ${M(price * k / 100)}`, `${M(price)} − ${M(price * k / 100)} = ${M(ans)}`],
        tip: `A comissão incide sobre o preço, não sobre o custo. Fator único: ${fmt(1 + mk / 100, 2)} × ${fmt(1 - k / 100, 2)} = ${fmt((1 + mk / 100) * (1 - k / 100), 4)}.`,
      };
    }
    if (kind === 'successive') {
      const a = c.rate([10, 20], [15, 5]);
      const b = c.rate([10, 20, 25, 50], [10, 12]);
      const ans = (1 - (1 - a / 100) * (1 - b / 100)) * 100;
      return {
        op: 'sequence',
        prompt: `O cliente recebe dois descontos sucessivos: ${fmt(a, 1)}% e depois ${fmt(b, 1)}%. Qual o desconto total equivalente?`,
        expr: `1 − (1 − ${fmt(a, 1)}%) × (1 − ${fmt(b, 1)}%)`, answer: ans, unit: '%',
        steps: [`${fmt(1 - a / 100, 2)} × ${fmt(1 - b / 100, 2)} = ${fmt((1 - a / 100) * (1 - b / 100), 4)}`, `1 − ${fmt((1 - a / 100) * (1 - b / 100), 4)} = ${pct(ans, 2)}`],
        tip: 'Descontos sucessivos não se somam: multiplique os fatores.',
      };
    }
    const r = c.amount(1000, 10000, 500);
    const t = c.rate([10, 20, 15], [9.25, 16.33, 11.5]);
    const tax = (r * t) / 100;
    const costs = c.big ? roundStep(r * pick(rng, [0.3, 0.4, 0.5]), 1e5) : Math.round((r * pick(rng, [0.3, 0.4, 0.5])) / 100) * 100;
    const ans = r - tax - costs;
    return {
      op: 'sequence',
      prompt: `Faturamento de ${M(r)}, impostos de ${fmt(t, 2)}% sobre o faturamento e custos de ${M(costs)}. Qual o resultado?`,
      expr: `${M(r)} × (1 − ${fmt(t, 2)}%) − ${M(costs)}`, answer: ans, unit: 'R$',
      steps: [`Impostos: ${fmt(t, 2)}% × ${M(r)} = ${M(tax)}`, `${M(r)} − ${M(tax)} − ${M(costs)} = ${M(ans)}`],
      tip: `Fique com ${fmt(100 - t, 2)}% do faturamento (${M(r - tax)}) e só então subtraia os custos.`,
    };
  },

  equation(c) {
    return equationsByLevel[c.level](c.rng);
  },
};

/** Acceptable absolute error for an answer. */
export function toleranceFor(answer, unit, level) {
  if (unit === '%') return level >= 5 ? 0.5 : 0.1;
  const rel = level >= 5 ? 0.01 : 0.002;
  return Math.max(0.01, Math.abs(answer) * rel);
}

let seq = 0;

/**
 * Creates a question. `op` forces an operation type; otherwise the level's
 * mix is used (70% focus, 30% review).
 */
export function generateQuestion(level, { op, rng = Math.random } = {}) {
  const info = levelInfo(level);
  let chosen = op;
  if (!chosen) {
    const pool = info.review.length && rng() < 0.3 ? info.review : info.focus;
    chosen = pick(rng, pool);
  }
  const q = gen[chosen](ctx(rng, info.n));
  const answer = roundTo(q.answer, 4);
  return {
    ...q,
    id: `${Date.now().toString(36)}-${(seq++).toString(36)}`,
    level: info.n,
    answer,
    tolerance: toleranceFor(answer, q.unit, info.n),
    timeLimit: timeLimitFor(info.n, q.op),
  };
}

export function isCorrect(question, value) {
  if (value == null || !Number.isFinite(value)) return false;
  return Math.abs(value - question.answer) <= question.tolerance + 1e-9;
}

export function formatAnswer(q) {
  if (q.unit === '%') return pct(q.answer, 2);
  if (q.unit === 'R$') return q.level >= 5 ? moneyCompact(q.answer) : money(q.answer);
  const suffix = q.unit === 'un' ? ' unidades' : q.unit ? ` ${q.unit}` : '';
  return `${fmt(q.answer, 2)}${suffix}`;
}
