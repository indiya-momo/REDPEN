import { GripVertical } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useLayoutEffect, useRef } from 'react';
import { MANUSCRIPT_TOOLBOX_MODES } from '../lib/manuscriptWorkbench/modes.js';
import { LayoutMarkGlyph } from '../lib/layoutMark/layoutMarkGlyphs.jsx';
import { isTipEditSideClickSuppressed } from '../lib/manuscriptWorkbench/tipEditGuard.js';

export const RAIL_STORAGE_KEY = 'indiya.manuscriptToolbox.rail';
const DOCK_SNAP_PX = 72;

/** @returns {{ docked: boolean, x: number, y: number }} */
export function readRailPlacement() {
  try {
    const raw = sessionStorage.getItem(RAIL_STORAGE_KEY);
    if (!raw) return { docked: true, x: 24, y: 120 };
    const parsed = JSON.parse(raw);
    return {
      docked: parsed?.docked !== false,
      x: Number.isFinite(parsed?.x) ? parsed.x : 24,
      y: Number.isFinite(parsed?.y) ? parsed.y : 120,
    };
  } catch {
    return { docked: true, x: 24, y: 120 };
  }
}

/** @param {{ docked: boolean, x: number, y: number }} next */
export function writeRailPlacement(next) {
  try {
    sessionStorage.setItem(RAIL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function clampRailPos(x, y, width, height) {
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.min(maxX, Math.max(8, x)),
    y: Math.min(maxY, Math.max(8, y)),
  };
}

/** @param {{ iconId: string }} props */
export function ModeIcon({ iconId }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: '0 0 18 18',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  if (iconId === 'search') {
    return (
      <svg {...common}>
        <circle cx="7.5" cy="7.5" r="4.25" />
        <path d="M11 11.25 14.5 14.75" />
      </svg>
    );
  }
  if (iconId === 'add') {
    return (
      <svg {...common}>
        <path d="M9 3.5v11M3.5 9h11" />
      </svg>
    );
  }
  if (iconId === 'paraSplit') {
    return <LayoutMarkGlyph kind="paraSplit" />;
  }
  if (iconId === 'paraGap') {
    return <LayoutMarkGlyph kind="paraGap" />;
  }
  if (iconId === 'indent') {
    return <LayoutMarkGlyph kind="indent" strokeWidth={2.25} />;
  }
  return null;
}

function ModeButton({ item, mode, onModeChange }) {
  const on = mode === item.id;
  const className = on
    ? 'pdf-work-pane__aux-btn manuscript-toolbox__mode manuscript-toolbox__mode--icon manuscript-toolbox__mode--on'
    : 'pdf-work-pane__aux-btn manuscript-toolbox__mode manuscript-toolbox__mode--icon';
  return (
    <button
      type="button"
      className={className}
      aria-pressed={on}
      aria-label={item.label}
      title={item.label}
      onClick={() => {
        if (isTipEditSideClickSuppressed()) return;
        onModeChange(on ? null : item.id);
      }}
    >
      <ModeIcon iconId={item.iconId} />
      <span className="manuscript-toolbox__mode-label">{item.label}</span>
    </button>
  );
}

export default function ManuscriptToolboxRail({
  mode,
  onModeChange,
  placement,
  setPlacement,
  slotRef,
  railRef,
}) {
  const dragRef = useRef(null);

  useLayoutEffect(() => {
    const slotEl = slotRef.current;
    const railEl = railRef.current;
    if (!placement.docked) {
      if (railEl) {
        railEl.style.zoom = '';
        railEl.style.transform = '';
        railEl.style.transformOrigin = '';
      }
      if (slotEl) {
        slotEl.style.width = '';
        slotEl.style.height = '';
      }
      return undefined;
    }
    const host =
      slotEl?.closest('.pdf-work-pane__chrome-start') ?? slotEl;
    if (!host || !railEl || !slotEl) return undefined;

    const fit = () => {
      railEl.style.zoom = '';
      railEl.style.transform = '';
      slotEl.style.width = '';
      slotEl.style.height = '';
      const avail = host.clientWidth;
      const need = railEl.scrollWidth;
      const needH = railEl.offsetHeight;
      if (avail <= 0 || need <= 0) return;
      if (avail >= need) return;
      const scale = avail / need;
      railEl.style.transformOrigin = 'left center';
      railEl.style.transform = `scale(${scale})`;
      slotEl.style.width = `${Math.floor(need * scale)}px`;
      slotEl.style.height = `${needH}px`;
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    return () => ro.disconnect();
  }, [placement.docked, slotRef, railRef]);

  const applyPlacement = (next) => {
    setPlacement(next);
    writeRailPlacement(next);
  };

  const dock = () => {
    applyPlacement({ ...placement, docked: true });
  };

  const onHandlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    let origX = placement.x;
    let origY = placement.y;
    if (placement.docked && railRef.current) {
      const box = railRef.current.getBoundingClientRect();
      origX = box.left;
      origY = box.top;
      applyPlacement({ docked: false, x: origX, y: origY });
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
    };

    const move = (ev) => {
      const drag = dragRef.current;
      if (!drag || ev.pointerId !== drag.pointerId) return;
      const railEl = railRef.current;
      const w = railEl?.offsetWidth ?? 48;
      const h = railEl?.offsetHeight ?? 200;
      const next = clampRailPos(
        drag.origX + (ev.clientX - drag.startX),
        drag.origY + (ev.clientY - drag.startY),
        w,
        h,
      );
      applyPlacement({ docked: false, x: next.x, y: next.y });
    };

    const up = (ev) => {
      const drag = dragRef.current;
      if (!drag || ev.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const headerEl = slotRef.current?.closest('.pdf-work-pane__header');
      const dockBox =
        headerEl?.getBoundingClientRect() ??
        slotRef.current?.getBoundingClientRect();
      const railBox = railRef.current?.getBoundingClientRect();
      if (dockBox && railBox) {
        const cx = railBox.left + railBox.width / 2;
        const cy = railBox.top + railBox.height / 2;
        const near =
          cx >= dockBox.left - DOCK_SNAP_PX &&
          cx <= dockBox.right + DOCK_SNAP_PX &&
          cy >= dockBox.top - DOCK_SNAP_PX &&
          cy <= dockBox.bottom + DOCK_SNAP_PX;
        if (near) {
          applyPlacement({ docked: true, x: drag.origX, y: drag.origY });
        }
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const railClass = placement.docked
    ? 'manuscript-toolbox__rail'
    : 'manuscript-toolbox__rail manuscript-toolbox__rail--floating';
  const railStyle = placement.docked
    ? undefined
    : { left: placement.x + 'px', top: placement.y + 'px' };

  const rail = (
    <div
      ref={railRef}
      className={railClass}
      style={railStyle}
      role="toolbar"
      aria-label="원고 작업대 도구"
    >
      <button
        type="button"
        className="manuscript-toolbox__handle"
        aria-label="도구 상자 옮기기. 머리줄로 끌거나 더블클릭하면 붙습니다."
        title="끌어서 떼기 · 머리줄로 끌어 붙이기"
        onPointerDown={onHandlePointerDown}
        onDoubleClick={(e) => {
          e.preventDefault();
          dock();
        }}
      >
        <GripVertical size={14} strokeWidth={2.25} aria-hidden />
      </button>
      {MANUSCRIPT_TOOLBOX_MODES.map((item, index) => (
        <span key={item.id} className="manuscript-toolbox__mode-wrap">
          {index === 1 ? (
            <span className="manuscript-toolbox__sep" aria-hidden />
          ) : null}
          <ModeButton
            item={item}
            mode={mode}
            onModeChange={onModeChange}
          />
        </span>
      ))}
    </div>
  );

  const slotClass = placement.docked
    ? 'manuscript-toolbox__slot'
    : 'manuscript-toolbox__slot manuscript-toolbox__slot--empty';

  return (
    <>
      <div
        ref={slotRef}
        className={slotClass}
        aria-hidden={placement.docked ? undefined : true}
      >
        {placement.docked ? rail : null}
      </div>
      {!placement.docked && typeof document !== 'undefined'
        ? createPortal(rail, document.body)
        : null}
    </>
  );
}
