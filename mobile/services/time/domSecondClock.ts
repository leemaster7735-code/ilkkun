/**
 * 카운트다운 숫자만 1초 갱신 — React setState 없이 textContent 만 변경.
 * 카드·모달 전체 리렌더를 막기 위한 전역 1초 시계.
 */
import { serverNow } from './serverClock';

export function formatCountdownMmSs(remainSec: number): string {
  const s = Math.max(0, Math.floor(Number(remainSec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function remainSecUntil(endMs: number, nowMs: number = serverNow()): number {
  if (!Number.isFinite(endMs) || endMs <= 0) return 0;
  return Math.max(0, Math.floor((endMs - nowMs) / 1000));
}

export type DomCountdownSlot = {
  el: HTMLElement;
  endMs: number;
  format: (remainSec: number) => string;
  onZero?: () => void;
  /** 이미 오래 만료된 행은 onZero 생략(목록 재조회 루프 방지) */
  staleGraceMs?: number;
  skipStaleExpire?: boolean;
  zeroFired?: boolean;
};

const slots = new Set<DomCountdownSlot>();
let intervalId: number | null = null;

function paint(slot: DomCountdownSlot): void {
  const sec = remainSecUntil(slot.endMs);
  const text = slot.format(sec);
  if (slot.el.textContent !== text) slot.el.textContent = text;
  if (sec > 0 || slot.zeroFired) return;
  slot.zeroFired = true;
  const grace = slot.staleGraceMs ?? 0;
  if (slot.skipStaleExpire !== false && grace > 0 && serverNow() > slot.endMs + grace) {
    return;
  }
  try {
    slot.onZero?.();
  } catch {
    /* ignore */
  }
}

function arm(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible') {
    if (intervalId != null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    return;
  }
  if (intervalId != null) return;
  intervalId = window.setInterval(() => {
    for (const slot of slots) paint(slot);
  }, 1_000);
}

function onVis(): void {
  if (typeof document === 'undefined') return;
  if (document.visibilityState === 'visible') {
    for (const slot of slots) paint(slot);
    arm();
    return;
  }
  if (intervalId != null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

export function registerDomCountdown(slot: DomCountdownSlot): () => void {
  slot.zeroFired = false;
  slots.add(slot);
  paint(slot);
  if (slots.size === 1 && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis);
    arm();
  }
  return () => {
    slots.delete(slot);
    if (slots.size === 0) {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
      if (intervalId != null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    }
  };
}
