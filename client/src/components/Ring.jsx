/** Circular progress (0–1) with its value in the middle. */
export default function Ring({ ratio, size = 112, stroke = 11, label, children }) {
  const r = (size - stroke) / 2;
  const v = Math.max(0, Math.min(1, ratio || 0));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        {v > 0 && (
          <circle
            className="ring-value" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke}
            pathLength="1" strokeDasharray={`${v} 1`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="ring-center" aria-hidden="true">{children}</div>
    </div>
  );
}
