const base = { viewBox: '0 0 24 24', 'aria-hidden': true };
const line = { ...base, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const Logo = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="#1257B8" />
    <path d="M44 16 20 48" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <circle cx="21.5" cy="21.5" r="5.5" fill="none" stroke="#fff" strokeWidth="4" />
    <circle cx="42.5" cy="42.5" r="5.5" fill="none" stroke="#A9D0FF" strokeWidth="4" />
  </svg>
);

// Tab icons: outline at rest, filled when selected (as SF Symbols do in tab bars).
export const IconTrain = ({ filled }) => (filled ? (
  <svg {...base}><path fill="currentColor" d="M9.5 1.75h5a.75.75 0 0 1 0 1.5H13v1.8A8.5 8.5 0 1 1 11 5.05v-1.8H9.5a.75.75 0 0 1 0-1.5Z" /><path d="M12 9v4.2l2.6 2.6" fill="none" stroke="var(--surface)" strokeWidth="1.9" strokeLinecap="round" /></svg>
) : (
  <svg {...line}><circle cx="12" cy="13.5" r="7.75" /><path d="M12 9.5v4l2.5 2.5M9.5 2.5h5M12 2.5v3.25" /></svg>
));
export const IconCalc = ({ filled }) => (filled ? (
  <svg {...base}><rect x="4.5" y="2.5" width="15" height="19" rx="3" fill="currentColor" /><g fill="none" stroke="var(--surface)" strokeWidth="1.9" strokeLinecap="round"><path d="M8.5 7h7" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" strokeWidth="2.4" /></g></svg>
) : (
  <svg {...line}><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" /></svg>
));
export const IconChart = ({ filled }) => (filled ? (
  <svg {...base}><rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" /><path d="M7 15.5l3.2-4 2.8 2.6L17 8.5" fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
) : (
  <svg {...line}><path d="M4 20V4M4 20h16M8 15.5l3.5-4.5 3 3 5-6" /></svg>
));
export const IconUser = ({ filled }) => (filled ? (
  <svg {...base} fill="currentColor"><circle cx="12" cy="8" r="4.25" /><path d="M3.75 20.25C5.2 16.3 8.3 14.25 12 14.25s6.8 2.05 8.25 6a.9.9 0 0 1-.85 1.2H4.6a.9.9 0 0 1-.85-1.2Z" /></svg>
) : (
  <svg {...line}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
));

export const IconCheck = () => (
  <svg {...base}><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="var(--surface)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const IconX = () => (
  <svg {...base}><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" fill="none" stroke="var(--surface)" strokeWidth="2.2" strokeLinecap="round" /></svg>
);
export const IconBulb = () => (
  <svg {...line}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3Z" /></svg>
);
