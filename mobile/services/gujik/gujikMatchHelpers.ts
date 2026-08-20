import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { UserRole } from '../../types';
import {
  SEEKER_STATUS,
  isRecruitMatchPendingStatus,
  recruitOriginIdleStatusForJobType,
} from './gujikUiCanonical';
import { isJobDeletedLocally } from './gujikDeletedJobs';
import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import {
  isRecruitCorpMatchApplicant,
  resolveRecruitApplicantPortraitUrl,
  stripOriginListingMediaForPersonalApplicantMh,
} from './gujikApplicantPortrait';

export {
  isRecruitCorpMatchApplicant,
  resolveRecruitApplicantPortraitUrl,
  stripOriginListingMediaForPersonalApplicantMh,
} from './gujikApplicantPortrait';

/** 매칭 완료로 확정된 슬롯 수 */
export function recruitCompletedSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  return Math.max(0, Number((row as any).recruitCompletedCount ?? 0));
}

/** 모집 정원(상황판·신청 가능 여부) — posting 은 UI·저장 최소 1 */
export function recruitTotalSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  const raw = Number((row as any).recruitTotal ?? 0);
  if (isPostingListingRow(row) && (!Number.isFinite(raw) || raw < 1)) return 1;
  return Math.max(0, raw);
}

/** 모집 정원이 찼는지 — 진행 중 + 완료 합이 정원에 도달 */
export function isRecruitSlotsFull(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  const total = recruitTotalSlots(row);
  if (total <= 0) return false;
  return recruitRemainingSlots(row) <= 0;
}

/** 로컬 id·서버 id 불일치 시 접수번호로 원글 연결 */
export function resolveOriginListingForRecruit(
  items: ReadonlyArray<Record<string, unknown>>,
  originId: string | number,
  hintRow?: Record<string, unknown> | null,
): Record<string, unknown> | null;

/** 성능 최적화: Map 캐싱 버전 */
export function resolveOriginListingForRecruit(
  itemsMap: Map<string, Record<string, unknown>>,
  originId: string | number,
  hintRow?: Record<string, unknown> | null,
): Record<string, unknown> | null;

export function resolveOriginListingForRecruit(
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
      const byId = findOriginListing(itemsOrMap as Array<Record<string, unknown>>, oid);
      if (byId) return byId;
    }
  }

  const receipt = String(
    (hintRow as any)?.listingReceiptNo ||
      (hintRow as any)?.matchListingReceiptNo ||
      '',
  ).trim();
  if (!receipt) return null;

  if (isMap) {
    return itemsOrMap.get(`receipt:${receipt}`) || null;
  }

  const hit = (itemsOrMap as ReadonlyArray<Record<string, unknown>>).find(
    (r) =>
      !(r as any).isMatchHistory &&
      String((r as any).listingReceiptNo || '').trim() === receipt,
  );
  return hit ? (hit as Record<string, unknown>) : null;
}

/** 매칭 진행 중(확정대기·협의 등) 슬롯 — 취소·타임아웃 시 감소 */
export function recruitFilledSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  return Math.max(0, Number((row as any).recruitCurrent ?? 0));
}

/** 남은 모집 인원 = 정원 − 진행 중 − 완료 */
export function recruitRemainingSlots(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  const total = recruitTotalSlots(row);
  if (total <= 0) return 0;
  return Math.max(0, total - recruitFilledSlots(row) - recruitCompletedSlots(row));
}

/** 정원이 모두 매칭완료 되었는지 — 상황판(라이브 목록)에서 제거 */
export function isRecruitListingFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  const total = recruitTotalSlots(row);
  if (total <= 0) return false;
  return recruitCompletedSlots(row) >= total;
}

function isPostingListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'posting';
}

export function isActiveRecruitMatchHistoryRow(mh: Record<string, unknown>): boolean {
  const mhId = String(getItemId(mh)).trim();
  if (mhId && isJobDeletedLocally(mhId)) return false;
  const st = String((mh as any).status || '').trim();
  if (
    st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === SEEKER_STATUS.GUIN_CONFIRMED ||
    st === SEEKER_STATUS.FAILED ||
    st === SEEKER_STATUS.CANCELLED ||
    st === SEEKER_STATUS.CANCELLED_SHORT
  ) {
    return false;
  }
  if ((mh as any).matchLost === true) return false;
  return true;
}

/** 다른 신청자 매칭완료로 탈락한 구인 MH */
export function isRecruitMatchLostToOther(mh: Record<string, unknown> | null | undefined): boolean {
  if (!mh) return false;
  const st = String((mh as any).status || '').trim();
  return (mh as any).matchLost === true || st === SEEKER_STATUS.FAILED;
}

function countActiveRecruitMhForOrigin(
  row: Record<string, unknown>,
  pool: ReadonlyArray<Record<string, unknown>>,
): number {
  const oid = String(getItemId(row)).trim();
  if (!oid) return 0;
  const receipt = String((row as any).listingReceiptNo || '').trim();
  return pool.filter((mh) => {
    if ((mh as any).isMatchHistory !== true) return false;
    if (!isActiveRecruitMatchHistoryRow(mh)) return false;
    const mhOid = String((mh as any).matchOriginId || '').trim();
    if (mhOid && mhOid === oid) return true;
    if (receipt) {
      const mhRc = String((mh as any).listingReceiptNo || '').trim();
      if (mhRc && mhRc === receipt) return true;
    }
    return false;
  }).length;
}

/**
 * 원글 status·recruitCurrent 불일치 보정 — 취소 후 「매칭중」 잔류 방지.
 * 구인: active=0 → 구인중, active>0 → 매칭중
 */
