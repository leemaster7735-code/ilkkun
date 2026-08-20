/**
 * Native Map slot — DOM rect ↔ Android MapView layout sync.
 * ResizeObserver/scroll 콜백은 debounce + rAF 로 UI 스레드 부담을 줄인다.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  isNativeErrandMapPoCAvailable,
  nativeErrandMapCreate,
  nativeErrandMapDestroy,
  nativeErrandMapSetRoutes,
  nativeErrandMapSetUnderlayActive,
  nativeErrandMapSetVisible,
  nativeErrandMapUpdateLayout,
  type NativeErrandMapLeg,
} from '../services/map/nativeErrandMapBridge';

const LAYOUT_DEBOUNCE_MS = 80;
const NATIVE_CREATE_TIMEOUT_MS = 4_000;

export type UseNativeErrandMapSlotOptions = {
  mapId: string;
  active: boolean;
  interactive?: boolean;
  /** true — WebView underlay(투명) 활성 */
  underlay?: boolean;
  legs: ReadonlyArray<NativeErrandMapLeg> | null;
  slotRef: RefObject<HTMLElement | null>;
  onNativeFailed?: () => void;
};

export type UseNativeErrandMapSlotResult = {
  nativeActive: boolean;
  nativeFailed: boolean;
};

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    const style = window.getComputedStyle(node);
    const oy = style.overflowY;
    if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return node;
    node = node.parentElement;
  }
  return null;
}

function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, timeoutMs);
    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export function useNativeErrandMapSlot({
  mapId,
  active,
  interactive = false,
  underlay = false,
  legs,
  slotRef,
  onNativeFailed,
}: UseNativeErrandMapSlotOptions): UseNativeErrandMapSlotResult {
  const createdRef = useRef(false);
  const [nativeFailed, setNativeFailed] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const legsRef = useRef(legs);
  legsRef.current = legs;
  const onNativeFailedRef = useRef(onNativeFailed);
  onNativeFailedRef.current = onNativeFailed;

  const markFailed = useCallback(() => {
    setNativeFailed((prev) => {
      if (prev) return prev;
      createdRef.current = false;
      void nativeErrandMapDestroy(mapId);
      onNativeFailedRef.current?.();
      return true;
    });
  }, [mapId]);

  const syncLayout = useCallback(() => {
    const el = slotRef.current;
    if (!el || !createdRef.current || nativeFailed) return;
    try {
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        void nativeErrandMapSetVisible(mapId, false);
        return;
      }
      void nativeErrandMapSetVisible(mapId, true);
      void nativeErrandMapUpdateLayout({
        mapId,
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        devicePixelRatio: window.devicePixelRatio ?? 1,
      });
    } catch {
      markFailed();
    }
  }, [mapId, slotRef, markFailed, nativeFailed]);

  const scheduleLayout = useCallback(() => {
    if (debounceRef.current != null) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        syncLayout();
      });
    }, LAYOUT_DEBOUNCE_MS);
  }, [syncLayout]);

  useEffect(() => {
    if (!active || !underlay || !isNativeErrandMapPoCAvailable()) return;
    void nativeErrandMapSetUnderlayActive(true);
    return () => {
      void nativeErrandMapSetUnderlayActive(false);
    };
  }, [active, underlay]);

  useEffect(() => {
    setNativeFailed(false);
    if (!active || !isNativeErrandMapPoCAvailable()) {
      createdRef.current = false;
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const ok = await raceWithTimeout(
          nativeErrandMapCreate(mapId, interactive),
          NATIVE_CREATE_TIMEOUT_MS,
          false,
        );
        if (cancelled) return;
        if (!ok) {
          markFailed();
          return;
        }
        createdRef.current = true;
        scheduleLayout();
        const currentLegs = legsRef.current;
        if (currentLegs && currentLegs.length > 0) {
          await nativeErrandMapSetRoutes(mapId, currentLegs);
        }
      } catch {
        if (!cancelled) markFailed();
      }
    })();
    return () => {
      cancelled = true;
      createdRef.current = false;
      void nativeErrandMapDestroy(mapId);
    };
  }, [active, mapId, interactive, scheduleLayout, markFailed]);

  useEffect(() => {
    if (!active || nativeFailed || !legs?.length) return;
    void nativeErrandMapSetRoutes(mapId, legs).catch(() => markFailed());
  }, [active, mapId, legs, markFailed, nativeFailed]);

  useEffect(() => {
    if (!active || !isNativeErrandMapPoCAvailable()) return;
    const el = slotRef.current;
    if (!el) return;

    const initialTimer = window.setTimeout(() => scheduleLayout(), 0);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scheduleLayout()) : null;
    ro?.observe(el);

    const scrollParent = findScrollParent(el);
    scrollParent?.addEventListener('scroll', scheduleLayout, { passive: true });
    window.addEventListener('resize', scheduleLayout, { passive: true });
    window.addEventListener('orientationchange', scheduleLayout, { passive: true });

    return () => {
      window.clearTimeout(initialTimer);
      ro?.disconnect();
      scrollParent?.removeEventListener('scroll', scheduleLayout);
      window.removeEventListener('resize', scheduleLayout);
      window.removeEventListener('orientationchange', scheduleLayout);
      if (debounceRef.current != null) clearTimeout(debounceRef.current);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [active, slotRef, scheduleLayout]);

  return {
    nativeActive: active && isNativeErrandMapPoCAvailable() && !nativeFailed,
    nativeFailed,
  };
}
