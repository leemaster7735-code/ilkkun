import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const DRAG_THRESHOLD_PX = 8;

function clampViewportPosition(
  left: number,
  bottom: number,
  w: number,
  h: number,
  margin = 6,
): { left: number; bottom: number } {
  if (typeof window === 'undefined') return { left: margin, bottom: margin };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    left: Math.min(Math.max(margin, left), Math.max(margin, vw - w - margin)),
    bottom: Math.min(Math.max(margin, bottom), Math.max(margin, vh - h - margin)),
  };
}

function loadPosition(storageKey: string, w: number, h: number, fallbackLeft: number, fallbackBottom: number) {
  const fb = clampViewportPosition(fallbackLeft, fallbackBottom, w, h);
  try {
    const rawL = localStorage.getItem(`${storageKey}_left`);
    const rawB = localStorage.getItem(`${storageKey}_bottom`);
    const l = parseInt(rawL || '', 10);
    const b = parseInt(rawB || '', 10);
    if (Number.isFinite(l) && Number.isFinite(b)) return clampViewportPosition(l, b, w, h);
  } catch {
    /* ignore */
  }
  return fb;
}

export type DraggableFixedButtonProps = {
  /** localStorage 접두 없이 고유해야 함 */
  storageKey: string;
  fabWidth: number;
  fabHeight: number;
  /** 첫 방문 시 기본 위치(뷰포트 기준 px) */
  defaultLeft: number;
  defaultBottom: number;
  zIndex?: number;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  onClick: () => void;
  /** 탭 제스처 직후(드래그 전) — 모바일 WebView 오디오 잠금 해제 등 */
  onGestureStart?: () => void;
  /** true — 등록 모달 등 위에 가릴 때 DOM 유지·페이드만(뜀 방지) */
  concealed?: boolean;
  children: React.ReactNode;
};

/**
 * 화면 좌표 `left`/`bottom` 고정 버튼. 드래그로 이동·localStorage 에 위치 저장.
 * 짧게 누르면 onClick, 잡고 움직이면 이동만 (클릭 무시).
 */
const DraggableFixedButton: React.FC<DraggableFixedButtonProps> = ({
  storageKey,
  fabWidth,
  fabHeight,
  defaultLeft,
  defaultBottom,
  zIndex = 40,
  className,
  style,
  disabled,
  title,
  ariaLabel,
  onClick,
  onGestureStart,
  concealed = false,
  children,
}) => {
  const posRef = useRef(loadPosition(storageKey, fabWidth, fabHeight, defaultLeft, defaultBottom));
  const [pos, setPos] = useState(() => ({ ...posRef.current }));
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origLeft: number;
    origBottom: number;
    dragged: boolean;
  } | null>(null);

  const setPosClamped = useCallback(
    (next: { left: number; bottom: number }) => {
      const c = clampViewportPosition(next.left, next.bottom, fabWidth, fabHeight);
      posRef.current = c;
      setPos(c);
    },
    [fabHeight, fabWidth],
  );

  useEffect(() => {
    const onResize = () => setPosClamped({ ...posRef.current });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setPosClamped]);

  const persist = useCallback(() => {
    try {
      const { left, bottom } = posRef.current;
      localStorage.setItem(`${storageKey}_left`, String(Math.round(left)));
      localStorage.setItem(`${storageKey}_bottom`, String(Math.round(bottom)));
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    onGestureStart?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: posRef.current.left,
      origBottom: posRef.current.bottom,
      dragged: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) d.dragged = true;
    if (!d.dragged) return;
    setPosClamped({
      left: d.origLeft + dx,
      bottom: d.origBottom - dy,
    });
  };

  const endPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    dragRef.current = null;
    if (cancelled) return;
    if (d.dragged) {
      persist();
      return;
    }
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (dist <= DRAG_THRESHOLD_PX && !disabled) onClick();
  };

  const portalEl =
    typeof document !== 'undefined' ? document.getElementById('ilkkun-portal-root') ?? document.body : null;
  if (!portalEl) return null;

  return createPortal(
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={ariaLabel ?? title}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endPointer(e, false)}
      onPointerCancel={(e) => endPointer(e, true)}
      className={className}
      style={{
        position: 'fixed',
        left: pos.left,
        bottom: pos.bottom,
        width: fabWidth,
        height: fabHeight,
        zIndex: concealed ? Math.min(zIndex, 90) : zIndex,
        touchAction: 'none',
        opacity: concealed ? 0 : 1,
        visibility: concealed ? 'hidden' : 'visible',
        pointerEvents: concealed ? 'none' : undefined,
        transition: 'opacity 160ms ease-out, visibility 160ms ease-out',
        ...style,
      }}
    >
      {children}
    </button>,
    portalEl,
  );
};

export default DraggableFixedButton;