export function reconcileRecruitOriginListingState<T extends Record<string, unknown>>(row: T): T {
  if (!row || (row as any).isMatchHistory === true) return row;
  const t = String((row as any).type || '').trim();
  if (t !== 'posting' && t !== 'seeker') return row;
  const idle = recruitOriginIdleStatus(row);
  const current = Math.max(0, recruitFilledSlots(row));
  let st = String((row as any).status || '').trim();
  if (st === 'open' || st === 'OPEN') {
    st = SEEKER_STATUS.ORIGIN_GUIN_IDLE;
  }
  if ((row as any).matched === false) {
    return {
      ...row,
      status: idle,
      isMatching: false,
      recruitCurrent: 0,
      matched: false,
    } as T;
  }
  const inProgressSt =
    st === SEEKER_STATUS.ORIGIN_MATCHING ||
    st === SEEKER_STATUS.LEGACY_PENDING ||
    st === SEEKER_STATUS.ORIGIN_SCHEDULE ||
    st === SEEKER_STATUS.ORIGIN_CONFIRMED ||
    isRecruitMatchPendingStatus(st);

  if (current <= 0 && inProgressSt) {
    return {
      ...row,
      status: idle,
      isMatching: false,
      recruitCurrent: 0,
    } as T;
  }
  if (
    current > 0 &&
    (st === idle ||
      st === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      st === SEEKER_STATUS.ORIGIN_SEEKER_IDLE ||
      st === '')
  ) {
    return {
      ...row,
      status: SEEKER_STATUS.ORIGIN_MATCHING,
      isMatching: true,
      recruitCurrent: current,
    } as T;
  }
  if (current <= 0 && !inProgressSt) {
    return {
      ...row,
      status: st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ? st : idle,
      isMatching: false,
      recruitCurrent: 0,
    } as T;
  }
  return {
    ...row,
    isMatching: current > 0,
    recruitCurrent: current,
  } as T;
}

/** 원글 recruitCurrent + 매칭내역(MH) 진행 건수 — 목록 「매칭중」·양방향 화살표 판定 */
export function recruitActiveApplicantCount(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
): number {
  if (!row) return 0;
  const pool = allItems ?? [];
  const hasMhInPool = pool.some((r) => (r as any).isMatchHistory === true);
  if (hasMhInPool) {
    return countActiveRecruitMhForOrigin(row, pool);
  }
  return Math.max(0, recruitFilledSlots(reconcileRecruitOriginListingState(row)));
}

/** 구인·구직 등 라이브 원글에 신청이 1건 이상 접수됐는지 */
export function recruitListingHasApplicants(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
): boolean {
  return recruitActiveApplicantCount(row, allItems) > 0;
}

export type RecruitActiveMhCountIndex = Map<string, number>;

/** `recruitActiveApplicantCount` O(n) 스캔 대신 — 목록 렌더 전 1회 구축 */
export function buildRecruitActiveMhCountIndex(
  pool: ReadonlyArray<Record<string, unknown>>,
): RecruitActiveMhCountIndex {
  const m = new Map<string, number>();
  for (const mh of pool) {
    if ((mh as any).isMatchHistory !== true) continue;
    if (!isActiveRecruitMatchHistoryRow(mh)) continue;
    const mhOid = String((mh as any).matchOriginId || '').trim();
    if (mhOid) m.set(mhOid, (m.get(mhOid) || 0) + 1);
    const mhRc = String((mh as any).listingReceiptNo || '').trim();
    if (mhRc) m.set(`receipt:${mhRc}`, (m.get(`receipt:${mhRc}`) || 0) + 1);
  }
  return m;
}

export function recruitActiveApplicantCountIndexed(
  row: Record<string, unknown> | null | undefined,
  index: RecruitActiveMhCountIndex | null | undefined,
): number {
  if (!row) return 0;
  const rowSlots = Math.max(
    0,
    recruitFilledSlots(reconcileRecruitOriginListingState(row)),
  );
  if (index && index.size > 0) {
    const oid = String(getItemId(row)).trim();
    let fromIndex = 0;
    if (oid && index.has(oid)) fromIndex = index.get(oid)!;
    else {
      const receipt = String((row as any).listingReceiptNo || '').trim();
      if (receipt && index.has(`receipt:${receipt}`)) {
        fromIndex = index.get(`receipt:${receipt}`)!;
      }
    }
    return Math.max(fromIndex, rowSlots);
  }
  return rowSlots;
}

/** 구인 목록 `모집인원 N명` 칩 — 잔여 정원이 있으면 활성(신청 0건이어도 파란색) */
export function recruitHeadcountBadgeActive(row: Record<string, unknown> | null | undefined): boolean {
  return recruitRemainingSlots(row) > 0;
}

/** 모집인원 칩 숫자 분리(완료/정원) — 구인 MetaStrip 과 동일 */
export function formatRecruitHeadcountParts(
  row: Record<string, unknown> | null | undefined,
): { completed: number; total: number } {
  if (!row) return { completed: 0, total: 0 };
  const total = recruitTotalSlots(row);
  const completed = recruitCompletedSlots(row);
  const denom = total > 0 ? total : Math.max(1, Number((row as any).recruitTotal ?? 1));
  return { completed, total: denom };
}

/** 구직(개인 등록) 글은 모집이 아니라 구직 — 인원 라벨 접두어 SSOT */
export function recruitHeadcountLabelPrefix(
  row: Record<string, unknown> | null | undefined,
): '구직인원' | '모집인원' {
  return String((row as any)?.type || '').trim() === 'seeker' ? '구직인원' : '모집인원';
}

/** 구인·4메뉴 상황판: `모집인원 N명`(매칭완료 건만 카운트). 구직 글은 `구직인원`. 그 외: `인원 completed/total명` */
export function formatRecruitHeadcountLabel(
  row: Record<string, unknown> | null | undefined,
  opts?: { postingListStyle?: boolean; situationBoard?: boolean },
): string {
  if (!row) return '—';
  const total = recruitTotalSlots(row);
  const completed = recruitCompletedSlots(row);
  if (opts?.postingListStyle || opts?.situationBoard) {
    return `${recruitHeadcountLabelPrefix(row)} ${completed}/${total}명`;
  }
  const denom = total > 0 ? total : Math.max(1, Number((row as any).recruitTotal ?? 1));
  return `인원 ${completed}/${denom}명`;
}

