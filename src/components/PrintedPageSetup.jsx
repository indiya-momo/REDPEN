import { useEffect, useState } from 'react';
import DetailsChevron from './DetailsChevron.jsx';
import {
  appendPageLabelSuffix,
  formatSystemPageLabel,
  stripPageLabelPrefix,
} from '../lib/printedPageDisplay.js';
import {
  TWO_PAGE_LAYOUT_AUTO,
  TWO_PAGE_LAYOUT_SINGLE,
  TWO_PAGE_LAYOUT_SPREAD,
} from '../lib/twoPageView.js';

/**
 * @param {{
 *   currentSystemPage: number,
 *   active: boolean,
 *   currentPrintedLabel: string,
 *   previewPrintedLabel?: string,
 *   spreadInput: boolean,
 *   onSpreadInputChange: (v: boolean) => void,
 *   firstPageSingle: boolean,
 *   onFirstPageSingleChange: (v: boolean) => void,
 *   onCalibrateFromInput: (raw: string, isSpread: boolean) => void,
 *   onCalibratePress?: () => void,
 *   twoPageViewEnabled?: boolean,
 *   onTwoPageViewChange?: (v: boolean) => void,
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
  spreadInput,
  onSpreadInputChange,
  firstPageSingle,
  onFirstPageSingleChange,
  onCalibrateFromInput,
  onCalibratePress,
  twoPageViewEnabled = false,
  onTwoPageViewChange,
  twoPageLayoutOverride = TWO_PAGE_LAYOUT_AUTO,
  onTwoPageLayoutOverrideChange,
  guideSpotlight = false,
  variant = 'panel',
  inputId = 'printed-page-input',
}) {
  const [draft, setDraft] = useState('');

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
    onCalibrateFromInput(trimmed, spreadInput);
  };

  const filePageLabel = formatSystemPageLabel(currentSystemPage);
  const manuscriptPageLabel = active
    ? currentPrintedLabel.trim() ||
      (displayTarget !== '…' ? appendPageLabelSuffix(displayTarget) : '…')
    : '';

  const isPopover = variant === 'popover';
  const title = isPopover ? '페이지 맞추기' : '파일 - 원고 페이지 맞추기';
  const showTwoPage = typeof onTwoPageViewChange === 'function';
  const layoutLabel =
    twoPageLayoutOverride === TWO_PAGE_LAYOUT_SPREAD
      ? '붙어 온 원고'
      : twoPageLayoutOverride === TWO_PAGE_LAYOUT_SINGLE
        ? '한 쪽씩 온 원고'
        : '자동';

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
      <p className="printed-page-setup__title panel-criteria-heading">{title}</p>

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
                실제 페이지 (예: <strong>50-51</strong>)를 입력한 뒤 확인을
                누르세요.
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
            placeholder={spreadInput ? '6-7' : '6'}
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
          <label className="printed-page-setup__inline-opt">
            <input
              type="checkbox"
              checked={spreadInput}
              onChange={(e) => onSpreadInputChange(e.target.checked)}
            />
            <span>펼침면 구성(2P)</span>
          </label>
          {showTwoPage ? (
            <div className="printed-page-setup__two-page">
              <label className="printed-page-setup__inline-opt">
                <input
                  type="checkbox"
                  checked={twoPageViewEnabled}
                  onChange={(e) => onTwoPageViewChange(e.target.checked)}
                />
                <span>두 쪽 보기</span>
              </label>
              <details className="printed-page-setup__two-page-menu">
                <summary
                  className="printed-page-setup__two-page-summary"
                  aria-label={`두 쪽 보기 원고 형태, 지금 ${layoutLabel}`}
                >
                  <DetailsChevron />
                </summary>
                <div
                  className="printed-page-setup__two-page-panel"
                  role="menu"
                >
                  {[
                    [TWO_PAGE_LAYOUT_AUTO, '자동'],
                    [TWO_PAGE_LAYOUT_SPREAD, '붙어 온 원고'],
                    [TWO_PAGE_LAYOUT_SINGLE, '한 쪽씩 온 원고'],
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
