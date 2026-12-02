import { useEffect, useId, useRef, useState } from 'react';
import PageMatchIcon from './PageMatchIcon.jsx';
import PrintedPageSetup from './PrintedPageSetup.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';

/**
 * 원고창 하단 툴바 — 아이콘+「페이지 맞추기」 → 보정 팝업
 */
export default function PrintedPageMatchControl({
  guideSpotlight = false,
  ...setupProps
}) {
  const [open, setOpen] = useState(false);
  const [dragPos, setDragPos] = useState(
    /** @type {{ left: number, top: number } | null} */ (null),
  );
  const rootRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const popoverRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const dragRef = useRef(
    /** @type {{ startX: number, startY: number, origLeft: number, origTop: number } | null} */ (
      null
    ),
  );
  const inputId = useId();

  useEffect(() => {
    if (!open) {
      setDragPos(null);
      return undefined;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e) => {
      if (dragRef.current) return;
      const el = rootRef.current;
      if (!el) return;
      if (e.target instanceof Node && !el.contains(e.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open]);

  useEffect(() => {
    if (guideSpotlight) setOpen(true);
  }, [guideSpotlight]);

  const startDrag = (event) => {
    if (event.button !== 0) return;
    if (
      event.target instanceof Element &&
      event.target.closest(
        'button, input, label, select, textarea, a, summary, [role="menuitemradio"]',
      )
    ) {
      return;
    }
    const pop = popoverRef.current;
    if (!pop) return;
    const rect = pop.getBoundingClientRect();
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    setDragPos({ left: rect.left, top: rect.top });
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* capture is optional */
    }

    const onMove = (ev) => {
      const drag = dragRef.current;
      if (!drag) return;
      const left = Math.min(
        window.innerWidth - 48,
        Math.max(8, drag.origLeft + (ev.clientX - drag.startX)),
      );
      const top = Math.min(
        window.innerHeight - 40,
        Math.max(8, drag.origTop + (ev.clientY - drag.startY)),
      );
      setDragPos({ left, top });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      ref={rootRef}
      className={[
        'printed-page-match',
        open ? 'printed-page-match--open' : '',
        guideSpotlight ? 'work-guide-spotlight' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-work-guide="page-calibration"
    >
      <CriteriaHoverTip tip="파일 쪽과 원고에 찍힌 쪽수를 맞춥니다">
        <button
          type="button"
          className={`pdf-work-pane__aux-btn printed-page-match__trigger${
            open ? ' printed-page-match__trigger--open' : ''
          }${setupProps.active ? ' printed-page-match__trigger--active' : ''}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? 'printed-page-match-popover' : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <PageMatchIcon size={22} className="printed-page-match__icon" />
          <span>페이지 맞추기</span>
        </button>
      </CriteriaHoverTip>

      {open ? (
        <div
          id="printed-page-match-popover"
          ref={popoverRef}
          className={[
            'printed-page-match__popover',
            'printed-page-match__popover--draggable',
            dragPos ? 'printed-page-match__popover--moved' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="dialog"
          aria-label="페이지 맞추기"
          onPointerDown={startDrag}
          style={
            dragPos
              ? { left: dragPos.left, top: dragPos.top }
              : undefined
          }
        >
          <PrintedPageSetup
            {...setupProps}
            inputId={inputId}
            variant="popover"
            guideSpotlight={false}
            onHeaderPointerDown={startDrag}
            onCalibratePress={() => {
              setupProps.onCalibratePress?.();
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
