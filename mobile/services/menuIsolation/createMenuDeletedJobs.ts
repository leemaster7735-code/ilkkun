/**
 * 메뉴별 삭제 차단 목록 — localStorage 키·메모리가 메뉴마다 분리.
 * 메뉴 서비스만 이 팩토리를 호출하고, 화면은 services/<menu>/* 만 import.
 */
export type MenuDeletedJobsApi = {
  markJobDeletedLocally: (id: string | number | null | undefined) => void;
  unmarkJobDeletedLocally: (id: string | number | null | undefined) => boolean;
  isJobDeletedLocally: (id: string | number | null | undefined) => boolean;
  markListingReceiptDeletedLocally: (receipt: string | null | undefined) => void;
  isListingReceiptDeletedLocally: (receipt: string | null | undefined) => boolean;
  unmarkListingReceiptDeletedLocally: (receipt: string | null | undefined) => boolean;
  reconcileLocalDeleteBlocklistWithServerRows: (
    rows: ReadonlyArray<Record<string, unknown>>,
  ) => void;
  rowBlockedByLocalDelete: (
    row: Record<string, unknown>,
    getId?: (row: Record<string, unknown>) => unknown,
  ) => boolean;
  filterOutDeletedJobs: <T extends Record<string, unknown>>(
    rows: T[],
    getId?: (row: T) => unknown,
  ) => T[];
  clearJobDeletedBlocklist: () => void;
};

export function createMenuDeletedJobs(menuId: string): MenuDeletedJobsApi {
  const STORAGE_KEY = `ilkkun_deleted_job_ids_${menuId}_v1`;
  const RECEIPT_STORAGE_KEY = `ilkkun_deleted_listing_receipts_${menuId}_v1`;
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
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-MAX_ENTRIES)));
    } catch {
      /* ignore */
    }
  }

  function hydrate() {
    if (hydrated) return;
    hydrated = true;
    for (const id of safeRead()) memorySet.add(id);
  }

  function markJobDeletedLocally(id: string | number | null | undefined): void {
    const s = String(id ?? '').trim();
    if (!s) return;
    hydrate();
    if (memorySet.has(s)) return;
    memorySet.add(s);
    safeWrite([...memorySet]);
  }

  function unmarkJobDeletedLocally(id: string | number | null | undefined): boolean {
    const s = String(id ?? '').trim();
    if (!s) return false;
    hydrate();
    if (!memorySet.has(s)) return false;
    memorySet.delete(s);
    safeWrite([...memorySet]);
    return true;
  }

  function isJobDeletedLocally(id: string | number | null | undefined): boolean {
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
      window.localStorage.setItem(
        RECEIPT_STORAGE_KEY,
        JSON.stringify(receipts.slice(-MAX_ENTRIES)),
      );
    } catch {
      /* ignore */
    }
  }

  function hydrateReceipts() {
    if (receiptHydrated) return;
    receiptHydrated = true;
    for (const rc of safeReadReceipts()) receiptMemorySet.add(rc);
  }

  function markListingReceiptDeletedLocally(receipt: string | null | undefined): void {
    const rc = normReceipt(receipt);
    if (!rc) return;
    hydrateReceipts();
    if (receiptMemorySet.has(rc)) return;
    receiptMemorySet.add(rc);
    safeWriteReceipts([...receiptMemorySet]);
  }

  function isListingReceiptDeletedLocally(receipt: string | null | undefined): boolean {
    const rc = normReceipt(receipt);
    if (!rc) return false;
    hydrateReceipts();
    return receiptMemorySet.has(rc);
  }

  function unmarkListingReceiptDeletedLocally(receipt: string | null | undefined): boolean {
    const rc = normReceipt(receipt);
    if (!rc) return false;
    hydrateReceipts();
    if (!receiptMemorySet.has(rc)) return false;
    receiptMemorySet.delete(rc);
    safeWriteReceipts([...receiptMemorySet]);
    return true;
  }

  function reconcileLocalDeleteBlocklistWithServerRows(
    rows: ReadonlyArray<Record<string, unknown>>,
  ): void {
    if (!rows.length) return;
    hydrate();
    hydrateReceipts();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const id = String((row as { id?: unknown }).id ?? '').trim();
      if (id && memorySet.has(id)) unmarkJobDeletedLocally(id);
      const rc = normReceipt((row as { listingReceiptNo?: unknown }).listingReceiptNo);
      if (rc && receiptMemorySet.has(rc)) unmarkListingReceiptDeletedLocally(rc);
    }
  }

  function rowBlockedByLocalDelete(
    row: Record<string, unknown>,
    getId: (row: Record<string, unknown>) => unknown = (r) => (r as { id?: unknown })?.id,
  ): boolean {
    hydrate();
    hydrateReceipts();
    const id = String(getId(row) ?? '').trim();
    if (id && memorySet.has(id)) return true;
    const rc = normReceipt((row as { listingReceiptNo?: unknown }).listingReceiptNo);
    return !!rc && receiptMemorySet.has(rc);
  }

  function filterOutDeletedJobs<T extends Record<string, unknown>>(
    rows: T[],
    getId: (row: T) => unknown = (r) => (r as { id?: unknown })?.id,
  ): T[] {
    hydrate();
    hydrateReceipts();
    if (memorySet.size === 0 && receiptMemorySet.size === 0) return rows;
    return rows.filter(
      (r) => !rowBlockedByLocalDelete(r as Record<string, unknown>, getId as (row: Record<string, unknown>) => unknown),
    );
  }

  function clearJobDeletedBlocklist(): void {
    hydrate();
    memorySet.clear();
    safeWrite([]);
  }

  return {
    markJobDeletedLocally,
    unmarkJobDeletedLocally,
    isJobDeletedLocally,
    markListingReceiptDeletedLocally,
    isListingReceiptDeletedLocally,
    unmarkListingReceiptDeletedLocally,
    reconcileLocalDeleteBlocklistWithServerRows,
    rowBlockedByLocalDelete,
    filterOutDeletedJobs,
    clearJobDeletedBlocklist,
  };
}
