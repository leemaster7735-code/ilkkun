/**
 * 심부름 매칭내역(MH) 전용 — recruitMatchHelpers / guinMatchHelpers 미사용.
 */
import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
} from '@ilkkun/errand-rules';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

function isRowOwner(
  row: Record<string, unknown>,
  userName: string,
  authUserId?: string,
): boolean {
  const uname = String(userName || '').trim();
  /** 빈 이름끼리 일치하면 소유자로 오인 → 웹에서 신청자 제시금액이 사라짐 */
  const byName =
    !!uname && String((row as { name?: string }).name || '').trim() === uname;
  const uid = String(authUserId || '').trim();
  /**
   * 등록자 식별은 authorUserId / authorLoginId 만 사용.
   * `userId` 는 병합·슬림 행에서 *조회자 본인* id 가 담길 수 있어(신청자가 연 상세 등)
   * 이를 포함하면 신청자를 등록자로 오판 → 웹에서 신청자 제시금액이 사라짐.
   */
  const byId =
    !!uid &&
    String(
      (row as { authorUserId?: string }).authorUserId ||
        (row as { authorLoginId?: string }).authorLoginId ||
        '',
    ).trim() === uid;
  return byName || byId;
}

export type ErrandOriginListingViewer = {
  userName?: string;
  authUserId?: string;
  memberNo?: string;
};

/** 심부름 원글 등록자 여부 — 기업은 상호명·개인은 성명과 userName 이 달라도 회원번호·authorUserId 로 판정 */
export function isErrandOriginListingOwner(
  row: Record<string, unknown>,
  viewer: ErrandOriginListingViewer,
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const myMemberNo = String(viewer.memberNo || '').trim();
  const itemMemberNo = String(
    row.memberNo ||
      row.authorMemberNo ||
      row.employerMemberNo ||
      row.enterpriseMemberNo ||
      row.personalMemberNo ||
      '',
  ).trim();
  /**
   * ⚠ `row.userId` 는 등록자 식별에 쓰지 않음. 병합·슬림 행(신청자가 연 상세 등)에서
   *    userId 에 *조회자 본인* id 가 들어오면 신청자를 등록자로 오판해
   *    웹에서 신청자 제시금액 입력이 사라진다. 등록자 SSOT 는 authorUserId / authorLoginId.
   */
  const authorUid = String(row.authorUserId || row.authorLoginId || '').trim();

  /** loginId / 회원번호가 있으면 이름만으로 소유자 판정하지 않음(웹·앱 표시명 불일치 방지) */
  if (uid && authorUid) return uid === authorUid;
  if (myMemberNo && itemMemberNo) return myMemberNo === itemMemberNo;
  if (uid || myMemberNo) return false;
  return isRowOwner(row, String(viewer.userName || ''), viewer.authUserId);
}

export function findOriginListingForErrand(
  items: ReadonlyArray<Record<string, unknown>>,
  originId: string | number,
): Record<string, unknown> | null {
  const hit = items.find(
    (i) => String(getItemId(i)) === String(originId) && !(i as { isMatchHistory?: boolean }).isMatchHistory,
  );
  return hit ? (hit as Record<string, unknown>) : null;
}

export function resolveOriginListingForErrand(
  itemsOrMap: ReadonlyArray<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  originId: string | number,
  hintRow?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  const oid = String(originId ?? '').trim();
  const isMap = itemsOrMap instanceof Map;

  if (oid) {
    if (isMap) {
      const byId = itemsOrMap.get(oid);
      if (byId) return byId;
    } else {
      const byId = findOriginListingForErrand(itemsOrMap, oid);
      if (byId) return byId;
    }
  }

  const receipt = String(
    (hintRow as { listingReceiptNo?: string; matchListingReceiptNo?: string } | null | undefined)
      ?.listingReceiptNo ||
      (hintRow as { matchListingReceiptNo?: string } | null | undefined)?.matchListingReceiptNo ||
      '',
  ).trim();
  if (!receipt) return null;

  if (isMap) return itemsOrMap.get(`receipt:${receipt}`) || null;

  const hit = itemsOrMap.find(
    (r) =>
      !(r as { isMatchHistory?: boolean }).isMatchHistory &&
      String((r as { listingReceiptNo?: string }).listingReceiptNo || '').trim() === receipt,
  );
  return hit ? (hit as Record<string, unknown>) : null;
}

