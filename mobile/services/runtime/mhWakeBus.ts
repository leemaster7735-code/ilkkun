/**
 * MH·목록 갱신 wake — window 리스너 단일 등록 (Provider·SSE·chat poll 중복 방지).
 */
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import { GUIN_MH_SYNC_EVENT } from '../guin/guinMhSyncEvents';
import { SEEKER_MH_SYNC_EVENT } from '../gujik/gujikMhSyncEvents';
import { DAILY_MH_SYNC_EVENT } from '../daily/dailyMhSyncEvents';
import { ALBA_MH_SYNC_EVENT } from '../alba/albaMhSyncEvents';
import { RECRUIT_MH_SYNC_EVENT } from '../matchHistory/recruitMatchSyncEvents';

const MH_WAKE_EVENTS = [
  GUIN_MH_SYNC_EVENT,
  SEEKER_MH_SYNC_EVENT,
  DAILY_MH_SYNC_EVENT,
  ALBA_MH_SYNC_EVENT,
  RECRUIT_MH_SYNC_EVENT,
] as const;

const listeners = new Set<() => void>();
let installed = false;
let coalesceTimer: number | null = null;
let unsubJobsTopic: (() => void) | null = null;

const COALESCE_MS = 120;

function flushWake(): void {
  coalesceTimer = null;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}

function onWakeSignal(): void {
  if (typeof window === 'undefined') return;
  if (coalesceTimer != null) return;
  coalesceTimer = window.setTimeout(flushWake, COALESCE_MS);
}

function ensureWakeBusInstalled(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const ev of MH_WAKE_EVENTS) {
    window.addEventListener(ev, onWakeSignal);
  }
  window.addEventListener('storage', onWakeSignal);
  unsubJobsTopic = subscribeToEvent(EVENT_TOPICS.JOBS_LIST_REFRESH, onWakeSignal);
}

function uninstallWakeBus(): void {
  if (!installed || typeof window === 'undefined') return;
  installed = false;
  for (const ev of MH_WAKE_EVENTS) {
    window.removeEventListener(ev, onWakeSignal);
  }
  window.removeEventListener('storage', onWakeSignal);
  unsubJobsTopic?.();
  unsubJobsTopic = null;
  if (coalesceTimer != null) {
    window.clearTimeout(coalesceTimer);
    coalesceTimer = null;
  }
}

/** MH sync·JOBS_LIST_REFRESH·storage — 단일 coalesce 버스 */
export function subscribeMhWakeSignal(handler: () => void): () => void {
  ensureWakeBusInstalled();
  listeners.add(handler);
  return () => {
    listeners.delete(handler);
    if (listeners.size === 0) uninstallWakeBus();
  };
}
