// Each operation has its own color and glyph, used wherever it appears
// (training grid, drill, summary, dashboard).
const G = {
  percent: <><path d="M17 7 7 17" /><circle cx="8" cy="8" r="2" /><circle cx="16" cy="16" r="2" /></>,
  margin: <><path d="M5 18h14" /><path d="M7.5 18v-4M12 18V10.5M16.5 18V6.5" /></>,
  mult: <path d="M7.5 7.5l9 9M16.5 7.5l-9 9" />,
  div: <><path d="M6 12h12" /><path d="M12 7h.01M12 17h.01" strokeWidth="3" /></>,
  addsub: <path d="M8.5 5.5v6M5.5 8.5h6M12.5 16h6M17 6.5 7 17.5" />,
  proportion: <><path d="M5 9h12M14 6l3 3-3 3" /><path d="M19 15.5H7M10 12.5l-3 3 3 3" /></>,
  interest: <><circle cx="12" cy="12" r="7.25" /><path d="M12 8v4.2l2.8 1.8" /></>,
  sequence: <path d="M5 17.5h4.7v-5h4.6v-5H19" />,
  equation: <><path d="M5 8l5.5 8M10.5 8 5 16" /><path d="M14 10.3h5M14 13.9h5" /></>,
};

export default function OpIcon({ op, size }) {
  return (
    <span className={`op-icon op-${op}`} style={size ? { '--s': `${size}px` } : undefined} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{G[op]}</svg>
    </span>
  );
}