const SEEKER_MATCH_SOURCE_PAGES = ['구직'] as const;

export function isRecruitJobMatchHistoryRow(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  if (!(row as any).isMatchHistory) return false;
  /** 심부름 MH 는 type=posting·matchOriginId 를 물려받아 구인 MH 로 오판되면 매칭내역 필터에서 탈락 */
  if (isErrandMatchHistoryRow(row) || isLikelyErrandMatchHistoryRow(row)) return false;
  if (!String((row as any).matchOriginId || '').trim()) return false;
  const t = String((row as any).type || '').trim();
  if (t === 'posting' || t === 'seeker') return true;
  const src = String((row as any).matchSourcePage || '').trim();
  return (SEEKER_MATCH_SOURCE_PAGES as readonly string[]).includes(src);
}

/** 매칭내역 목록·분할 카드 — DB type 누락 등 느슨 판별 */
export function isRecruitMatchHistoryListRow(item: unknown): boolean {
  if (isRecruitJobMatchHistoryRow(item)) return true;
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  if (!(row as any).isMatchHistory) return false;
  if (isErrandMatchHistoryRow(row) || isLikelyErrandMatchHistoryRow(row)) return false;
  if (!String((row as any).matchOriginId || '').trim()) return false;
  const src = String((row as any).matchSourcePage || '').trim();
  if ((SEEKER_MATCH_SOURCE_PAGES as readonly string[]).includes(src)) return true;
  const cat = String((row as any).category || '').trim();
  if ((SEEKER_MATCH_SOURCE_PAGES as readonly string[]).includes(cat)) return true;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === 'seeker';
}

/** 매칭내역 「매칭취소」 — 등록 글 DELETE 가 아닌 match-cancel API 대상 */
export function isRecruitMatchCancelRow(item: unknown): boolean {
  if (isRecruitMatchHistoryListRow(item)) return true;
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  if ((row as any).isMatchHistory !== true) return false;
  if (!String((row as any).matchOriginId || '').trim()) return false;
  const t = String((row as any).type || '').trim();
  if (t === 'posting' || t === 'seeker') return true;
  const src = String(
    (row as any).matchSourcePage || (row as any).category || '',
  ).trim();
  return (SEEKER_MATCH_SOURCE_PAGES as readonly string[]).includes(src);
}

export function isRecruitMatchHistoryApplicant(
  mhRow: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const reqUid = String((mhRow as any).matchRequesterUserId || '').trim();
  const reqName = String((mhRow as any).matchRequesterName || '').trim();
  return (
    (!!uid && !!reqUid && uid === reqUid) ||
    (!!reqName && !!uname && reqName === uname)
  );
}

export function isRecruitMatchHistoryOriginOwner(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  const uname = String(viewer.userName || '').trim();
  const snapUid = String((mhRow as any).matchOriginAuthorUserId || '').trim();
  const snapName = String((mhRow as any).matchOriginAuthorName || '').trim();
  /** 로그인 id 우선 — 기업 등록 글 `name` 은 상호명이라 userName 과 불일치해도 등록자로 인정 */
  if (uid && snapUid && uid === snapUid) return true;

  const oid = String((mhRow as any).matchOriginId || '').trim();
  const origin = resolveOriginListingForRecruit(itemsOrMap, oid, mhRow);
  if (!oid && !origin) {
    if (uname && snapName && uname === snapName) return true;
    return false;
  }
  if (origin) {
    const authorUid = String((origin as any).authorUserId || (origin as any).userId || '').trim();
    if (uid && authorUid && uid === authorUid) return true;
    if (isRowOwner(origin, viewer.userName, viewer.authUserId)) return true;
  }
  if (uname && snapName && uname === snapName) return true;
  return false;
}

/** 매칭내역: 신청자는 본인 MH 1건만, 등록자는 해당 원글의 신청자별 MH 전부 */
export function shouldShowRecruitMatchHistoryRow(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string; userRole?: string },
): boolean {
  if (viewer.userRole === 'admin') return true;
  if (!isRecruitMatchHistoryListRow(mhRow)) return true;

  /**
   * 구직 등록자·신청자 독립 2행(scoped) — 서버가 mhViewerUserId 로 본인 행만 내려준다.
   * 이 행은 원글 조인/스냅샷 없이 mhViewerUserId 로만 판정(대소문자 무시).
   */
  if ((mhRow as any).mhViewerScoped === true) {
    const viewerId = String((mhRow as any).mhViewerUserId || '').trim().toLowerCase();
    const me = String(viewer.authUserId || '').trim().toLowerCase();
    if (viewerId && me && viewerId === me) return true;
  }

  // Explicit fallback for when origin listing is not in memory (Match History page)
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const rawOriginAuthorUid = (mhRow as any).matchOriginAuthorUserId || (mhRow as any).authorUserId || (mhRow as any).userId || '';
    const authorUid = String(rawOriginAuthorUid).trim();
    const rawReqUid = (mhRow as any).matchRequesterUserId || '';
    const reqUid = String(rawReqUid).trim();

    if (import.meta.env.DEV) {
      console.warn(`[매칭내역 디버그 권한체크] id: ${getItemId(mhRow)}, viewer.authUserId(Type: ${typeof viewer.authUserId}, Value: '${viewer.authUserId}') vs matchOriginAuthorUserId(Type: ${typeof rawOriginAuthorUid}, Value: '${rawOriginAuthorUid}') vs matchRequesterUserId(Type: ${typeof rawReqUid}, Value: '${rawReqUid}')`);
    }

    if (authorUid === uid) return true;
    if (reqUid === uid) return true;
  }

  if (isRecruitMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer)) return true;
  if (isRecruitMatchHistoryApplicant(mhRow, viewer)) return true;

  if (import.meta.env.DEV) {
    console.warn(`[매칭내역 디버그] 탈락: shouldShowRecruitMatchHistoryRow 통과 실패 (id: ${getItemId(mhRow)})`);
  }
  return false;
}

