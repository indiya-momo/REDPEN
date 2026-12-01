import { useEffect, useState } from 'react';
import DetailsChevron from './DetailsChevron.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import {
  appendPageLabelSuffix,
  formatSystemPageLabel,
  stripPageLabelPrefix,
} from '../lib/printedPageDisplay.js';
import {
  TWO_PAGE_LAYOUT_AUTO,
  TWO_PAGE_LAYOUT_SINGLE,
  TWO_PAGE_LAYOUT_SPREAD,
  layoutModeShortLabel,
} from '../lib/twoPageView.js';

/**
 * @param {{
 *   currentSystemPage: number,
 *   active: boolean,
 *   currentPrintedLabel: string,
 *   previewPrintedLabel?: string,
 *   firstPageSingle: boolean,
 *   onFirstPageSingleChange: (v: boolean) => void,
 *   onCalibrateFromInput: (raw: string, isSpread: boolean) => void,
 *   onCalibratePress?: () => void,
 *   onHeaderPointerDown?: (event: import('react').PointerEvent<HTMLElement>) => void,
 *   twoPageViewEnabled?: boolean,
 *   onTwoPageViewChange?: (v: boolean) => void,
 *   twoPageLayout?: string,
 *   twoPageLayoutOverride?: string,
 *   onTwoPageLayoutOverrideChange?: (v: string) => void,
 *   guideSpotlight?: boolean,
 *   variant?: 'panel' | 'popover',
 *   inputId?: string,
 * }} props
 */
export default function PrintedPageSetup({
  currentSystemPage,
  active,
  currentPrintedLabel,
  previewPrintedLabel = '',
  firstPageSingle,
  onFirstPageSingleChange,
  onCalibrateFromInput,
  onCalibratePress,
  onHeaderPointerDown,
  twoPageViewEnabled = false,
  onTwoPageViewChange,
  twoPageLayout = TWO_PAGE_LAYOUT_SINGLE,
  twoPageLayoutOverride = TWO_PAGE_LAYOUT_AUTO,
  onTwoPageLayoutOverrideChange,
  guideSpotlight = false,
  variant = 'panel',
  inputId = 'printed-page-input',
}) {
  const [draft, setDraft] = useState('');
  const spreadFile = twoPageLayout === TWO_PAGE_LAYOUT_SPREAD;
  const viewLocked = spreadFile;
  const viewChecked = viewLocked || twoPageViewEnabled;
  const formLabel = layoutModeShortLabel(twoPageLayoutOverride, twoPageLayout);

  const displayTarget =
    draft.trim() ||
    (active
      ? stripPageLabelPrefix(currentPrintedLabel)
      : previewPrintedLabel.trim()) ||
    '…';

  useEffect(() => {
    if (active) {
      setDraft(stripPageLabelPrefix(currentPrintedLabel));
    } else {
      setDraft('');
    }
  }, [active, currentPrintedLabel]);

  const submitCalibration = () => {
    onCalibratePress?.();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onCalibrateFromInput(trimmed, spreadFile);
  };

  const filePageLabel = formatSystemPageLabel(currentSystemPage);
  const manuscriptPageLabel = active
    ? currentPrintedLabel.trim() ||
      (displayTarget !== '…' ? appendPageLabelSuffix(displayTarget) : '…')
    : '';

  const isPopover = variant === 'popover';
  const title = isPopover ? '페이지 맞추기' : '파일 - 원고 페이지 맞추기';
  const showTwoPage = typeof onTwoPageViewChange === 'function';
  const exampleInput = spreadFile ? '6-7' : '6';

  const twoPageCheckbox = (
    <label
      className={[
        'printed-page-setup__inline-opt',
        viewLocked ? 'printed-page-setup__inline-opt--locked' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        type="checkbox"
        checked={viewChecked}
        disabled={viewLocked}
        onChange={(e) => {
          if (viewLocked) return;
          onTwoPageViewChange(e.target.checked);
        }}
      />
      <span>양면 보기</span>
    </label>
  );

  return (
    <section
      className={[
        'printed-page-setup',
        isPopover ? 'printed-page-setup--popover' : '',
        guideSpotlight ? 'work-guide-spotlight' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-work-guide={isPopover ? undefined : 'page-calibration'}
      aria-label={title}
    >
      <p
        className={[
          'printed-page-setup__title panel-criteria-heading',
          onHeaderPointerDown ? 'printed-page-setup__title--drag' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onPointerDown={onHeaderPointerDown}
      >
        {title}
      </p>

      <div className="printed-page-setup__body">
        <div className="printed-page-setup__hint-row">
          <p className="printed-page-setup__hint">
            {active ? (
              <>
                현재 파일 <strong>{filePageLabel}</strong>가 원고 기준{' '}
                <strong className="manuscript-page-label">
                  {manuscriptPageLabel}
                </strong>
                로 보정되었습니다.
              </>
            ) : (
              <>
                현재 파일은 <strong>{filePageLabel}</strong>입니다 화면에서 원고의
                실제 페이지 (예: <strong>{exampleInput}</strong>)를 입력한 뒤
                확인을 누르세요.
              </>
            )}
          </p>
          <button
            type="button"
            className="printed-page-setup__save"
            onClick={submitCalibration}
          >
            확인
          </button>
        </div>
        <div className="printed-page-setup__row">
          <label className="sr-only" htmlFor={inputId}>
            PDF 표시 쪽수
          </label>
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            className="printed-page-setup__input"
            placeholder={exampleInput}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitCalibration();
              }
            }}
          />
          <label className="printed-page-setup__inline-opt">
            <input
              type="checkbox"
              checked={firstPageSingle}
              onChange={(e) => onFirstPageSingleChange(e.target.checked)}
            />
            <span>1P로 시작</span>
          </label>
          {showTwoPage ? (
            <div className="printed-page-setup__two-page">
              {viewLocked ? (
                <CriteriaHoverTip tip="이미 한 장에 두 쪽">
                  {twoPageCheckbox}
                </CriteriaHoverTip>
              ) : (
                twoPageCheckbox
              )}
              {viewLocked ? (
                <p className="printed-page-setup__two-page-lock">
                  이미 한 장에 두 쪽
                </p>
              ) : null}
              <details className="printed-page-setup__two-page-menu">
                <summary
                  className="printed-page-setup__two-page-summary"
                  aria-label={`원고 형태, 지금 ${formLabel}`}
                >
                  <span className="printed-page-setup__two-page-form">
                    {formLabel}
                  </span>
                  <DetailsChevron />
                </summary>
                <div
                  className="printed-page-setup__two-page-panel"
                  role="menu"
                >
                  {[
                    [TWO_PAGE_LAYOUT_AUTO, '자동'],
                    [TWO_PAGE_LAYOUT_SINGLE, '단면 원고'],
                    [TWO_PAGE_LAYOUT_SPREAD, '양면 원고'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={twoPageLayoutOverride === value}
                      className={
                        twoPageLayoutOverride === value
                          ? 'printed-page-setup__two-page-item printed-page-setup__two-page-item--on'
                          : 'printed-page-setup__two-page-item'
                      }
                      onClick={(e) => {
                        onTwoPageLayoutOverrideChange?.(value);
                        const details = e.currentTarget.closest('details');
                        if (details) details.open = false;
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </details>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
