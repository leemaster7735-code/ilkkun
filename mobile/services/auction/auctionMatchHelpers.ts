/**
 * 상품경매 매칭내역 헬퍼 — recruitMatchHelpers·matchHistory 미사용.
 */
import { isErrandCategoryRow } from '@ilkkun/errand-rules';
import { CLOSURE_PRODUCT_CATEGORY } from '../../utils/closureAuctionPage';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export const AUCTION_MATCH_TAB_PAGE_TITLE = '상품판매';

export function isAuctionMatchHistoryRow(item: unknown): boolean {
  if (isErrandCategoryRow(item as Record<string, unknown>)) return false;
  const r = item as Record<string, unknown> | null | undefined;
  const oid = String((r?.matchOriginId as string | undefined) ?? '').trim();
  if (!oid) return false;
  if (r?.isAuctionMatchHistory === true) return true;
  return String((r?.category as string | undefined) ?? '').trim() === CLOSURE_PRODUCT_CATEGORY;
}

export function isAuctionMyWinMatchRow(item: unknown, userName: string): boolean {
  if (!isAuctionMatchHistoryRow(item)) return false;
  const r = item as Record<string, unknown>;
  const norm = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
  const meK = norm(userName);
  const winK = norm(
    String((r.auctionWinnerName as string | undefined) || (r.matchRequesterName as string | undefined) || ''),
  );
  if (r.auctionOutcome !== 'sold' || r.auctionAutoDeliveryUnsold) return false;
  return meK !== '' && winK !== '' && meK === winK;
}

export function isAuctionSellerOfSoldMatchRow(item: unknown, userName: string): boolean {
  if (!isAuctionMatchHistoryRow(item)) return false;
  const r = item as Record<string, unknown>;
  if (r.auctionOutcome !== 'sold' || r.auctionAutoDeliveryUnsold) return false;
  const norm = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
  const meK = norm(userName);
  const sellK = norm(String((r.sellerStoreName as string | undefined) || (r.name as string | undefined) || ''));
  return meK !== '' && sellK !== '' && meK === sellK;
}

export function isAuctionMatchTabVisibleRow(
  item: Record<string, unknown>,
  userName: string,
): boolean {
  if (!isAuctionMatchHistoryRow(item)) return false;
  return isAuctionMyWinMatchRow(item, userName) || isAuctionSellerOfSoldMatchRow(item, userName);
}

export function resolveOriginListingForAuction(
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
  if (mhRow && String((mhRow as { matchOriginId?: string }).matchOriginId || '').trim() === oid) {
    return {
      id: oid,
      category: CLOSURE_PRODUCT_CATEGORY,
      name: (mhRow as { name?: string }).name,
      sellerStoreName: (mhRow as { sellerStoreName?: string }).sellerStoreName,
      image: (mhRow as { image?: string }).image,
    };
  }
  return null;
}

export function isAuctionMatchHistoryApplicant(
  mhRow: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const reqUid = String((mhRow as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim();
  const reqName = String((mhRow as { matchRequesterName?: string }).matchRequesterName || '').trim();
  return (!!uid && !!reqUid && uid === reqUid) || (!!reqName && !!uname && reqName === uname);
}

export function isAuctionMatchHistoryOriginOwner(
  mhRow: Record<string, unknown>,
  itemsOrMap: ReadonlyArray<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const snapUid = String((mhRow as { matchOriginAuthorUserId?: string }).matchOriginAuthorUserId || '').trim();
  if (uid && snapUid && uid === snapUid) return true;
  const oid = String((mhRow as { matchOriginId?: string }).matchOriginId || '').trim();
  const origin = resolveOriginListingForAuction(itemsOrMap, oid, mhRow);
  if (!origin) return false;
  const authorUid = String(
    (origin as { authorUserId?: string }).authorUserId || (origin as { userId?: string }).userId || '',
  ).trim();
  const authorName = String((origin as { name?: string }).name || '').trim();
  return (!!uid && !!authorUid && uid === authorUid) || (!!uname && !!authorName && uname === authorName);
}

function auctionMatchHistoryMergeKey(row: Record<string, unknown>): string {
  const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
  const req = String((row as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim();
  if (!oid || !req) return '';
  return `${oid}::${req}`;
}

function auctionMhStatusScore(row: Record<string, unknown>): number {
  const st = String((row as { status?: string }).status || '').trim();
  if (st === '매칭완료' || st === '낙찰완료') return 4;
  if (st === '매칭확정') return 3;
  return 2;
}

export function dedupeAuctionMatchHistoryRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  const indexByKey = new Map<string, number>();
  const out: T[] = [];
  for (const row of rows) {
    const key = auctionMatchHistoryMergeKey(row);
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
    const prevScore = auctionMhStatusScore(prev);
    const rowScore = auctionMhStatusScore(row);
    if (rowScore > prevScore || (rowScore === prevScore && rowTs >= prevTs)) out[idx] = row;
  }
  return out;
}

export function mergeAuctionMhDisplaySnapshotsFromPrev<T extends Record<string, unknown>>(
  prev: ReadonlyArray<T>,
  rows: T[],
): T[] {
  const prevByKey = new Map<string, T>();
  for (const p of prev) {
    const k = auctionMatchHistoryMergeKey(p);
    if (k && isAuctionMatchHistoryRow(p)) prevByKey.set(k, p);
  }
  return rows.map((row) => {
    const k = auctionMatchHistoryMergeKey(row);
    const snap = k ? prevByKey.get(k) : undefined;
    if (!snap) return row;
    return {
      ...row,
      matchRequesterName:
        (row as { matchRequesterName?: string }).matchRequesterName ||
        (snap as { matchRequesterName?: string }).matchRequesterName,
      auctionWinnerName:
        (row as { auctionWinnerName?: string }).auctionWinnerName ||
        (snap as { auctionWinnerName?: string }).auctionWinnerName,
    } as T;
  });
}

export function resolveOriginListingForAuctionMatch(
  matchRow: Record<string, unknown>,
  items: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown> | null {
  const oid = String((matchRow as { matchOriginId?: string }).matchOriginId || '').trim();
  return resolveOriginListingForAuction(items, oid, matchRow);
}
