// Label/value rows for the modals: the reference rates in "Cómo funciona" and the lot detail.
import './FactList.css';

/** `rows` is a list of [label, value] pairs. */
export default function FactList({ rows }) {
  return (
    <dl className="fact-list">
      {rows.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}