/** 매칭내역: 심부름 MH — 신청자 본인·등록자(원글 작성자)만 노출 */
export function shouldShowErrandMatchHistoryRow(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string; userRole?: string },
): boolean {
  if (viewer.userRole === 'admin') return true;
  if (!isErrandMatchHistoryRow(mhRow) && !isLikelyErrandMatchHistoryRow(mhRow)) return true;
  if (isRecruitMatchHistoryApplicant(mhRow, viewer)) return true;
  if (isRecruitMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer)) return true;
  const uid = String(viewer.authUserId || '').trim();
  const authorUid = String((mhRow as any).authorUserId || (mhRow as any).userId || '').trim();
  if (uid && authorUid && uid === authorUid) return true;
  return false;
}

/** 구인 원글: 신청이 있으면 목록 상태는 매칭중으로 표시 */
export function recruitLiveListStatusDisplay(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
  mhCountIndex?: RecruitActiveMhCountIndex | null,
): string {
  if (!row) return '';
  const reconciled = reconcileRecruitOriginListingState(row);
  const st = String((reconciled as any).status || '').trim();
  const t = String((reconciled as any).type || '').trim();
  const idle = t === 'posting' ? SEEKER_STATUS.ORIGIN_GUIN_IDLE : SEEKER_STATUS.ORIGIN_SEEKER_IDLE;
  const activeApplicants = mhCountIndex
    ? recruitActiveApplicantCountIndexed(reconciled, mhCountIndex)
    : recruitActiveApplicantCount(reconciled, allItems);
  const originSlots = Math.max(0, recruitFilledSlots(reconciled));
  const explicitIdle =
    originSlots <= 0 &&
    (st === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      st === SEEKER_STATUS.ORIGIN_SEEKER_IDLE ||
      st === idle);
  if (explicitIdle && activeApplicants <= 0) {
    return idle;
  }
  if (
    st === SEEKER_STATUS.CANCELLED ||
    st === SEEKER_STATUS.CANCELLED_SHORT ||
    (reconciled as any).matchLost === true
  ) {
    return idle;
  }
  /** 원글 슬롯 0 + 구인중/대기중 — MH 풀 캐시 잔여 무시(매칭취소 직후) */
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    originSlots <= 0 &&
    (st === idle ||
      st === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      st === SEEKER_STATUS.ORIGIN_SEEKER_IDLE)
  ) {
    return idle;
  }
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    activeApplicants > 0
  ) {
    return SEEKER_STATUS.ORIGIN_MATCHING;
  }
  if (
    (t === 'posting' || t === 'seeker') &&
    !(reconciled as any).isMatchHistory &&
    activeApplicants <= 0 &&
    (st === SEEKER_STATUS.ORIGIN_MATCHING ||
      st === SEEKER_STATUS.LEGACY_PENDING ||
      st === SEEKER_STATUS.ORIGIN_SCHEDULE ||
      st === SEEKER_STATUS.ORIGIN_CONFIRMED ||
      isRecruitMatchPendingStatus(st))
  ) {
    return idle;
  }
  return st || idle;
}

function recruitOriginIdleStatus(row: Record<string, unknown>): string {
  return recruitOriginIdleStatusForJobType(String((row as any).type || '').trim());
}

/** 구인 목록 카드·상세 — MH pool·원글 슬롯 기준 단일 SSOT */
export function recruitGuinCardDisplayState(
  row: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
  mhCountIndex?: RecruitActiveMhCountIndex | null,
): { status: string; isMatching: boolean } {
  if (!row) {
    return { status: SEEKER_STATUS.ORIGIN_GUIN_IDLE, isMatching: false };
  }
  const displayStatus =
    recruitLiveListStatusDisplay(row, allItems, mhCountIndex) ||
    SEEKER_STATUS.ORIGIN_GUIN_IDLE;
  const matching = displayStatus === SEEKER_STATUS.ORIGIN_MATCHING;
  return { status: displayStatus, isMatching: matching };
}

/**
 * MH 집계로 원글의 진행 중·완료 슬롯·상태를 맞춤.
 * - 진행 중 MH → recruitCurrent
 * - 매칭완료 MH → recruitCompletedCount
 * - 취소·타임아웃으로 MH 가 없으면 recruitCurrent 가 0으로 돌아가 잔여 = 정원 − 완료
 */
