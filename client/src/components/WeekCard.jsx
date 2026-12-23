import Ring from './Ring.jsx';
import { fmt } from '../lib/numbers.js';

const NAMES = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Weekly goal ring plus questions answered on each day of the week. */
export default function WeekCard({ week, days, children }) {
  const today = (new Date().getDay() + 6) % 7;
  const max = Math.max(...days, 1);
  return (
    <div className="card week">
      <h2>Meta semanal</h2>
      <div className="week-body">
        <Ring ratio={week.ratio} size={104} label={`${week.done} de ${week.goal} questões nesta semana`}>
          <strong className="ring-big">{week.done}</strong>
          <span className="ring-small">de {week.goal}</span>
        </Ring>
        <div className="days" role="img" aria-label={`Questões por dia, de segunda a domingo: ${days.join(', ')}`}>
          {days.map((n, i) => (
            <div key={i} className="day" data-today={i === today} data-future={i > today}>
              <span className="day-n">{n > 0 ? n : ''}</span>
              <span className="day-bar"><span style={{ height: `${n ? Math.max(10, (n / max) * 100) : 0}%` }} /></span>
              <span className="day-l">{NAMES[i]}</span>
            </div>
          ))}
        </div>
      </div>
      {children || (
        <p className="footnote" style={{ margin: '12px 0 0' }}>
          {week.done >= week.goal ? 'Meta da semana cumprida.' : `Faltam ${fmt(week.goal - week.done, 0)} questões até domingo.`}
        </p>
      )}
    </div>
  );
}
