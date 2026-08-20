/**
 * 모바일: 로컬에서 *삭제한* 구인·구직·매칭내역 행을 영구 차단(폴링 재출현 방지).
 *
 *  - 서버 DELETE 가 성공한 뒤에만 `markJobDeletedLocally` 로 가립니다(403 시 목록 유지).
 *  - 다음 폴링 응답에 같은 id 가 다시 들어와도 listing 단계에서 제거.
 *  - 다른 기기·세션에서도 동일 사용자 단말은 localStorage 로 유지.
 */

const STORAGE_KEY = 'ilkkun_deleted_job_ids_v1';
const RECEIPT_STORAGE_KEY = 'ilkkun_deleted_listing_receipts_v1';
const MAX_ENTRIES = 4_000;

const memorySet = new Set<string>();
const receiptMemorySet = new Set<string>();
let hydrated = false;
let receiptHydrated = false;

function normReceipt(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toUpperCase();
}

function safeRead(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function safeWrite(ids: string[]) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const capped = ids.slice(-MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
  } catch {
    /* quota or private mode */
  }
}

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  for (const id of safeRead()) memorySet.add(id);
}

export function markJobDeletedLocally(id: string | number | null | undefined): void {
  const s = String(id ?? '').trim();
  if (!s) return;
  hydrate();
  if (memorySet.has(s)) return;
  memorySet.add(s);
  safeWrite([...memorySet]);
}

/**
 * 영구 차단 목록에서 한 id 제거.
 *
 *  - 사용자가 같은 글에 *다시 매칭 신청* 할 때처럼 차단을 풀어야 하는 경우에 호출합니다.
 *  - 호출하지 않으면 stable id(`mh_recruit_<oid>_<uid>`) 가 영구 차단되어 새 매칭이 화면에 안 보입니다.
 */
export function unmarkJobDeletedLocally(id: string | number | null | undefined): boolean {
  const s = String(id ?? '').trim();
  if (!s) return false;
  hydrate();
  if (!memorySet.has(s)) return false;
  memorySet.delete(s);
  safeWrite([...memorySet]);
  return true;
}

export function isJobDeletedLocally(id: string | number | null | undefined): boolean {
  const s = String(id ?? '').trim();
  if (!s) return false;
  hydrate();
  return memorySet.has(s);
}

function safeReadReceipts(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECEIPT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.map((v) => normReceipt(v)).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function safeWriteReceipts(receipts: string[]) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const capped = receipts.slice(-MAX_ENTRIES);
    window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    /* ignore */
  }
}

function hydrateReceipts() {
  if (receiptHydrated) return;
  receiptHydrated = true;
  for (const rc of safeReadReceipts()) receiptMemorySet.add(rc);
}

export function markListingReceiptDeletedLocally(
  receipt: string | null | undefined,
): void {
  const rc = normReceipt(receipt);
  if (!rc) return;
  hydrateReceipts();
  if (receiptMemorySet.has(rc)) return;
  receiptMemorySet.add(rc);
  safeWriteReceipts([...receiptMemorySet]);
}

export function isListingReceiptDeletedLocally(receipt: string | null | undefined): boolean {
  const rc = normReceipt(receipt);
  if (!rc) return false;
  hydrateReceipts();
  return receiptMemorySet.has(rc);
}

export function unmarkListingReceiptDeletedLocally(
  receipt: string | null | undefined,
): boolean {
  const rc = normReceipt(receipt);
  if (!rc) return false;
  hydrateReceipts();
  if (!receiptMemorySet.has(rc)) return false;
  receiptMemorySet.delete(rc);
  safeWriteReceipts([...receiptMemorySet]);
  return true;
}

/** 서버 목록에 남아 있으면 로컬 삭제 차단 해제(삭제 API 실패 후幽霊 차단 복구) */
export function reconcileLocalDeleteBlocklistWithServerRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): void {
  if (!rows.length) return;
  hydrate();
  hydrateReceipts();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const id = String((row as { id?: unknown }).id ?? '').trim();
    if (id && memorySet.has(id)) {
      unmarkJobDeletedLocally(id);
    }
    const rc = normReceipt((row as { listingReceiptNo?: unknown }).listingReceiptNo);
    if (rc && receiptMemorySet.has(rc)) {
      unmarkListingReceiptDeletedLocally(rc);
    }
  }
}

export function rowBlockedByLocalDelete(
  row: Record<string, unknown>,
  getId: (row: Record<string, unknown>) => unknown = (r) => (r as any)?.id,
): boolean {
  hydrate();
  hydrateReceipts();
  const id = String(getId(row) ?? '').trim();
  if (id && memorySet.has(id)) return true;
  const rc = normReceipt((row as any).listingReceiptNo);
  return !!rc && receiptMemorySet.has(rc);
}

export function filterOutDeletedJobs<T extends Record<string, unknown>>(
  rows: T[],
  getId: (row: T) => unknown = (r) => (r as any)?.id,
): T[] {
  hydrate();
  hydrateReceipts();
  if (memorySet.size === 0 && receiptMemorySet.size === 0) return rows;
  return rows.filter((r) => !rowBlockedByLocalDelete(r as Record<string, unknown>, getId));
}

/** 디버그/관리자: 차단 목록 비우기 */
export function clearJobDeletedBlocklist(): void {
  hydrate();
  memorySet.clear();
  safeWrite([]);
}