export function patchRecruitListingOriginsFromMatchHistory<T extends Record<string, unknown>>(
  rows: T[],
): T[] {
  const activeMhByOrigin = new Map<string, number>();
  const completedMhByOrigin = new Map<string, number>();
  for (const r of rows) {
    if (!isRecruitJobMatchHistoryRow(r)) continue;
    if (!isActiveRecruitMatchHistoryRow(r)) continue;
    const oid = String((r as any).matchOriginId || '').trim();
    if (!oid) continue;
    const st = String((r as any).status || '').trim();
    if (st === '매칭완료' || st === SEEKER_STATUS.GUIN_CONFIRMED) {
      completedMhByOrigin.set(oid, (completedMhByOrigin.get(oid) || 0) + 1);
      continue;
    }
    if (st === '매칭실패' || (r as any).matchLost === true) continue;
    if (
      !isRecruitMatchPendingStatus(st) &&
      st !== '매칭중' &&
      st !== '일정협의중' &&
      st !== '매칭확정' &&
      st !== ''
    ) {
      continue;
    }
    activeMhByOrigin.set(oid, (activeMhByOrigin.get(oid) || 0) + 1);
  }
  if (activeMhByOrigin.size === 0 && completedMhByOrigin.size === 0) return rows;
  return rows.map((r) => {
    if ((r as any).isMatchHistory) return r;
    const t = String((r as any).type || '').trim();
    if (t !== 'posting' && t !== 'seeker') return r;
    const oid = String(getItemId(r)).trim();
    const activeCount = activeMhByOrigin.get(oid) || 0;
    const completedFromMh = completedMhByOrigin.get(oid) || 0;
    if (!activeCount && !completedFromMh) {
      const cur = Math.max(0, Number((r as any).recruitCurrent ?? 0));
      const st = String((r as any).status || '').trim();
      const idle = recruitOriginIdleStatus(r);
      const inProgress =
        cur > 0 ||
        st === SEEKER_STATUS.ORIGIN_MATCHING ||
        st === SEEKER_STATUS.LEGACY_PENDING ||
        st === SEEKER_STATUS.ORIGIN_SCHEDULE ||
        st === SEEKER_STATUS.ORIGIN_CONFIRMED ||
        isRecruitMatchPendingStatus(st) ||
        st === '매칭중' ||
        (r as any).isMatching === true;
      if (!inProgress) return r;
      return reconcileRecruitOriginListingState({
        ...r,
        status: idle,
        recruitCurrent: 0,
        isMatching: false,
      } as Record<string, unknown>) as T;
    }
    const total = Math.max(1, Number((r as any).recruitTotal ?? 1));
    const storedCompleted = Math.max(0, Number((r as any).recruitCompletedCount ?? 0));
    const completed = Math.min(total, Math.max(storedCompleted, completedFromMh));
    const inProgress = Math.min(Math.max(0, total - completed), activeCount);
    const allDone = completed >= total;
    const st = String((r as any).status || '').trim();
    const idle = recruitOriginIdleStatus(r);
    const nextStatus = allDone
      ? '매칭완료'
      : inProgress > 0
        ? '매칭중'
        : st === '매칭완료' || st === '매칭중'
          ? idle
          : st || idle;
    const serverCurrent = Math.max(0, Number((r as any).recruitCurrent ?? 0));
    if (
      serverCurrent === inProgress &&
      storedCompleted === completed &&
      st === nextStatus
    ) {
      return r;
    }
    return {
      ...r,
      recruitCurrent: inProgress,
      recruitCompletedCount: completed,
      status: nextStatus,
      isMatching: inProgress > 0,
    } as T;
  });
}

/** 구인·4메뉴 MH 1건 매칭완료 시 원글 슬롯 갱신 */
export function applyRecruitOriginSlotOnMatchComplete(
  origin: Record<string, unknown>,
  completeMeta?: { matchCompletedAt?: string | number; reviewEligible?: boolean },
): Record<string, unknown> {
  const total = Math.max(1, Number((origin as any).recruitTotal ?? 1));
  const completed = Math.min(total, recruitCompletedSlots(origin) + 1);
  const inProgress = Math.max(0, recruitFilledSlots(origin) - 1);
  const allDone = completed >= total;
  const idle = recruitOriginIdleStatus(origin);
  const completedAt =
    completeMeta?.matchCompletedAt != null && completeMeta.matchCompletedAt !== ''
      ? completeMeta.matchCompletedAt
      : new Date().toISOString();
  return {
    ...origin,
    recruitCompletedCount: completed,
    recruitCurrent: inProgress,
    status: allDone ? '매칭완료' : inProgress > 0 ? '매칭중' : idle,
    isMatching: inProgress > 0,
    ...(allDone
      ? {
          reviewEligible: completeMeta?.reviewEligible ?? true,
          matchCompletedAt: completedAt,
        }
      : {}),
  };
}

/** 상세·모달 매칭 버튼 비활성 사유 */
export function recruitMatchDisabledReason(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '';
  if (isRecruitSlotsFull(row)) return '모집 인원이 모두 찼습니다.';
  return '';
}

/** 구인 상세 — 정원 마감 시 버튼 라벨 */
export function recruitMatchDisabledButtonLabel(
  pageTitle: string,
  row: Record<string, unknown> | null | undefined,
): string {
  if (!recruitMatchDisabledReason(row)) return '매칭불가';
  const menu = String(pageTitle || '').trim();
  if (menu === '구인' || menu === '구인상세') return '구인매칭불가';
  return '매칭불가';
}

/** 구인 원글 PATCH·병합 시 상호명·매장명이 신청자명으로 덮이지 않도록 */
export function pickRecruitListingIdentityPatch(
  row: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!row) return {};
  const name =
    String((row as any).name || '').trim() ||
    String((row as any).storeName || '').trim() ||
    String((row as any).companyName || '').trim() ||
    String((row as any).tradeName || '').trim();
  const storeName =
    String((row as any).storeName || '').trim() ||
    String((row as any).companyName || '').trim();
  const companyName =
    String((row as any).companyName || '').trim() ||
    String((row as any).storeName || '').trim();
  const tradeName = String((row as any).tradeName || '').trim();
  const patch: Record<string, unknown> = {};
  if (name) patch.name = name;
  if (storeName) patch.storeName = storeName;
  if (companyName) patch.companyName = companyName;
  if (tradeName) patch.tradeName = tradeName;
  return patch;
}

/** 목록·취소 후 병합 — 서버 행에 상호명 등이 비면 로컬 스냅샷 유지 */
export function preserveRecruitListingIdentityFields<T extends Record<string, unknown>>(
  next: T,
  prev?: Record<string, unknown> | null,
): T {
  if (!prev) return next;
  const pick = (nKey: string, pKey?: string) => {
    const nv = String((next as any)[nKey] ?? '').trim();
    if (nv) return nv;
    return String((prev as any)[pKey || nKey] ?? '').trim();
  };
  const name =
    pick('name') || pick('storeName') || pick('tradeName') || pick('companyName');
  const storeName = pick('storeName') || pick('companyName');
  const tradeName = pick('tradeName');
  const companyName = pick('companyName') || pick('storeName');
  const image = pick('image') || pick('storeMainPhoto');
  const storeMainPhoto = pick('storeMainPhoto', 'storeMainPhoto');
  return {
    ...next,
    ...(name ? { name } : {}),
    ...(storeName ? { storeName } : {}),
    ...(tradeName ? { tradeName } : {}),
    ...(companyName ? { companyName } : {}),
    ...(image ? { image } : {}),
    ...(storeMainPhoto ? { storeMainPhoto } : {}),
  } as T;
}

