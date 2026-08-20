/**
 * 부동산 매칭내역 헬퍼 — recruitMatchHelpers 미사용.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export const STORE_TRANSFER_MATCH_TAB_PAGE_TITLE = '부동산';

const STORE_LABELS = new Set(['부동산', '매장 양도양수']);

export function isStoreTransferMatchHistoryRow(row: Record<string, unknown>): boolean {
  if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  const src = String((row as { matchSourcePage?: string }).matchSourcePage || '').trim();
  const cat = String((row as { category?: string }).category || '').trim();
  return STORE_LABELS.has(src) || STORE_LABELS.has(cat);
}

export function resolveOriginListingForStoreTransfer(
  itemsOrMap: ReadonlyArray<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  originId: string,
  mhRow?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  const oid = String(originId || '').trim();
  if (!oid) return null;
  if (itemsOrMap instanceof Map) {
    const hit = itemsOrMap.get(oid);
    if (hit && !(hit as { isMatchHistory?: boolean }).isMatchHistory) return hit;
  } else {
    const hit = itemsOrMap.find(
      (i) => String(getItemId(i) || '') === oid && !(i as { isMatchHistory?: boolean }).isMatchHistory,
    );
    if (hit) return hit as Record<string, unknown>;
  }
  if (mhRow) {
    const snapId = String((mhRow as { matchOriginId?: string }).matchOriginId || '').trim();
    if (snapId === oid) {
      return {
        id: oid,
        category: STORE_TRANSFER_MATCH_TAB_PAGE_TITLE,
        name: (mhRow as { matchOriginAuthorName?: string }).matchOriginAuthorName,
        storeName: (mhRow as { storeName?: string }).storeName,
        businessName: (mhRow as { businessName?: string }).businessName,
        address: (mhRow as { address?: string }).address,
        image: (mhRow as { image?: string }).image,
      };
    }
  }
  return null;
}

export function isStoreTransferMatchHistoryApplicant(
  mhRow: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const reqUid = String((mhRow as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim();
  const reqName = String((mhRow as { matchRequesterName?: string }).matchRequesterName || '').trim();
  return (!!uid && !!reqUid && uid === reqUid) || (!!reqName && !!uname && reqName === uname);
}

export function isStoreTransferMatchHistoryOriginOwner(
  mhRow: Record<string, unknown>,
  itemsOrMap: ReadonlyArray<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const snapUid = String((mhRow as { matchOriginAuthorUserId?: string }).matchOriginAuthorUserId || '').trim();
  const snapName = String((mhRow as { matchOriginAuthorName?: string }).matchOriginAuthorName || '').trim();
  if (uid && snapUid && uid === snapUid) return true;
  const oid = String((mhRow as { matchOriginId?: string }).matchOriginId || '').trim();
  const origin = resolveOriginListingForStoreTransfer(itemsOrMap, oid, mhRow);
  if (!oid && !origin) return uname !== '' && snapName !== '' && uname === snapName;
  if (!origin) return false;
  const authorUid = String(
    (origin as { authorUserId?: string }).authorUserId || (origin as { userId?: string }).userId || '',
  ).trim();
  const authorName = String((origin as { name?: string }).name || '').trim();
  return (!!uid && !!authorUid && uid === authorUid) || (!!uname && !!authorName && uname === authorName);
}

function storeTransferMatchHistoryMergeKey(row: Record<string, unknown>): string {
  const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
  const req = String((row as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim();
  if (!oid || !req) return '';
  return `${oid}::${req}`;
}

function storeTransferMhStatusScore(row: Record<string, unknown>): number {
  const st = String((row as { status?: string }).status || '').trim();
  if (st === '최종완료' || st === '매칭완료') return 5;
  if (st === '진행완료') return 4;
  if (st === '타완료') return 3;
  if (st === '매칭확정') return 3;
  if (st === '매칭중' || st === '일정협의중') return 2;
  return 1;
}

export function dedupeStoreTransferMatchHistoryRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  const indexByKey = new Map<string, number>();
  const out: T[] = [];
  for (const row of rows) {
    const key = storeTransferMatchHistoryMergeKey(row);
    if (!key) {
      out.push(row);
      continue;
    }
    const idx = indexByKey.get(key);
    if (idx === undefined) {
      indexByKey.set(key, out.length);
      out.push(row);
      continue;
    }
    const prev = out[idx];
    const prevTs = Number((prev as { matchedAt?: number }).matchedAt || 0);
    const rowTs = Number((row as { matchedAt?: number }).matchedAt || 0);
    const prevScore = storeTransferMhStatusScore(prev);
    const rowScore = storeTransferMhStatusScore(row);
    if (rowScore > prevScore || (rowScore === prevScore && rowTs >= prevTs)) out[idx] = row;
  }
  return out;
}

export function mergeStoreTransferMhDisplaySnapshotsFromPrev<T extends Record<string, unknown>>(
  prev: ReadonlyArray<T>,
  rows: T[],
): T[] {
  const prevByKey = new Map<string, T>();
  for (const p of prev) {
    const k = storeTransferMatchHistoryMergeKey(p);
    if (k && isStoreTransferMatchHistoryRow(p)) prevByKey.set(k, p);
  }
  return rows.map((row) => {
    const k = storeTransferMatchHistoryMergeKey(row);
    const snap = k ? prevByKey.get(k) : undefined;
    if (!snap) return row;
    return {
      ...row,
      matchRequesterName:
        (row as { matchRequesterName?: string }).matchRequesterName ||
        (snap as { matchRequesterName?: string }).matchRequesterName,
      matchOriginAuthorName:
        (row as { matchOriginAuthorName?: string }).matchOriginAuthorName ||
        (snap as { matchOriginAuthorName?: string }).matchOriginAuthorName,
    } as T;
  });
}

export function resolveOriginListingForStoreTransferMatch(
  matchRow: Record<string, unknown>,
  items: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown> | null {
  const oid = String((matchRow as { matchOriginId?: string }).matchOriginId || '').trim();
  return resolveOriginListingForStoreTransfer(items, oid, matchRow);
}
