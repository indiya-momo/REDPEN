import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { buildAppDialogHighlightPattern } from '../lib/appDialogFeatureLabels.js';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import './app-dialog.css';

const MANUSCRIPT_PANE_SELECTOR = '.panel-right';

/**
 * 검수 작업면이면 원고창(.panel-right) 중앙, 아니면 뷰포트 중앙.
 * @param {HTMLDialogElement} dialog
 */
function placeAppDialog(dialog) {
  const pane = document.querySelector(MANUSCRIPT_PANE_SELECTOR);
  if (!(pane instanceof HTMLElement)) {
    dialog.style.top = '50%';
    dialog.style.left = '50%';
    dialog.style.maxWidth = '';
    dialog.classList.remove('app-dialog--over-manuscript');
    return;
  }

  const rect = pane.getBoundingClientRect();
  if (rect.width < 80 || rect.height < 80) {
    dialog.style.top = '50%';
    dialog.style.left = '50%';
    dialog.style.maxWidth = '';
    dialog.classList.remove('app-dialog--over-manuscript');
    return;
  }

  dialog.style.top = `${rect.top + rect.height / 2}px`;
  dialog.style.left = `${rect.left + rect.width / 2}px`;
  dialog.style.maxWidth = `${Math.max(200, rect.width - 32)}px`;
  dialog.classList.add('app-dialog--over-manuscript');
}

/**
 * ≪프로젝트명≫ · 기능 항목명에 강조 CSS 적용
 * @param {string} message
 */
function renderDialogMessage(message) {
  if (!message) return message;

  const re = buildAppDialogHighlightPattern();
  const parts = [];
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = re.exec(message)) !== null) {
    if (match.index > lastIndex) {
      parts.push(message.slice(lastIndex, match.index));
    }
    if (match[1] != null) {
      parts.push(
        <span key={key} className="app-dialog__project-name">
          ≪{match[1]}≫
        </span>,
      );
    } else if (match[2] != null) {
      parts.push(
        <span key={key} className="app-dialog__criteria-label">
          {match[2]}
        </span>,
      );
    }
    key += 1;
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < message.length) {
    parts.push(message.slice(lastIndex));
  }

  if (parts.length === 0) return message;
  if (parts.length === 1 && typeof parts[0] === 'string') return parts[0];
  return parts.map((part, index) =>
    typeof part === 'string' ? (
      <Fragment key={`t-${index}`}>{part}</Fragment>
    ) : (
      part
    ),
  );
}

/**
 * @param {{
 *   open: boolean,
 *   title: string,
 *   message?: string,
 *   messageNode?: import('react').ReactNode,
 *   copyableUrl?: string,
 *   mode?: 'alert' | 'confirm' | 'choice',
 *   confirmLabel?: string,
 *   cancelLabel?: string,
 *   options?: Array<{
 *     id: string,
 *     label: string,
 *     description?: string,
 *     note?: string,
 *   }>,
 *   onConfirm: () => void,
 *   onCancel?: () => void,
 *   onChoice?: (id: string) => void,
 *   onClose?: () => void,
 *   showGuideHand?: boolean,
 *   titleAlign?: 'start' | 'center',
 * }} props
 */
