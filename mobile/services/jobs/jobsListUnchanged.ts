import { jobsPollSignature } from './jobsPollSignature.ts';

/** `mergePendingMatchHistoryIntoJobsList` — 서버에 이미 반영된 직후 편집 보호(ms) */
const LOCAL_EDIT_PROTECT_MS = 8_000;
/** 신규 등록 — 서버 GET 에 아직 없을 때 화면 유지 */
const LOCAL_CREATE_PROTECT_MS = 120_000;

/**
 * silent 폴링 시 로컬 pending·최근 편집 행이 없으면 무거운 merge 를 생략해도 되는지.
 */
export function jobsMergeNeedsLocalReconcile(
  prev: ReadonlyArray<Record<string, unknown>>,
  data: ReadonlyArray<Record<string, unknown>>,
): boolean {
  const now = Date.now();
  const dataIdsSet = new Set<string>();
  const serverReceiptNos = new Set<string>();
  for (const r of data) {
    const idStr = String((r as { id?: unknown }).id ?? '').trim();
    if (idStr) dataIdsSet.add(idStr);
    const rc = String((r as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
    if (rc) serverReceiptNos.add(rc);
  }
  for (const p of prev) {
    const lts = Number((p as { _localUpdatedAt?: unknown })._localUpdatedAt || 0);
    if (!lts) continue;
    const idStr = String((p as { id?: unknown }).id ?? '').trim();
    const receipt = String((p as { listingReceiptNo?: unknown }).listingReceiptNo || '').trim();
    const inServer = dataIdsSet.has(idStr);
    const receiptOnServer = !!(receipt && serverReceiptNos.has(receipt));
    const windowMs = inServer || receiptOnServer ? LOCAL_EDIT_PROTECT_MS : LOCAL_CREATE_PROTECT_MS;
    if (now - lts < windowMs) return true;
  }
  return false;
}

function rowId(r: unknown, index: number): string {  const row = r as Record<string, unknown> | null;
  if (!row || typeof row !== 'object') return `i${index}`;
  return String(row.id ?? row.matchOriginId ?? row.listingReceiptNo ?? index);
}

/**
 * silent 폴링 merge 결과가 화면에 실질적으로 같으면 `setItems`·리스트 전체 리렌더 생략.
 * 서버 시그니처(`jobsPollSignature`)와 별도로 *병합·필터 후* 배열을 비교합니다.
 */
export function jobsMergedListUnchanged(prev: unknown[], next: unknown[]): boolean {
  if (prev === next) return true;
  if (!Array.isArray(prev) || !Array.isArray(next)) return false;
  if (prev.length !== next.length) return false;
  if (jobsPollSignature(prev) !== jobsPollSignature(next)) return false;
  for (let i = 0; i < prev.length; i++) {
    if (rowId(prev[i], i) !== rowId(next[i], i)) return false;
  }
  return true;
}
