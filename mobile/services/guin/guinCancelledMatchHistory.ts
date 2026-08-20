import { guinMatchHistoryMergeKey } from './guinMhRows';

const STORAGE_KEY = 'ilkkun_cancelled_guin_mh_keys_v1';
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

/** 구인·4메뉴 매칭 ?청 취소 ???일 ??+?청??MH 가 ?링?로 ?시 붙는 ?방? */
export function markGuinMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = guinMatchHistoryMergeKey(row);
  if (!key) return;
  hydrate();
  if (memory.has(key)) return;
  memory.add(key);
  persist();
}

export function isGuinMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  const key = guinMatchHistoryMergeKey(row);
  if (!key) return false;
  hydrate();
  return memory.has(key);
}

export function filterOutCancelledGuinMatchHistory<T extends Record<string, unknown>>(
  rows: T[],
): T[] {
  hydrate();
  if (memory.size === 0) return rows;
  return rows.filter((r) => !isGuinMatchHistoryCancelled(r));
}

/** 같? ?????시 매칭 ?청?????출 */
export function unmarkGuinMatchHistoryCancelled(
  row: Record<string, unknown> | null | undefined,
): void {
  const key = guinMatchHistoryMergeKey(row);
  if (!key) return;
  hydrate();
  if (!memory.has(key)) return;
  memory.delete(key);
  persist();
}