/** 매칭내역 취소 — 원글 PATCH 시 등록자 상호·매장명 유지 */
export function buildRecruitOriginCancelPatch(
  origin: Record<string, unknown>,
  resetStatus: string,
): Record<string, unknown> {
  const current = Number((origin as any).recruitCurrent || 0);
  const nextCurrent = Math.max(0, current - 1);
  const patch: Record<string, unknown> = {
    id: getItemId(origin),
    status: nextCurrent > 0 ? '매칭중' : resetStatus,
    isMatching: nextCurrent > 0,
    recruitCurrent: nextCurrent,
    matchedAt: null,
    matchedPartner: null,
    matchWindowExpiresAt: null,
  };
  const name =
    String((origin as any).name || '').trim() ||
    String((origin as any).storeName || '').trim() ||
    String((origin as any).tradeName || '').trim() ||
    String((origin as any).companyName || '').trim();
  if (name) patch.name = name;
  const storeName =
    String((origin as any).storeName || '').trim() ||
    String((origin as any).companyName || '').trim();
  if (storeName) patch.storeName = storeName;
  const tradeName = String((origin as any).tradeName || '').trim();
  if (tradeName) patch.tradeName = tradeName;
  const companyName =
    String((origin as any).companyName || '').trim() ||
    String((origin as any).storeName || '').trim();
  if (companyName) patch.companyName = companyName;
  if (nextCurrent === 0) {
    patch.matchRequesterName = null;
    patch.matchRequesterUserId = null;
    patch.matchRequesterRole = null;
  }
  return patch;
}

/** 매칭 취소 — 서버 origin 이 취소 패치보다 늦게 반영돼도 status·recruitCurrent 는 로컬 취소값 우선 */
export function mergeRecruitOriginAfterMatchCancel(
  cancelPatch: Record<string, unknown>,
  serverOrigin?: Record<string, unknown> | null,
): Record<string, unknown> {
  const oid =
    String(getItemId(cancelPatch)).trim() ||
    (serverOrigin ? String(getItemId(serverOrigin)).trim() : '');
  const base =
    serverOrigin && typeof serverOrigin === 'object'
      ? { ...serverOrigin, ...cancelPatch }
      : { ...cancelPatch };
  return reconcileRecruitOriginListingState(
    preserveRecruitListingIdentityFields(
      {
        ...base,
        ...(oid ? { id: oid } : {}),
        isMatchHistory: false,
      } as Record<string, unknown>,
      cancelPatch,
    ) as Record<string, unknown>,
  );
}

function isRowOwner(
  row: Record<string, unknown>,
  userName: string,
  authUserId?: string,
): boolean {
  const uname = String(userName || '').trim();
  const byName = String((row as any).name || '').trim() === uname;
  const uid = String(authUserId || '').trim();
  const byId =
    !!uid &&
    String((row as any).authorUserId || (row as any).userId || '').trim() === uid;
  return byName || byId;
}

/**
 * 구인·구직·일당·아르바이트 라이브 목록(상황판)에서 제외할지.
 * - 모집 정원이 모두 매칭완료 → 등록자 포함 목록에서 제거.
 * - 그 외 타인 글만 status `매칭완료` 일 때 숨김.
 */
export function shouldHideLiveRecruitListingRow(
  item: Record<string, unknown>,
  opts: { userName: string; authUserId?: string },
): boolean {
  /** 다중 모집: 정원이 다 찰 때까지 라이브 구인 목록 유지 */
  if (isPostingListingRow(item) && recruitTotalSlots(item) > 1) {
    return isRecruitListingFullyComplete(item);
  }
  if (isRecruitListingFullyComplete(item)) return true;
  const st = String((item as any).status || '').trim();
  if (st !== '매칭완료') return false;
  return !isRowOwner(item, opts.userName, opts.authUserId);
}

/** 매칭내역(MH) 행 → 신청자 카드용 레코드(목록 카드 UI와 동일 필드) */
export function buildApplicantCardItemFromMatchHistory(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const origin = originRow || mhRow;
  const reqName = String(
    (mhRow as any).matchRequesterName || (mhRow as any).matchedPartner?.name || '',
  ).trim();
  const enterpriseApplicant = isRecruitCorpMatchApplicant(mhRow, origin);
  const portrait = resolveRecruitApplicantPortraitUrl(mhRow, origin);

  if (enterpriseApplicant) {
    return {
      ...origin,
      type: 'posting',
      name: reqName || String((origin as any).name || ''),
      image: portrait || (origin as any).image,
      authorAccountType: 'corporate',
      status: '매칭중',
      matchRequesterName: reqName,
    };
  }

  return {
    type: 'seeker',
    name: reqName || String((origin as any).name || ''),
    image: portrait,
    authorAccountType: 'personal',
    status: '매칭중',
    skill: (mhRow as any).skill ?? (origin as any).skill,
    period: (mhRow as any).period ?? (origin as any).period,
    workTime: (mhRow as any).workTime ?? (origin as any).workTime,
    holiday: (mhRow as any).holiday ?? (origin as any).holiday,
    payType: (mhRow as any).payType ?? (origin as any).payType,
    payAmount: (mhRow as any).payAmount ?? (origin as any).payAmount,
    category: (mhRow as any).category ?? (origin as any).category,
    employmentType: (mhRow as any).employmentType ?? (origin as any).employmentType,
    nationality: (mhRow as any).nationality ?? (origin as any).nationality,
    address: (mhRow as any).address ?? (origin as any).address,
    comment: (mhRow as any).comment ?? (origin as any).comment,
    matchRequesterName: reqName,
    matchRequesterUserId: (mhRow as any).matchRequesterUserId,
    memberNo: (mhRow as any).memberNo ?? (mhRow as any).matchRequesterMemberNo,
  };
}

