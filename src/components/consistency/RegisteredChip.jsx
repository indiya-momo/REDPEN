import DismissButton from './DismissButton.jsx';

/**
 * @param {{
 *   label: string,
 *   note?: string,
 *   onRemove?: () => void,
 * }} props
 */
export default function RegisteredChip({ label, note, onRemove }) {
  return (
    <li className="registered-chip">
      <span className="find registered-chip__text">{label}</span>
      {note ? (
        <span className="registered-chip__note">({note})</span>
      ) : null}
      {onRemove ? <DismissButton label={label} onClick={onRemove} /> : null}
    </li>
  );
}
