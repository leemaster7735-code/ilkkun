/**
 * 메뉴별 등록 직후 sessionStorage 백업 — 키·목록이 메뉴마다 분리.
 */
export type MenuPendingListingsApi = {
  savePendingLocalListing: (row: Record<string, unknown>) => void;
  removePendingLocalListing: (idOrReceipt: string | number | null | undefined) => void;
  prunePendingLocalListingsPresentOnServer: (
    serverRows: ReadonlyArray<Record<string, unknown>>,
  ) => void;
  loadPendingLocalListingsForMerge: () => Record<string, unknown>[];
};

export function createMenuPendingListings(menuId: string): MenuPendingListingsApi {
  const STORAGE_KEY = `ilkkun_pending_local_listings_${menuId}_v1`;
  const MAX_AGE_MS = 10 * 60 * 1000;
  const MAX_ROWS = 24;

  type PendingRow = Record<string, unknown> & { _pendingSavedAt?: number };

  function rowId(row: Record<string, unknown>): string {
    return String(row?.id ?? '').trim();
  }

  function readAll(): PendingRow[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      const now = Date.now();
      return arr.filter((r) => {
        const t = Number((r as PendingRow)?._pendingSavedAt || 0);
        return t > 0 && now - t < MAX_AGE_MS;
      }) as PendingRow[];
    } catch {
      return [];
    }
  }

  function writeAll(rows: PendingRow[]): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(0, MAX_ROWS)));
    } catch {
      /* quota */
    }
  }

  function savePendingLocalListing(row: Record<string, unknown>): void {
    const id = rowId(row);
    if (!id) return;
    const receipt = String((row as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
    const stamp = Date.now();
    const nextRow: PendingRow = { ...row, _pendingSavedAt: stamp };
    const list = readAll().filter((r) => {
      const rid = rowId(r);
      if (rid && rid === id) return false;
      const rr = String((r as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
      if (receipt && rr && rr === receipt) return false;
      return true;
    });
    list.unshift(nextRow);
    writeAll(list);
  }

  function removePendingLocalListing(idOrReceipt: string | number | null | undefined): void {
    const key = String(idOrReceipt ?? '').trim();
    if (!key) return;
    const list = readAll().filter((r) => {
      const rid = rowId(r);
      const rr = String((r as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
      return rid !== key && rr !== key;
    });
    writeAll(list);
  }

  function prunePendingLocalListingsPresentOnServer(
    serverRows: ReadonlyArray<Record<string, unknown>>,
  ): void {
    if (!serverRows.length) return;
    const ids = new Set<string>();
    const receipts = new Set<string>();
    for (const r of serverRows) {
      const id = rowId(r);
      if (id) ids.add(id);
      const rc = String((r as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
      if (rc) receipts.add(rc);
    }
    const list = readAll().filter((r) => {
      const id = rowId(r);
      if (id && ids.has(id)) return false;
      const rc = String((r as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
      if (rc && receipts.has(rc)) return false;
      return true;
    });
    writeAll(list);
  }

  function loadPendingLocalListingsForMerge(): Record<string, unknown>[] {
    return readAll();
  }

  return {
    savePendingLocalListing,
    removePendingLocalListing,
    prunePendingLocalListingsPresentOnServer,
    loadPendingLocalListingsForMerge,
  };
}
