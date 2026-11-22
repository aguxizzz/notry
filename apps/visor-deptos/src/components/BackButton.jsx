// Dark round back button, one step back (App.jsx goBack). Shared by the phone top bar
// and the head of the desktop floor card; on the facade it folds to zero width (.back-btn
// in index.css) so the name slides into its place.
export default function BackButton({ shown, label, onClick }) {
  return (
    <button
      type="button"
      className={`back-btn${shown ? ' is-in' : ''}`}
      aria-label={label}
      tabIndex={shown ? 0 : -1}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}