export function isErrandMatchHistoryApplicant(
  mhRow: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const reqUid = String(
    (mhRow as { matchRequesterUserId?: string }).matchRequesterUserId ||
      (mhRow as { matchRequesterLoginId?: string }).matchRequesterLoginId ||
      '',
  ).trim();
  const reqName = String((mhRow as { matchRequesterName?: string }).matchRequesterName || '').trim();
  return (
    (!!uid && !!reqUid && uid === reqUid) ||
    (!!reqName && !!uname && reqName === uname)
  );
}

export function isErrandMatchHistoryOriginOwner(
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
  const origin = resolveOriginListingForErrand(itemsOrMap, oid, mhRow);
  if (!oid && !origin) {
    if (uname && snapName && uname === snapName) return true;
    return false;
  }
  if (origin) {
    const authorUid = String(
      (origin as { authorUserId?: string; userId?: string }).authorUserId ||
        (origin as { userId?: string }).userId ||
        '',
    ).trim();
    if (uid && authorUid && uid === authorUid) return true;
    if (isRowOwner(origin, viewer.userName, viewer.authUserId)) return true;
  }
  if (uname && snapName && uname === snapName) return true;
  return false;
}

/** 심부름 MH — 신청자·등록자만 노출 */
export function shouldShowErrandMatchHistoryRow(
  mhRow: Record<string, unknown>,
  itemsOrMap: ReadonlyArray<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string; userRole?: string },
): boolean {
  if (viewer.userRole === 'admin') return true;
  if (!isErrandMatchHistoryRow(mhRow) && !isLikelyErrandMatchHistoryRow(mhRow)) return true;
  if (isErrandMatchHistoryApplicant(mhRow, viewer)) return true;
  if (isErrandMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer)) return true;
  const uid = String(viewer.authUserId || '').trim();
  const authorUid = String(
    (mhRow as { authorUserId?: string; userId?: string }).authorUserId ||
      (mhRow as { userId?: string }).userId ||
      '',
  ).trim();
  if (uid && authorUid && uid === authorUid) return true;
  return false;
}

export function isErrandMatchTabRow(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  return isErrandMatchHistoryRow(row) || isLikelyErrandMatchHistoryRow(row);
}

export function errandMatchHistoryMergeKey(
  row: Record<string, unknown> | null | undefined,
): string | null {
  if (!isErrandMatchTabRow(row)) return null;
  const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
  if (!oid) return null;
  const rid = String((row as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim();
  if (rid) return `${oid}|u:${rid}`;
  const rname = String(
    (row as { matchRequesterName?: string }).matchRequesterName ||
      (row as { matchedPartner?: { name?: string } }).matchedPartner?.name ||
      '',
  ).trim();
  if (rname) return `${oid}|n:${rname}`;
  return null;
}

function errandMhStatusScore(row: Record<string, unknown>): number {
  const st = String((row as { status?: string }).status || '').trim();
  if (st === '매칭완료') return 3;
  if (st === '매칭확정' || st === '확정대기') return 2;
  if (st === '매칭중' || st === '일정협의중') return 1;
  return 0;
}

export function dedupeErrandMatchHistoryRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  const indexByKey = new Map<string, number>();
  const out: T[] = [];
  for (const row of rows) {
    const key = errandMatchHistoryMergeKey(row);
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
    const prevScore = errandMhStatusScore(prev);
    const rowScore = errandMhStatusScore(row);
    if (rowScore > prevScore || (rowScore === prevScore && rowTs >= prevTs)) {
      out[idx] = row;
    }
  }
  return out;
}

export function upsertErrandMatchHistoryInList<T extends Record<string, unknown>>(
  prev: T[],
  clone: T,
): T[] {
  const key = errandMatchHistoryMergeKey(clone);
  const withoutDup = key ? prev.filter((p) => errandMatchHistoryMergeKey(p) !== key) : prev;
  return dedupeErrandMatchHistoryRows([clone, ...withoutDup] as Record<string, unknown>[]) as T[];
}

export const ERRAND_MATCH_TAB_PAGE_TITLE = ERRAND_SUBPAGE_OR_LIST_CONTEXT;
