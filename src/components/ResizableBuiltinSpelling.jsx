import { useCallback, useEffect, useRef, useState } from 'react';
import { isSpacingCategoryEnabled } from '../lib/featureFlags.js';
import { openHangulOrthographyWindow } from '../lib/openHangulOrthographyWindow.js';
import { SPELLING_CRITERIA_HEADING_DESCRIPTIONS } from '../lib/spellingCriteriaHeadingTips.js';
import BuiltinSpellingPanel from './BuiltinSpellingPanel.jsx';
import CautionChecklist from './CautionChecklist.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import LoanwordCheckPanel from './LoanwordCheckPanel.jsx';
import SpacingFolderChecklist from './SpacingFolderChecklist.jsx';

const STORAGE_KEY = 'builtin-spelling-panel-height-v2';
// 기본 진입 시 맞춤법 기준 항목이 충분히 보이도록 하단 패널 비중을 높인다.
const DEFAULT_BOTTOM_RATIO = 0.62;
const HANDLE_HEIGHT = 10;
const FALLBACK_HEIGHT = 460;
const MIN_HEIGHT = 200;
const MAX_HEIGHT = 720;

function readStoredHeight() {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(n) && n >= MIN_HEIGHT && n <= MAX_HEIGHT) return n;
  } catch {
    /* ignore */
  }
  return null;
}

function computeDefaultHeight(layoutEl) {
  const total = layoutEl.getBoundingClientRect().height;
  if (total < MIN_HEIGHT + 100) return FALLBACK_HEIGHT;
  const next = Math.round((total - HANDLE_HEIGHT) * DEFAULT_BOTTOM_RATIO);
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, next));
}

/**
 * @param {{
 *   builtInEnabled: Record<string, boolean>,
 *   onBuiltInToggle: (find: string) => void,
 *   onBuiltInSetAll: (enabled: boolean) => void,
 *   cautionEnabled: Record<string, boolean>,
 *   onCautionToggle: (id: string) => void,
 *   onCautionSetAll: (enabled: boolean) => void,
 *   spacingFolderEnabled?: Record<string, boolean>,
 *   onSpacingFolderToggle?: (bundleId: string) => void,
 *   onSpacingFolderSetAll?: (enabled: boolean) => void,
 *   fillPanel?: boolean,
 *   guideSpotlight?: boolean,
 *   afterCaution?: import('react').ReactNode,
 * }} props
 */
export default function ResizableBuiltinSpelling({
  builtInEnabled,
  onBuiltInToggle,
  onBuiltInSetAll,
  cautionEnabled,
  onCautionToggle,
  onCautionSetAll,
  spacingFolderEnabled,
  onSpacingFolderToggle,
  onSpacingFolderSetAll,
  fillPanel = false,
  guideSpotlight = false,
  afterCaution = null,
}) {
  const showSpacingFolder =
    isSpacingCategoryEnabled() &&
    typeof onSpacingFolderToggle === 'function' &&
    typeof onSpacingFolderSetAll === 'function';
  const [height, setHeight] = useState(
    () => readStoredHeight() ?? FALLBACK_HEIGHT,
  );
  const heightRef = useRef(height);
  const handleRef = useRef(null);
  const dragging = useRef(false);
  const startY = useRef(0);
  const startH = useRef(0);
  const activePointerId = useRef(null);
  const defaultApplied = useRef(Boolean(readStoredHeight()));

  heightRef.current = height;

  useEffect(() => {
    if (defaultApplied.current) return;

    function applyDefault() {
      const layout = document.querySelector('.spelling-tab-layout');
      if (!layout) return;
      const h = layout.getBoundingClientRect().height;
      if (h < MIN_HEIGHT + 100) return;
      defaultApplied.current = true;
      setHeight(computeDefaultHeight(layout));
    }

    applyDefault();
    const id = requestAnimationFrame(applyDefault);
    const t = window.setTimeout(applyDefault, 80);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(t);
    };
  }, []);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    const delta = startY.current - e.clientY;
    const next = Math.min(
      MAX_HEIGHT,
      Math.max(MIN_HEIGHT, startH.current + delta),
    );
    setHeight(next);
  }, []);

  const endDrag = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    const handle = handleRef.current;
    if (handle && activePointerId.current != null) {
      try {
        if (handle.hasPointerCapture(activePointerId.current)) {
          handle.releasePointerCapture(activePointerId.current);
        }
      } catch {
        /* ignore */
      }
    }
    activePointerId.current = null;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    defaultApplied.current = true;
    try {
      localStorage.setItem(STORAGE_KEY, String(heightRef.current));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, [onPointerMove, endDrag]);

  function startDrag(e) {
    e.preventDefault();
    dragging.current = true;
    startY.current = e.clientY;
    startH.current = height;
    activePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  }

  return (
    <>
      {!fillPanel && (
        <div
          ref={handleRef}
          className="builtin-spelling-resize-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-valuenow={height}
          aria-valuemin={MIN_HEIGHT}
          aria-valuemax={MAX_HEIGHT}
          aria-label="아래 패널 높이 조절 — 위로 끌면 맞춤법·외래어·편집자 검토 영역이 넓어집니다"
          onPointerDown={startDrag}
        >
          <CriteriaHoverTip tip="높이 조절 (드래그)">
            <span className="builtin-spelling-resize-grip" aria-hidden>
              ⋮⋮
            </span>
          </CriteriaHoverTip>
        </div>
      )}
      <section
        className={`panel-section panel-section--builtin-spelling${
          fillPanel ? ' panel-section--builtin-spelling--fill' : ''
        }${guideSpotlight ? ' work-guide-spotlight' : ''}`}
        style={fillPanel ? undefined : { height }}
      >
        <div className="builtin-spelling-resize-body custom-scrollbar">
          <div className="builtin-spelling-rules-scroll">
            <BuiltinSpellingPanel
              builtInEnabled={builtInEnabled}
              onBuiltInToggle={onBuiltInToggle}
              onBuiltInSetAll={(enabled, rules) => {
                onBuiltInSetAll(enabled, rules);
                // ① 전체 선택은 그 안의 띄어쓰기 하위 폴더까지 함께 켜고 끈다.
                if (showSpacingFolder) onSpacingFolderSetAll(enabled);
              }}
              guideSpotlight={guideSpotlight}
              headingNumber={1}
              description={SPELLING_CRITERIA_HEADING_DESCRIPTIONS.spelling}
              sourceHref="?window=orthography"
              sourceLabel="「한글 맞춤법」"
              sourceTip="「한글 맞춤법」(문화체육관광부 고시 제2017-12호)"
              sourceOnClick={() => openHangulOrthographyWindow()}
              extraBundleItems={
                showSpacingFolder ? (
                  <SpacingFolderChecklist
                    spacingFolderEnabled={spacingFolderEnabled}
                    onSpacingFolderToggle={onSpacingFolderToggle}
                  />
                ) : null
              }
            />
          </div>
          <div className="builtin-spelling-loanword-scroll">
            <LoanwordCheckPanel
              builtInEnabled={builtInEnabled}
              onBuiltInToggle={onBuiltInToggle}
              onBuiltInSetAll={onBuiltInSetAll}
              headingNumber={2}
            />
          </div>
          <div className="builtin-spelling-caution-scroll">
            <CautionChecklist
              cautionEnabled={cautionEnabled}
              onCautionToggle={onCautionToggle}
              onCautionSetAll={onCautionSetAll}
              guideSpotlight={guideSpotlight}
              headingNumber={3}
            />
          </div>
          {afterCaution ? (
            <div className="builtin-spelling-auxiliary-scroll">
              {afterCaution}
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