export function matchHistoryRowId(originId: string | number): string {
  return `mh_${originId}_${Date.now()}`;
}

/** 동일 원글+신청자 매칭 행 식별 — 중복 카드·병합용 */
export function gujikMatchHistoryMergeKey(
  row: Record<string, unknown> | null | undefined,
): string | null {
  if (!isRecruitJobMatchHistoryRow(row)) return null;
  const oid = String((row as any).matchOriginId || '').trim();
  if (!oid) return null;
  const rid = String((row as any).matchRequesterUserId || '').trim();
  if (rid) return `${oid}|u:${rid}`;
  const rname = String((row as any).matchRequesterName || (row as any).matchedPartner?.name || '').trim();
  if (rname) return `${oid}|n:${rname}`;
  return null;
}

/** 재매칭·결제 재시도 시에도 동일 id — 서버·로컬 중복 행 방지 */
export function recruitMatchHistoryStableId(
  originId: string | number,
  requesterUserId?: string,
  requesterName?: string,
): string {
  const oid = String(originId).trim();
  const uid = String(requesterUserId || '').trim();
  if (oid && uid) return `mh_recruit_${oid}_${uid}`;
  const name = String(requesterName || '').trim();
  if (oid && name) return `mh_recruit_${oid}_${name.replace(/[^\w.-]/g, '_').slice(0, 48)}`;
  return matchHistoryRowId(oid);
}

const RECRUIT_MH_PROGRESS_STATUSES = new Set([
  '확정대기',
  '구인매칭진행',
  '구직매칭진행',
  '일당매칭진행',
  '아르바이트매칭진행',
  '매칭중',
  '일정협의중',
  '매칭확정',
  '매칭완료',
]);

function recruitMhStatusScore(row: Record<string, unknown> | null | undefined): number {
  const st = String((row as any)?.status || '').trim();
  if (RECRUIT_MH_PROGRESS_STATUSES.has(st)) return 2;
  if (st) return 1;
  return 0;
}

/** 동일 접수번호 라이브 글 2장(로컬 임시 id + 서버 id) 방지 */
export function dedupeLiveListingsByReceipt<T extends Record<string, unknown>>(rows: T[]): T[] {
  const passthrough: T[] = [];
  const byReceipt = new Map<string, T>();
  for (const row of rows) {
    if ((row as any).isMatchHistory === true) {
      passthrough.push(row);
      continue;
    }
    const rc = String((row as any).listingReceiptNo || '').trim();
    if (!rc) {
      passthrough.push(row);
      continue;
    }
    const prev = byReceipt.get(rc);
    if (!prev) {
      byReceipt.set(rc, row);
      continue;
    }
    const prevScore =
      (String((prev as any).listingReceiptNo || '').trim() ? 1 : 0) +
      (String((prev as any).authorUserId || (prev as any).userId || '').trim() ? 1 : 0);
    const rowScore =
      (String((row as any).listingReceiptNo || '').trim() ? 1 : 0) +
      (String((row as any).authorUserId || (row as any).userId || '').trim() ? 1 : 0);
    if (rowScore > prevScore) {
      byReceipt.set(rc, row);
      continue;
    }
    if (rowScore < prevScore) continue;
    const prevTs = Number((prev as any)._localUpdatedAt || (prev as any).listingReceivedAt || 0);
    const rowTs = Number((row as any)._localUpdatedAt || (row as any).listingReceivedAt || 0);
    if (rowTs >= prevTs) byReceipt.set(rc, row);
  }
  return [...passthrough, ...byReceipt.values()];
}

/** 매칭내역 목록: 원글+신청자당 최신 1건만 유지(화면 멈춤·중복 카드 방지) */
export function dedupeRecruitMatchHistoryRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  const indexByKey = new Map<string, number>();
  const out: T[] = [];
  for (const row of rows) {
    const key = recruitMatchHistoryMergeKey(row);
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
    const prevTs = Number((prev as any).matchedAt || 0);
    const rowTs = Number((row as any).matchedAt || 0);
    const prevScore = recruitMhStatusScore(prev);
    const rowScore = recruitMhStatusScore(row);
    if (rowScore > prevScore || (rowScore === prevScore && rowTs >= prevTs)) {
      out[idx] = row;
    }
  }
  return out;
}

/**
 * 폴링으로 서버 MH 가 얇게 내려와도, 직전 화면의 신청자·등록자 표시명을 유지.
 * (서버 merge 키는 같지만 matchRequesterName 등이 비는 응답 → 카드에서 이름이 사라지던 현상)
 */
export function mergeRecruitMhDisplaySnapshotsFromPrev<T extends Record<string, unknown>>(
  prev: ReadonlyArray<T>,
  rows: T[],
): T[] {
  const prevByKey = new Map<string, T>();
  for (const p of prev) {
    const k = recruitMatchHistoryMergeKey(p);
    if (k && isRecruitMatchHistoryListRow(p)) prevByKey.set(k, p);
  }
  return rows.map((row) => {
    const k = recruitMatchHistoryMergeKey(row);
    if (!k || !isRecruitMatchHistoryListRow(row)) return row;
    const p = prevByKey.get(k);
    if (!p) return row;
    const reqName =
      String((row as any).matchRequesterName || '').trim() ||
      String((p as any).matchRequesterName || '').trim();
    const originName =
      String((row as any).matchOriginAuthorName || '').trim() ||
      String((p as any).matchOriginAuthorName || '').trim();
    const reqUid =
      String((row as any).matchRequesterUserId || '').trim() ||
      String((p as any).matchRequesterUserId || '').trim();
    const originUid =
      String((row as any).matchOriginAuthorUserId || '').trim() ||
      String((p as any).matchOriginAuthorUserId || '').trim();
    const mp = (row as any).matchedPartner;
    const pp = (p as any).matchedPartner;
    const mergedMp =
      mp && String(mp?.name || '').trim()
        ? mp
        : pp && String(pp?.name || '').trim()
          ? pp
          : mp;
    const img = String((row as any).image || '').trim() || String((p as any).image || '').trim();
    const exp =
      String((row as any).matchWindowExpiresAt || '').trim() ||
      String((p as any).matchWindowExpiresAt || '').trim();
    const ackAt =
      String((row as any).matchRegistrantAckAt || '').trim() ||
      String((p as any).matchRegistrantAckAt || '').trim();
    const stLocal = String((p as any).status || '').trim();
    const stServer = String((row as any).status || '').trim();
    const st =
      isRecruitMatchPendingStatus(stLocal) && !isRecruitMatchPendingStatus(stServer)
        ? stLocal
        : stServer || stLocal;
    return {
      ...row,
      ...(st ? { status: st } : {}),
      ...(reqName ? { matchRequesterName: reqName } : {}),
      ...(originName ? { matchOriginAuthorName: originName } : {}),
      ...(reqUid ? { matchRequesterUserId: reqUid } : {}),
      ...(originUid ? { matchOriginAuthorUserId: originUid } : {}),
      ...(exp ? { matchWindowExpiresAt: exp } : {}),
      ...(ackAt ? { matchRegistrantAckAt: ackAt } : {}),
      ...(img ? { image: img } : {}),
      ...(mergedMp ? { matchedPartner: mergedMp } : {}),
    } as T;
  });
}

