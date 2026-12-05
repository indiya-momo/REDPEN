import CriteriaHoverTip from '../CriteriaHoverTip.jsx';
import SpaceVisibleInput from '../SpaceVisibleInput.jsx';

/**
 * @param {{
 *   value: string,
 *   onChange: (value: string) => void,
 *   onRegister: () => void,
 *   placeholder: string,
 *   ariaLabel: string,
 *   inputClassName?: string,
 *   registerDisabled?: boolean,
 *   hideLimitTitle?: boolean,
 *   addButtonGuideAttr?: string,
 *   onAddButtonClick?: () => void,
 *   addAriaLabel?: string,
 *   addLabel?: string,
 *   useSpaceVisible?: boolean,
 * }} props
 */
export default function ConsistencyRegisterField({
  value,
  onChange,
  onRegister,
  placeholder,
  ariaLabel,
  inputClassName,
  registerDisabled = false,
  hideLimitTitle = false,
  addButtonGuideAttr,
  onAddButtonClick,
  addAriaLabel = '등록',
  addLabel = '등록',
  useSpaceVisible = true,
}) {
  const inputClasses = [
    'consistency-register-field__input',
    'field-input',
    inputClassName,
  ]
    .filter(Boolean)
    .join(' ');

  const isFindAction = addLabel === '찾기';

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!registerDisabled) onRegister();
    }
  };

  const isTextAdd = addLabel !== '+';
  const limitTip =
    registerDisabled && !hideLimitTitle
      ? '등록 한도에 도달했습니다'
      : undefined;

  const addButton = (
    <button
      type="button"
      className={[
        'btn-add',
        'consistency-register-add-btn',
        'consistency-register-field__add',
        isTextAdd ? 'consistency-register-add-btn--label' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-work-guide={addButtonGuideAttr || undefined}
      onClick={() => {
        if (!isFindAction) onAddButtonClick?.();
        if (!registerDisabled) onRegister();
      }}
      disabled={registerDisabled}
      aria-label={addAriaLabel}
    >
      {addLabel}
    </button>
  );

  return (
    <div className="tail-form">
      <div className="consistency-register-field">
        {useSpaceVisible ? (
          <SpaceVisibleInput
            className={inputClasses}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            aria-label={ariaLabel}
            onKeyDown={onKeyDown}
          />
        ) : (
          <input
            type="text"
            className={inputClasses}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
        )}
        {limitTip ? (
          <CriteriaHoverTip tip={limitTip}>{addButton}</CriteriaHoverTip>
        ) : (
          addButton
        )}
      </div>
    </div>
  );
}