export default function AppDialog({
  open,
  title,
  message = '',
  messageNode,
  copyableUrl = '',
  mode = 'alert',
  confirmLabel = '확인',
  cancelLabel = '취소',
  options = [],
  onConfirm,
  onCancel,
  onChoice,
  onClose,
  showGuideHand = false,
  titleAlign = 'center',
}) {
  const titleId = useId();
  const dialogRef = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const isConfirm = mode === 'confirm';
  const isChoice = mode === 'choice';
  const [copyState, setCopyState] = useState(
    /** @type {'idle' | 'ok' | 'error'} */ ('idle'),
  );
  const ignoreNativeCloseRef = useRef(false);
  const url = String(copyableUrl ?? '').trim();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return undefined;

    const sync = () => placeAppDialog(dialog);
    sync();

    const pane = document.querySelector(MANUSCRIPT_PANE_SELECTOR);
    const ro =
      pane instanceof HTMLElement && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(sync)
        : null;
    if (pane instanceof HTMLElement && ro) ro.observe(pane);

    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      ro?.disconnect();
      dialog.style.top = '';
      dialog.style.left = '';
      dialog.style.maxWidth = '';
      dialog.classList.remove('app-dialog--over-manuscript');
      if (dialog.open) {
        ignoreNativeCloseRef.current = true;
        dialog.close();
        ignoreNativeCloseRef.current = false;
      }
    };
  }, [open, title, message, messageNode, mode]);

  useEffect(() => {
    if (!open) setCopyState('idle');
  }, [open]);

  const handleClose = onClose ?? onConfirm;
  /** 손 안내가 있으면 확인 버튼만으로 진행 (X·Esc로 건너뛰기 금지) */
  const requireConfirmClick = showGuideHand;

  const handleCopyUrl = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('ok');
      window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('error');
      window.setTimeout(() => setCopyState('idle'), 2500);
    }
  };

  const copyLabel =
    copyState === 'ok'
      ? '복사됨'
      : copyState === 'error'
        ? '실패'
        : '링크 복사';

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (requireConfirmClick) return;
        if (isConfirm || isChoice) {
          onCancel?.();
        } else {
          handleClose();
        }
      }}
      onClose={() => {
        if (ignoreNativeCloseRef.current) return;
        if (requireConfirmClick) return;
        if (!isConfirm && !isChoice) handleClose();
      }}
    >
      <div className={`app-dialog__panel${isChoice ? ' app-dialog__panel--choice' : ''}`}>
        <header className="app-dialog__header">
          <h2 id={titleId} className="app-dialog__title">
            {title}
          </h2>
          {requireConfirmClick ? null : (
            <button
              type="button"
              className="btn-icon app-dialog__close"
              onClick={() => {
                if (isConfirm || isChoice) {
                  onCancel?.();
                } else {
                  handleClose();
                }
              }}
              aria-label="닫기"
            >
              <X size={18} />
            </button>
          )}
        </header>

        {messageNode ? (
          <div className="app-dialog__message app-dialog__message--rich">
            {messageNode}
          </div>
        ) : message ? (
          <p className="app-dialog__message">{renderDialogMessage(message)}</p>
        ) : null}

        {isChoice ? (
          <div className="app-dialog__choice-list" role="list">
            {options.map((opt) => (
              <div key={opt.id} className="app-dialog__choice-item" role="listitem">
                <button
                  type="button"
                  className="btn-run app-dialog__choice-btn"
                  onClick={() => onChoice?.(opt.id)}
                >
                  {opt.label}
                </button>
                {opt.description || opt.note ? (
                  <div className="app-dialog__choice-meta">
                    {opt.description ? (
                      <p className="app-dialog__choice-desc">{opt.description}</p>
                    ) : null}
                    {opt.note ? (
                      <p className="app-dialog__choice-note">{opt.note}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {url ? (
          <div className="app-dialog__link-row">
            <CriteriaHoverTip tip={url}>
              <code className="app-dialog__link-url">{url}</code>
            </CriteriaHoverTip>
            <CriteriaHoverTip tip={copyLabel}>
              <button
                type="button"
                className="app-dialog__link-copy"
                onClick={() => void handleCopyUrl()}
                aria-label={copyLabel}
              >
                <Copy size={16} strokeWidth={2} aria-hidden />
              </button>
            </CriteriaHoverTip>
          </div>
        ) : null}

        {isChoice ? null : (
          <footer
            className={`app-dialog__footer${isConfirm ? ' app-dialog__footer--confirm' : ''}`}
          >
            {isConfirm ? (
              <>
                <button
                  type="button"
                  className="app-dialog__cancel"
                  onClick={() => onCancel?.()}
                >
                  {cancelLabel}
                </button>
                <span className="app-dialog__confirm-hand-wrap">
                  <button
                    type="button"
                    className="btn-run app-dialog__confirm"
                    data-work-guide="app-dialog-confirm"
                    onClick={onConfirm}
                  >
                    {confirmLabel}
                  </button>
                  {showGuideHand ? (
                    <span
                      className="guide-click-hand guide-click-hand--label-gap app-dialog__guide-hand"
                      aria-hidden
                    >
                      <span className="guide-click-hand__emoji">👆</span>
                    </span>
                  ) : null}
                </span>
              </>
            ) : (
              <span className="app-dialog__confirm-hand-wrap">
                <button
                  type="button"
                  className="btn-run app-dialog__confirm"
                  data-work-guide="app-dialog-confirm"
                  onClick={onConfirm}
                >
                  {confirmLabel}
                </button>
                {showGuideHand ? (
                  <span
                    className="guide-click-hand guide-click-hand--label-gap app-dialog__guide-hand"
                    aria-hidden
                  >
                    <span className="guide-click-hand__emoji">👆</span>
                  </span>
                ) : null}
              </span>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}