/** MH 행에 등록자 스냅샷이 없으면 같은 목록의 원글에서 채움(등록자 매칭내역 노출) */
export function enrichRecruitMatchHistoryOwnerSnapshots<T extends Record<string, unknown>>(
  rows: T[],
): T[] {
  const originById = new Map<string, Record<string, unknown>>();
  const originByReceipt = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if ((row as any).isMatchHistory) continue;
    const t = String((row as any).type || '').trim();
    if (t !== 'posting' && t !== 'seeker') continue;
    const id = String(getItemId(row)).trim();
    if (id) originById.set(id, row);
    const rc = String((row as any).listingReceiptNo || '').trim();
    if (rc) originByReceipt.set(rc, row);
  }
  return rows.map((row) => {
    if (!isRecruitMatchHistoryListRow(row)) return row;
    const oid = String((row as any).matchOriginId || '').trim();
    const rc = String((row as any).listingReceiptNo || '').trim();
    const origin =
      (oid && originById.get(oid)) ||
      (rc && originByReceipt.get(rc)) ||
      resolveOriginListingForRecruit(rows, oid, row);
    if (!origin) return row;
    const uid = String((origin as any).authorUserId || (origin as any).userId || '').trim();
    const name = String((origin as any).name || '').trim();
    const snapUid = String((row as any).matchOriginAuthorUserId || '').trim();
    const snapName = String((row as any).matchOriginAuthorName || '').trim();
    if (snapUid === uid && snapName === name) return row;
    if (!uid && !name) return row;
    return {
      ...row,
      ...(uid ? { matchOriginAuthorUserId: uid } : {}),
      ...(name ? { matchOriginAuthorName: name } : {}),
    } as T;
  });
}

/** 로컬 items 에 구인 MH 1건 upsert(동일 원글+신청자 키 제거 후 prepend) */
export function upsertRecruitMatchHistoryInList<T extends Record<string, unknown>>(
  prev: T[],
  clone: T,
  patchOrigin?: (row: T) => T,
): T[] {
  const key = recruitMatchHistoryMergeKey(clone);
  const oid = String((clone as any).matchOriginId || '').trim();
  const withoutDup = key
    ? prev.filter((p) => recruitMatchHistoryMergeKey(p) !== key)
    : prev;
  const mapped = oid
    ? withoutDup.map((row) =>
        String(getItemId(row)) === oid && patchOrigin ? patchOrigin(row) : row,
      )
    : withoutDup;
  return dedupeRecruitMatchHistoryRows([clone, ...mapped] as Record<string, unknown>[]) as T[];
}

export function findOriginListing(
  items: Array<Record<string, unknown>>,
  originId: string | number,
): Record<string, unknown> | null {
  const hit = items.find(
    (i) => String(getItemId(i)) === String(originId) && !(i as any).isMatchHistory,
  );
  return hit ? (hit as Record<string, unknown>) : null;
}

/** 구인·구직 원글 id 에 연결된 매칭내역(MH) 행 — 목록 state 에서 조회 */
export function findRecruitMatchHistoryRowsForOrigin(
  items: ReadonlyArray<Record<string, unknown>>,
  originId: string | number,
  originHint?: Record<string, unknown> | null,
): Record<string, unknown>[] {
  const oid = String(originId).trim();
  if (!oid) return [];
  const receipt = String(
    (originHint as any)?.listingReceiptNo || '',
  ).trim();
  const pool = items;
  return pool.filter((row) => {
    if ((row as any).isMatchHistory !== true) return false;
    const mhOid = String((row as any).matchOriginId || '').trim();
    if (mhOid === oid) return true;
    if (receipt) {
      const mhRc = String((row as any).listingReceiptNo || '').trim();
      if (mhRc && mhRc === receipt) return true;
    }
    return false;
  }) as Record<string, unknown>[];
}

/** 등록자 카드 클릭 시 열 매칭 행(진행 중 우선) */
export function pickRecruitMatchHistoryRowForOwner(
  items: ReadonlyArray<Record<string, unknown>>,
  originId: string | number,
): Record<string, unknown> | null {
  const originHint = resolveOriginListingForRecruit(items, originId);
  const rows = findRecruitMatchHistoryRowsForOrigin(items, originId, originHint);
  if (!rows.length) return null;
  const pending = rows.find((r) => isRecruitMatchPendingStatus((r as any).status));
  return pending || rows[0];
}

/** @deprecated use gujikMatchHistoryMergeKey */
export const recruitMatchHistoryMergeKey = gujikMatchHistoryMergeKey;
export const recruitGujikCardDisplayState = recruitGuinCardDisplayState;
