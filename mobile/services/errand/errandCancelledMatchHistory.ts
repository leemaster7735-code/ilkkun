import { errandMatchHistoryMergeKey } from './errandMatchHelpers';

const STORAGE_KEY = 'ilkkun_cancelled_errand_mh_keys_v1';
const MAX_KEYS = 256;

const memory = new Set<string>();
let hydrated = false;

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      for (const k of arr) {
        if (typeof k === 'string' && k) memory.add(k);
      }
    }
  } catch {
    /* ignore */
  }
}

function persist() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...memory].slice(-MAX_KEYS)));
  } catch {
    /* ignore */
  }
}

export function markErrandMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = errandMatchHistoryMergeKey(row);
  if (!key) return;
  hydrate();
  if (memory.has(key)) return;
  memory.add(key);
  persist();
}

export function isErrandMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  const key = errandMatchHistoryMergeKey(row);
  if (!key) return false;
  hydrate();
  return memory.has(key);
}

/** 취소 직후 동일 원글·동일 신청자 재신청 시 — 진행 탭 필터 차단 해제 */
export function unmarkErrandMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = errandMatchHistoryMergeKey(row);
  if (!key) return;
  unmarkErrandMatchHistoryCancelledKey(key);
}

/** merge key(`originId|u:…`) 직접 해제 — MH clone 생성 직전 */
export function unmarkErrandMatchHistoryCancelledKey(key: string): void {
  const k = String(key || '').trim();
  if (!k) return;
  hydrate();
  if (!memory.has(k)) return;
  memory.delete(k);
  persist();
}

export function filterOutCancelledErrandMatchHistory<T extends Record<string, unknown>>(
  rows: T[],
): T[] {
  hydrate();
  return rows.filter((r) => !isErrandMatchHistoryCancelled(r));
}
