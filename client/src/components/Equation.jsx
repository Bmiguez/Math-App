/** Displays an equation with the unknown set apart from the numbers. */
export default function Equation({ text }) {
  return (
    <p className="equation" data-long={text.length > 17}>
      {text.split(/(x)/).map((t, i) => (t === 'x' ? <var key={i}>x</var> : t))}
    </p>
  );
}
