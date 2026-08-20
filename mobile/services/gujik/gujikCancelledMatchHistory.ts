import { gujikMatchHistoryMergeKey } from './gujikMatchHelpers';

const STORAGE_KEY = 'ilkkun_cancelled_gujik_mh_keys_v1';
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
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...memory].slice(-MAX_KEYS)),
    );
  } catch {
    /* ignore */
  }
}

/** 구직·4메뉴 매칭 신청 취소 — 동일 원글+신청자 MH 가 폴링으로 다시 붙는 것 방지 */
export function markGujikMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = gujikMatchHistoryMergeKey(row);
  if (!key) return;
  hydrate();
  if (memory.has(key)) return;
  memory.add(key);
  persist();
}

export function isGujikMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  const key = gujikMatchHistoryMergeKey(row);
  if (!key) return false;
  hydrate();
  return memory.has(key);
}

export function filterOutCancelledGujikMatchHistory<T extends Record<string, unknown>>(
  rows: T[],
): T[] {
  hydrate();
  if (memory.size === 0) return rows;
  return rows.filter((r) => !isGujikMatchHistoryCancelled(r));
}

/** 같은 원글에 다시 매칭 신청할 때 호출 */
export function unmarkGujikMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = gujikMatchHistoryMergeKey(row);
  if (!key) return;
  hydrate();
  if (!memory.has(key)) return;
  memory.delete(key);
  persist();
}
