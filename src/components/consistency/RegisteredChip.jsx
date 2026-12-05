import DismissButton from './DismissButton.jsx';

/**
 * @param {{
 *   label: string,
 *   note?: string,
 *   onRemove?: () => void,
 * }} props
 */
export default function RegisteredChip({ label, note, onRemove }) {
  const noteAfterAt = Boolean(note && label.startsWith('@'));
  const textBeforeNote = noteAfterAt ? '@' : label;
  const textAfterNote = noteAfterAt ? label.slice(1) : '';
  return (
    <li className="registered-chip">
      <span className="find registered-chip__text">{textBeforeNote}</span>
      {note ? (
        <span className="registered-chip__note">({note})</span>
      ) : null}
      {textAfterNote ? (
        <span className="find registered-chip__text">{textAfterNote}</span>
      ) : null}
      {onRemove ? <DismissButton label={label} onClick={onRemove} /> : null}
    </li>
  );
}
