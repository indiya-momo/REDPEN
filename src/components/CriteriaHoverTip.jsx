import {
  cloneElement,
  isValidElement,
  useCallback,
  useId,
  useRef,
} from 'react';

const VIEWPORT_MARGIN = 8;
const TIP_GAP = 8;

/**
 * 커서(또는 포커스 앵커) 우측 상단에 말풍선을 둔다.
 * @param {HTMLElement} rootEl
 * @param {HTMLElement} bubbleEl
 * @param {{ x: number, y: number } | null} pointer
 */
function placeBubble(rootEl, bubbleEl, pointer) {
  bubbleEl.style.position = 'fixed';
  bubbleEl.style.right = 'auto';
  bubbleEl.style.bottom = 'auto';
  bubbleEl.style.transform = 'none';
  bubbleEl.style.maxWidth = `${window.innerWidth - VIEWPORT_MARGIN * 2}px`;
  bubbleEl.style.visibility = 'hidden';
  bubbleEl.style.opacity = '1';

  const fallback = rootEl.getBoundingClientRect();
  const originX = pointer?.x ?? fallback.right;
  const originY = pointer?.y ?? fallback.top;

  bubbleEl.style.top = `${originY}px`;
  bubbleEl.style.left = `${originX}px`;

  const bubbleRect = bubbleEl.getBoundingClientRect();
  let left = originX + TIP_GAP;
  let top = originY - bubbleRect.height - TIP_GAP;

  if (left + bubbleRect.width > window.innerWidth - VIEWPORT_MARGIN) {
    left = originX - bubbleRect.width - TIP_GAP;
  }
  if (left < VIEWPORT_MARGIN) left = VIEWPORT_MARGIN;

  if (top < VIEWPORT_MARGIN) {
    top = originY + TIP_GAP;
  }
  if (top + bubbleRect.height > window.innerHeight - VIEWPORT_MARGIN) {
    top = window.innerHeight - VIEWPORT_MARGIN - bubbleRect.height;
  }
  if (top < VIEWPORT_MARGIN) top = VIEWPORT_MARGIN;

  bubbleEl.style.top = `${top}px`;
  bubbleEl.style.left = `${left}px`;
  bubbleEl.style.visibility = '';
  bubbleEl.style.opacity = '';
}

/**
 * @param {HTMLElement} bubbleEl
 */
function resetBubble(bubbleEl) {
  bubbleEl.style.position = '';
  bubbleEl.style.top = '';
  bubbleEl.style.left = '';
  bubbleEl.style.right = '';
  bubbleEl.style.bottom = '';
  bubbleEl.style.transform = '';
  bubbleEl.style.maxWidth = '';
  bubbleEl.style.visibility = '';
  bubbleEl.style.opacity = '';
}

/**
 * 기준 패널·아이콘 버튼 공통 호버 툴팁 (브라우저 title 대신 흰 말풍선).
 * @param {{
 *   tip?: string,
 *   children: import('react').ReactNode,
 *   className?: string,
 *   variant?: 'inline' | 'wrap' | 'block' | 'heading',
 * }} props
 */
export default function CriteriaHoverTip({
  tip,
  children,
  className = '',
  variant = 'wrap',
}) {
  const tipId = useId();
  const rootRef = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const bubbleRef = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const pointerRef = useRef(/** @type {{ x: number, y: number } | null} */ (null));
  const rafRef = useRef(0);

  const reposition = useCallback(() => {
    const rootEl = rootRef.current;
    const bubbleEl = bubbleRef.current;
    if (!rootEl || !bubbleEl) return;
    placeBubble(rootEl, bubbleEl, pointerRef.current);
  }, []);

  const schedulePlace = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      reposition();
    });
  }, [reposition]);

  const rememberPointer = useCallback(
    (event) => {
      pointerRef.current = { x: event.clientX, y: event.clientY };
      schedulePlace();
    },
    [schedulePlace],
  );

  const handleShow = useCallback(
    (event) => {
      const type = event?.type;
      if (
        typeof event?.clientX === 'number' &&
        type !== 'focus' &&
        type !== 'focusin'
      ) {
        pointerRef.current = { x: event.clientX, y: event.clientY };
      }
      reposition();
    },
    [reposition],
  );

  const handleHide = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    pointerRef.current = null;
    const bubbleEl = bubbleRef.current;
    if (bubbleEl) resetBubble(bubbleEl);
  }, []);

  const handleBlur = useCallback(
    (event) => {
      const rootEl = rootRef.current;
      if (!rootEl) return;
      const next = event.relatedTarget;
      if (next instanceof Node && rootEl.contains(next)) return;
      handleHide();
    },
    [handleHide],
  );

  if (!tip) return <>{children}</>;

  const rootClass = [
    'criteria-hover-tip',
    variant === 'wrap' ? 'criteria-hover-tip--wrap' : '',
    variant === 'block' ? 'criteria-hover-tip--wrap-block' : '',
    variant === 'heading' ? 'criteria-hover-tip--heading' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  let trigger = children;
  if (isValidElement(children)) {
    const childProps = { ...children.props };
    delete childProps.title;
    const prevDescribedBy = childProps['aria-describedby'];
    trigger = cloneElement(children, {
      ...childProps,
      'aria-describedby': prevDescribedBy
        ? `${prevDescribedBy} ${tipId}`
        : tipId,
    });
  }

  return (
    <span
      ref={rootRef}
      className={rootClass}
      onMouseEnter={handleShow}
      onMouseMove={rememberPointer}
      onMouseLeave={handleHide}
      onFocusCapture={handleShow}
      onBlur={handleBlur}
    >
      {trigger}
      <span
        id={tipId}
        ref={bubbleRef}
        className="criteria-hover-tip__bubble"
        role="tooltip"
      >
        {tip}
      </span>
    </span>
  );
}
