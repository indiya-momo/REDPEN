import { consistencyEntryKey, consistencyEntryLabel } from './entryLabel.js';
import DismissButton from './DismissButton.jsx';

/**
 * @param {{
 *   entries: { tailWord: string, displayLabel?: string }[],
 *   pinnedTailWord: string | null,
 *   onPin: (tailWord: string) => void,
 *   onRemove: (tailWord: string) => void,
 *   guidePinTailWord?: string | null,
 *   readOnly?: boolean,
 *   inline?: boolean,
 * }} props
 */
export default function UnifyRegisteredList({
  entries,
  pinnedTailWord,
  onPin,
  onRemove,
  guidePinTailWord = null,
  readOnly = false,
  inline = false,
}) {
  if (!entries.length) return null;

  return (
    <ul
      className={
        inline
          ? 'tail-list tail-list--unify unify-tag-field__chips'
          : 'tail-list tail-list--unify'
      }
    >
        {entries.map((row) => {
          const label = consistencyEntryLabel(row);
          const isPinned = pinnedTailWord === row.tailWord;
          const isGuidePin =
            guidePinTailWord != null && row.tailWord === guidePinTailWord;
          const pinMark = isPinned ? (
            <span className="consistency-unify-pin-mark" aria-hidden>
              📌
            </span>
          ) : null;
          const chipText = (
            <span className="find registered-chip__text">{label}</span>
          );
          return (
            <li
              key={consistencyEntryKey(row)}
              className={`registered-chip registered-chip--unify${isPinned ? ' registered-chip--unify-pinned' : ''}`}
            >
              {readOnly ? (
                <span className="consistency-unify-chip-btn">
                  {pinMark}
                  {chipText}
                </span>
              ) : (
                <button
                  type="button"
                  className="consistency-unify-chip-btn"
                  data-work-guide={isGuidePin ? 'unify-pin-silla' : undefined}
                  aria-label={
                    isPinned
                      ? `${label} 통일형 고정 해제`
                      : `${label} 통일형으로 지정`
                  }
                  aria-pressed={isPinned}
                  onClick={() => onPin(row.tailWord)}
                >
                  {pinMark}
                  {chipText}
                </button>
              )}
              {onRemove ? (
                <DismissButton
                  label={label}
                  onClick={() => onRemove(row.tailWord)}
                />
              ) : null}
            </li>
          );
        })}
    </ul>
  );
}
