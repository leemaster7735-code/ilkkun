import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { serverNow } from '../time/serverClock';
import { isJobDeletedLocally } from './gujikDeletedJobs';
import {
  SEEKER_STATUS,
  isRecruitMatchPendingStatus,
  recruitOriginIdleStatusForJobType,
} from './gujikUiCanonical';
import {
  isRecruitListingFullyComplete,
  preserveRecruitListingIdentityFields,
  reconcileRecruitOriginListingState,
  recruitFilledSlots,
  recruitTotalSlots,
} from './gujikMatchHelpers';

function isPostingListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'posting';
}

function recruitOriginIdleStatusForRow(row: Record<string, unknown>): string {
  return recruitOriginIdleStatusForJobType(String((row as any).type || '').trim());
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
  if ((mh as any).matchQuotaClosed === true) return false;
  /** 30분 창 만료 — 서버·매칭탭 취소 전에도 목록 active 카운트에서 제외 */
  if (isRecruitMatchWindowExpired(mh, serverNow())) return false;
  return true;
}

/** 다른 신청자 매칭완료로 탈락한 구직 MH */
export function isRecruitMatchLostToOther(mh: Record<string, unknown> | null | undefined): boolean {
  if (!mh) return false;
  if ((mh as any).matchQuotaClosed === true) return false;
  const st = String((mh as any).status || '').trim();
  return (mh as any).matchLost === true || st === SEEKER_STATUS.FAILED;
}

/** 모집 정원 선착순 마감으로 종료된 구직 MH — 데이터는 유지, 클릭 불가 */
export function isRecruitMatchQuotaClosed(
  mh: Record<string, unknown> | null | undefined,
): boolean {
  if (!mh) return false;
  const st = String((mh as any).status || '').trim();
  if (
    st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === SEEKER_STATUS.GUIN_CONFIRMED ||
    Boolean(String((mh as any).matchCompletedAt || '').trim())
  ) {
    return false;
  }
  if ((mh as any).matchQuotaClosed === true) return true;
  return st === '마감';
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

/** `recruitActiveApplicantCount` O(n) 스캔 대신 — 목록 렌더 전 1회 구축 (pair base dedupe) */
export function buildRecruitActiveMhCountIndex(
  pool: ReadonlyArray<Record<string, unknown>>,
): RecruitActiveMhCountIndex {
  const m = new Map<string, number>();
  const pairsByOrigin = new Map<string, Set<string>>();
  /** 만료·취소 MH만 있는 origin — recruitCurrent 폴백과 구분해 active=0 명시 */
  const originsWithAnyMh = new Set<string>();
  for (const mh of pool) {
    if ((mh as any).isMatchHistory !== true) continue;
    const mhOid = String((mh as any).matchOriginId || '').trim();
    const mhRc = String((mh as any).listingReceiptNo || '').trim();
    if (mhOid) originsWithAnyMh.add(mhOid);
    if (mhRc) originsWithAnyMh.add(`receipt:${mhRc}`);
    if (!isActiveRecruitMatchHistoryRow(mh)) continue;
    const pairBase =
      gujikMhPairBaseId(String(getItemId(mh))) || String(getItemId(mh)).trim();
    if (mhOid) {
      const set = pairsByOrigin.get(mhOid) || new Set<string>();
      if (pairBase) set.add(pairBase);
      pairsByOrigin.set(mhOid, set);
      m.set(mhOid, set.size);
    }
    if (mhRc) {
      const rcKey = `receipt:${mhRc}`;
      const set = pairsByOrigin.get(rcKey) || new Set<string>();
      if (pairBase) set.add(pairBase);
      pairsByOrigin.set(rcKey, set);
      m.set(rcKey, set.size);
    }
  }
  for (const key of originsWithAnyMh) {
    if (!m.has(key)) m.set(key, 0);
  }
  return m;
}

export function recruitActiveApplicantCountIndexed(
  row: Record<string, unknown> | null | undefined,
  index: RecruitActiveMhCountIndex | null | undefined,
  opts?: { mhPoolLoaded?: boolean },
): number {
  if (!row) return 0;
  const rowSlots = Math.max(
    0,
    recruitFilledSlots(reconcileRecruitOriginListingState(row)),
  );
  if (!index) return rowSlots;

  const oid = String(getItemId(row)).trim();
  let fromIndex: number | undefined;
  if (oid && index.has(oid)) fromIndex = index.get(oid)!;
  else {
    const receipt = String((row as any).listingReceiptNo || '').trim();
    if (receipt && index.has(`receipt:${receipt}`)) {
      fromIndex = index.get(`receipt:${receipt}`)!;
    }
  }
  if (fromIndex !== undefined) return fromIndex;
  /** MH 풀 로드 후 인덱스에 키 없음 = 이 뷰어 scope 에 MH 미포함 — 서버 enrich(recruitCurrent) 유지 */
  return rowSlots;
}

const GUJIK_MATCH_SOURCE_PAGES = ['구직'] as const;

export function isRecruitJobMatchHistoryRow(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  if (!(row as any).isMatchHistory) return false;
  /** 심부름 MH 는 type=posting·matchOriginId 를 물려받아 구직 MH 로 오판되면 매칭내역 필터에서 탈락 */
  if (isErrandMatchHistoryRow(row) || isLikelyErrandMatchHistoryRow(row)) return false;
  if (!String((row as any).matchOriginId || '').trim()) return false;
  const t = String((row as any).type || '').trim();
  if (t === 'posting' || t === 'seeker') return true;
  const src = String((row as any).matchSourcePage || '').trim();
  return (GUJIK_MATCH_SOURCE_PAGES as readonly string[]).includes(src);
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
  if ((GUJIK_MATCH_SOURCE_PAGES as readonly string[]).includes(src)) return true;
  const cat = String((row as any).category || '').trim();
  if ((GUJIK_MATCH_SOURCE_PAGES as readonly string[]).includes(cat)) return true;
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
  return (GUJIK_MATCH_SOURCE_PAGES as readonly string[]).includes(src);
}

export function normRecruitLoginId(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function recruitLoginIdsMatch(a: unknown, b: unknown): boolean {
  const x = normRecruitLoginId(a);
  const y = normRecruitLoginId(b);
  return !!x && !!y && x === y;
}

function normalizeRecruitDisplayName(raw: unknown): string {
  return String(raw || '')
    .replace(/\(테스트\)/g, '')
    .replace(/개인회원|기업회원/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectRecruitIdentityCandidates(
  row: Record<string, unknown> | null | undefined,
  opts?: { includeRequester?: boolean },
): { uids: string[]; names: string[] } {
  if (!row) return { uids: [], names: [] };
  const includeRequester = opts?.includeRequester !== false;
  const uids = [
    (row as any).authorUserId,
    (row as any).userId,
    (row as any).createdBy,
    (row as any).ownerUserId,
    (row as any).creatorUserId,
    (row as any).matchOriginAuthorUserId,
    ...(includeRequester ? [(row as any).matchRequesterUserId, (row as any).matchedPartner?.userId] : []),
  ]
    .map((value) => normRecruitLoginId(value))
    .filter(Boolean);

  const names = [
    (row as any).name,
    (row as any).storeName,
    (row as any).companyName,
    (row as any).tradeName,
    (row as any).authorName,
    (row as any).ownerName,
    (row as any).writerName,
    (row as any).createdByName,
    (row as any).matchOriginAuthorName,
    ...(includeRequester ? [(row as any).matchRequesterName, (row as any).matchedPartner?.name] : []),
  ]
    .map((value) => normalizeRecruitDisplayName(value))
    .filter(Boolean);

  return { uids, names };
}

function rowMatchesRecruitViewer(
  row: Record<string, unknown> | null | undefined,
  viewer: { userName: string; authUserId?: string },
  opts?: { includeRequester?: boolean },
): boolean {
  const uid = normRecruitLoginId(viewer.authUserId);
  const uname = normalizeRecruitDisplayName(viewer.userName);
  const { uids, names } = collectRecruitIdentityCandidates(row, opts);
  if (uid && uids.some((candidate) => candidate === uid)) return true;
  if (uname && names.some((candidate) => candidate === uname)) return true;
  return false;
}

export function isRecruitMatchHistoryApplicant(
  mhRow: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = normRecruitLoginId(viewer.authUserId);
  const uname = normalizeRecruitDisplayName(viewer.userName);
  const viewerId = normRecruitLoginId((mhRow as any).mhViewerUserId);
  const viewerRole = String((mhRow as any).mhViewerRole || '').trim().toLowerCase();
  const rowId = String(getItemId(mhRow) || '').trim();

  if (viewerRole === 'registrant' || rowId.endsWith(GUJIK_MH_OWNER_SUFFIX)) {
    return false;
  }
  if (viewerRole === 'applicant' && uid && viewerId && uid === viewerId) {
    return true;
  }

  const reqUid = normRecruitLoginId(
    (mhRow as any).matchRequesterUserId ?? (mhRow as any).matchedPartner?.userId,
  );
  const reqName = normalizeRecruitDisplayName(
    (mhRow as any).matchRequesterName ?? (mhRow as any).matchedPartner?.name,
  );
  if (uid && reqUid && uid === reqUid) return true;
  if (uname && reqName && uname === reqName) return true;
  return false;
}

export function isRecruitMatchHistoryOriginOwner(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string },
): boolean {
  const uid = normRecruitLoginId(viewer.authUserId);
  const viewerId = normRecruitLoginId((mhRow as any).mhViewerUserId);
  const viewerRole = String((mhRow as any).mhViewerRole || '').trim().toLowerCase();
  const rowId = String(getItemId(mhRow) || '').trim();

  if (viewerRole === 'applicant') return false;

  if (uid && viewerRole === 'registrant' && viewerId && viewerId === uid) {
    return true;
  }
  if (uid && viewerRole === 'registrant') {
    const authorUid = normRecruitLoginId((mhRow as any).matchOriginAuthorUserId);
    if (authorUid && authorUid === uid) return true;
  }
  if (uid && rowId.endsWith(GUJIK_MH_OWNER_SUFFIX)) {
    const authorUid = normRecruitLoginId((mhRow as any).matchOriginAuthorUserId);
    if (authorUid && authorUid === uid) return true;
  }
  const uname = normalizeRecruitDisplayName(viewer.userName);
  const snapUid = normRecruitLoginId((mhRow as any).matchOriginAuthorUserId);
  const snapName = normalizeRecruitDisplayName((mhRow as any).matchOriginAuthorName);
  /** 로그인 id 우선 — 기업 등록 글의 상호·회사명도 등록자로 인정 */
  if (uid && snapUid && uid === snapUid) return true;
  if (uname && snapName && uname === snapName) return true;

  const oid = String((mhRow as any).matchOriginId || '').trim();
  const origin = resolveOriginListingForRecruit(itemsOrMap, oid, mhRow);
  if (!oid && !origin) {
    return false;
  }
  if (origin) {
    if (rowMatchesRecruitViewer(origin, viewer, { includeRequester: false })) return true;
    const authorUid = normRecruitLoginId(
      (origin as any).authorUserId || (origin as any).userId || (origin as any).createdBy,
    );
    if (uid && authorUid && uid === authorUid) return true;
  }
  return rowMatchesRecruitViewer(mhRow, viewer, { includeRequester: false });
}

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
    if ((r as any).matchQuotaClosed === true || st === '마감') continue;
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
      const idle = recruitOriginIdleStatusForRow(r);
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
    const idle = recruitOriginIdleStatusForRow(r);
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

export function isRecruitListingRowOwner(
  row: Record<string, unknown>,
  userName: string,
  authUserId?: string,
): boolean {
  return rowMatchesRecruitViewer(row, { userName, authUserId }, { includeRequester: false });
}

/**
 * 구인·구직 등 라이브 목록(상황판)에서 제외할지.
 * - 모집 정원이 모두 매칭완료 → 등록자 포함 목록에서 제거.
 * - 그 외 타인 글만 status `매칭완료` 일 때 숨김.
 */
export function shouldHideLiveRecruitListingRow(
  item: Record<string, unknown>,
  opts: { userName: string; authUserId?: string },
): boolean {
  /** 다중 모집: 정원이 다 찰 때까지 라이브 구직 목록 유지 */
  if (isPostingListingRow(item) && recruitTotalSlots(item) > 1) {
    return isRecruitListingFullyComplete(item);
  }
  if (isRecruitListingFullyComplete(item)) return true;
  const st = String((item as any).status || '').trim();
  if (st !== '매칭완료') return false;
  return !isRecruitListingRowOwner(item, opts.userName, opts.authUserId);
}

/** 구직 원글 업종 — MH 신청자 필드(category=기타 등)보다 원글·스냅샷 우선 */
export function resolveGujikOriginCategory(
  originRow: Record<string, unknown> | null | undefined,
  mhRow?: Record<string, unknown> | null,
): string {
  const fromSnap = String((mhRow as any)?.matchOriginCategory ?? '').trim();
  if (fromSnap && fromSnap !== '구직') return fromSnap;
  const fromOrigin = String((originRow as any)?.category ?? '').trim();
  if (originRow && fromOrigin && fromOrigin !== '구직') return fromOrigin;
  if (originRow && fromOrigin) return fromOrigin;
  if (!mhRow) return fromOrigin;
  const fromMh = String((mhRow as any).category ?? '').trim();
  if (String((mhRow as any).type || '').trim() === 'posting' && fromMh && fromMh !== '구직') {
    return fromMh;
  }
  return fromOrigin || fromMh;
}

/** @deprecated use resolveGujikOriginCategory */
export const resolveRecruitOriginCategory = resolveGujikOriginCategory;

const RECRUIT_ORIGIN_LISTING_SNAPSHOT_KEYS = [
  'category',
  'employmentType',
  'nationality',
  'insurance',
  'severance',
  'recruitTotal',
  'recruitWorkRoad',
  'recruitWorkDetail',
  'address',
  'addressListSummary',
  'period',
  'workTime',
  'holiday',
  'payType',
  'payAmount',
  'comment',
  'message',
  'description',
  'skill',
  'commuteNegotiable',
  'commuteStartDate',
  'commuteEndDate',
  'interviewStartDate',
  'interviewEndDate',
  'interviewTime',
  'interviewHireAfter',
  'postingScheduleType',
  'commuteImmediate',
  'adStartDate',
  'adEndDate',
  'isUrgent',
  'storeMainPhoto',
  'listingReceiptNo',
] as const;

/** 매칭 상세·지도 — 구직등록 원글 필드 SSOT(원글 없으면 MH 스냅샷) */
export function resolveGujikOriginListingSnapshot(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const o = originRow && typeof originRow === 'object' ? originRow : null;
  if (!o) {
    return {
      ...mhRow,
      type: 'posting',
      category: resolveGujikOriginCategory(null, mhRow),
    };
  }
  const snap: Record<string, unknown> = { ...mhRow, ...o, type: 'posting' };
  for (const key of RECRUIT_ORIGIN_LISTING_SNAPSHOT_KEYS) {
    const ov = (o as any)[key];
    if (ov != null && String(ov).trim() !== '') snap[key] = ov;
  }
  snap.category = resolveGujikOriginCategory(o, mhRow);
  return preserveRecruitListingIdentityFields(snap, o);
}

/** @deprecated use resolveGujikOriginListingSnapshot */
export const resolveRecruitOriginListingSnapshot = resolveGujikOriginListingSnapshot;

function pickRecruitMhStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

/** MH 쌍(base/__own)에서 신청자 식별 필드 보강 — 등록자 mirror 행 채팅·표시용 */
export function resolveGujikMhApplicantSnapshot(
  mhRow: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown> {
  if (!mhRow || typeof mhRow !== 'object') return {};
  const reqUid = pickRecruitMhStr(
    (mhRow as any).matchRequesterUserId,
    (mhRow as any).matchedPartner?.userId,
    (mhRow as any).applicantId,
  );
  if (reqUid) return mhRow;
  const baseId = gujikMhPairBaseId(getItemId(mhRow));
  if (!baseId || !allItems?.length) return mhRow;
  const base = allItems.find((r) => String(getItemId(r)).trim() === baseId);
  if (!base) return mhRow;
  return {
    ...base,
    ...mhRow,
    matchRequesterUserId:
      pickRecruitMhStr(
        (mhRow as any).matchRequesterUserId,
        (base as any).matchRequesterUserId,
        (base as any).matchedPartner?.userId,
      ) || (mhRow as any).matchRequesterUserId,
    matchRequesterName:
      pickRecruitMhStr(
        (mhRow as any).matchRequesterName,
        (base as any).matchRequesterName,
        (base as any).matchedPartner?.name,
      ) || (mhRow as any).matchRequesterName,
    matchRequesterMemberNo:
      pickRecruitMhStr(
        (mhRow as any).matchRequesterMemberNo,
        (base as any).matchRequesterMemberNo,
        (base as any).memberNo,
      ) || (mhRow as any).matchRequesterMemberNo,
    matchRequesterSignupAddress:
      pickRecruitMhStr(
        (mhRow as any).matchRequesterSignupAddress,
        (base as any).matchRequesterSignupAddress,
      ) || (mhRow as any).matchRequesterSignupAddress,
  };
}

/** @deprecated use resolveGujikMhApplicantSnapshot */
export const resolveRecruitMhApplicantSnapshot = resolveGujikMhApplicantSnapshot;

export function matchHistoryRowId(originId: string | number): string {
  return `mh_${originId}_${Date.now()}`;
}

/** 등록자 mirror 행 suffix — 서버 recruitMhViewerRows 와 동일 */
export const GUJIK_MH_OWNER_SUFFIX = '__own';

export function gujikMhPairBaseId(id: string | number | undefined): string {
  const s = String(id || '').trim();
  if (!s) return '';
  return s.endsWith(GUJIK_MH_OWNER_SUFFIX)
    ? s.slice(0, -GUJIK_MH_OWNER_SUFFIX.length)
    : s;
}

export function gujikMhOwnerRowId(baseId: string | number | undefined): string {
  const base = gujikMhPairBaseId(baseId);
  return base ? `${base}${GUJIK_MH_OWNER_SUFFIX}` : '';
}

/** 신청자 base + 등록자 __own — 취소·로컬 blocklist 정리용 */
export function gujikMhPairRowIds(id: string | number | undefined): string[] {
  const base = gujikMhPairBaseId(id);
  if (!base) return [];
  const owner = gujikMhOwnerRowId(base);
  return [...new Set([base, owner].filter(Boolean))];
}

/** 등록자·신청자 MH 쌍 간 동기화 가능 필드 — id·mhViewer* 는 행별로 유지 */
const GUJIK_MH_HANDSHAKE_SYNC_KEYS = [
  'matchApplicantAckAt',
  'matchOwnerScheduleAt',
  'matchOwnerReviewConfirmAt',
  'matchRegistrantAckAt',
  'matchOwnerAckAt',
  'matchApplicantFinalizeAt',
  'matchAppointmentDate',
  'matchAppointmentWeekday',
  'matchAppointmentAmPm',
  'matchAppointmentTime',
  'matchAppointmentAt',
  'matchCompletedAt',
  'matchQuotaClosed',
  'matchLost',
  'reviewEligible',
  'status',
  'updatedAt',
] as const;

/** 신청자·등록자 mirror 행 공통 진행 필드만 추출 — 역할 판별 필드는 제외 */
export function pickGujikMhHandshakeSyncFields(
  src: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of GUJIK_MH_HANDSHAKE_SYNC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(src, k)) {
      out[k] = src[k];
    }
  }
  return out;
}

/** MH sync 이벤트에서 현재 열린 행에 맞는 patch — 쌍 행이면 handshake 필드만 */
export function resolveGujikMhSyncPatchForRow(
  currentRow: Record<string, unknown>,
  detail: {
    matchHistory?: Record<string, unknown>;
    ownerMatchHistory?: Record<string, unknown>;
  },
): Record<string, unknown> | null {
  const curId = String(getItemId(currentRow) || '').trim();
  if (!curId) return null;
  const curBase = gujikMhPairBaseId(curId);

  const tryRow = (incoming: Record<string, unknown> | undefined): Record<string, unknown> | null => {
    if (!incoming || typeof incoming !== 'object') return null;
    const incomingId = String(getItemId(incoming) || '').trim();
    if (incomingId === curId) return { ...incoming };
    if (curBase && incomingId && gujikMhPairBaseId(incomingId) === curBase) {
      return pickGujikMhHandshakeSyncFields(incoming);
    }
    return null;
  };

  return tryRow(detail.ownerMatchHistory) ?? tryRow(detail.matchHistory);
}

/** 동일 원글+신청자 매칭 행 식별 — 중복 카드·병합용 (등록자 __own·신청자 base 는 id 가 다름) */
export function gujikMatchHistoryMergeKey(
  row: Record<string, unknown> | null | undefined,
): string | null {
  if (!isRecruitJobMatchHistoryRow(row)) return null;
  const rowId = String(getItemId(row) || '').trim();
  const oid = String((row as any).matchOriginId || '').trim();
  const role = String((row as any).mhViewerRole || '').trim().toLowerCase();
  const isOwnerRow = role === 'registrant' || rowId.endsWith(GUJIK_MH_OWNER_SUFFIX);
  const rid = String((row as any).matchRequesterUserId || '').trim();
  if (oid && rid) {
    return `${oid}|u:${rid}|${isOwnerRow ? 'own' : 'app'}`;
  }
  if (rowId) return `mh:${rowId}`;
  if (!oid) return null;
  if (isOwnerRow) return `${oid}|own`;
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

function isCompletedRecruitMhSnapshot(row: Record<string, unknown>): boolean {
  const st = String((row as any).status || '').trim();
  return (
    st === '매칭확정' ||
    st === '매칭완료' ||
    Boolean(String((row as any).matchCompletedAt || '').trim())
  );
}

function shouldPreservePrevRecruitMhRow(row: Record<string, unknown>): boolean {
  if (isCompletedRecruitMhSnapshot(row)) return true;
  const st = String((row as any).status || '').trim();
  if (RECRUIT_MH_PROGRESS_STATUSES.has(st)) return true;
  return isRecruitMatchPendingStatus(st);
}

function pickRecruitMhFieldFromPrev<T>(
  row: Record<string, unknown>,
  prev: Record<string, unknown>,
  key: string,
): T | undefined {
  const nextVal = (row as any)[key];
  if (nextVal != null && String(nextVal).trim() !== '') return nextVal as T;
  const prevVal = (prev as any)[key];
  if (prevVal != null && String(prevVal).trim() !== '') return prevVal as T;
  return undefined;
}

function recruitMhStatusScore(row: Record<string, unknown> | null | undefined): number {
  const st = String((row as any)?.status || '').trim();
  if (RECRUIT_MH_PROGRESS_STATUSES.has(st)) return 2;
  if (st) return 1;
  return 0;
}

function recruitMhDedupeScore(row: Record<string, unknown> | null | undefined): number {
  let score = recruitMhStatusScore(row);
  const scopedFlag = (row as any)?.mhViewerScoped;
  if (
    scopedFlag === true ||
    String(scopedFlag ?? '')
      .trim()
      .toLowerCase() === 'true'
  ) {
    score += 20;
  }
  const rowId = String(getItemId(row) || '').trim();
  if (rowId && !rowId.endsWith(GUJIK_MH_OWNER_SUFFIX)) score += 2;
  return score;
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
    const prevScore = recruitMhDedupeScore(prev);
    const rowScore = recruitMhDedupeScore(row);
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
    const expRow = String((row as any).matchWindowExpiresAt || '').trim();
    const expPrev = String((p as any).matchWindowExpiresAt || '').trim();
    const exp = expRow || expPrev;
    const matchedAt =
      (row as any).matchedAt != null && (row as any).matchedAt !== ''
        ? (row as any).matchedAt
        : (p as any).matchedAt;
    const reqAt =
      (row as any).errandMatchRequestedAt != null && (row as any).errandMatchRequestedAt !== ''
        ? (row as any).errandMatchRequestedAt
        : (p as any).errandMatchRequestedAt;
    const ackAt =
      String((row as any).matchRegistrantAckAt || '').trim() ||
      String((p as any).matchRegistrantAckAt || '').trim();
    const applicantAckAt =
      String((row as any).matchApplicantAckAt || '').trim() ||
      String((p as any).matchApplicantAckAt || '').trim();
    const ownerScheduleAt =
      String((row as any).matchOwnerScheduleAt || '').trim() ||
      String((p as any).matchOwnerScheduleAt || '').trim();
    const ownerReviewConfirmAt =
      String((row as any).matchOwnerReviewConfirmAt || '').trim() ||
      String((p as any).matchOwnerReviewConfirmAt || '').trim();
    const matchCompletedAt =
      pickRecruitMhFieldFromPrev<string | number>(row, p, 'matchCompletedAt');
    const matchAppointmentDate = pickRecruitMhFieldFromPrev<string>(row, p, 'matchAppointmentDate');
    const matchAppointmentWeekday = pickRecruitMhFieldFromPrev<string>(row, p, 'matchAppointmentWeekday');
    const matchAppointmentAmPm = pickRecruitMhFieldFromPrev<string>(row, p, 'matchAppointmentAmPm');
    const matchAppointmentTime = pickRecruitMhFieldFromPrev<string>(row, p, 'matchAppointmentTime');
    const matchAppointmentAt = pickRecruitMhFieldFromPrev<string>(row, p, 'matchAppointmentAt');
    const reviewEligible =
      (row as any).reviewEligible === true ||
      (p as any).reviewEligible === true
        ? true
        : (row as any).reviewEligible ?? (p as any).reviewEligible;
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
      ...(matchedAt != null && matchedAt !== '' ? { matchedAt } : {}),
      ...(reqAt != null && reqAt !== '' ? { errandMatchRequestedAt: reqAt } : {}),
      ...(ackAt ? { matchRegistrantAckAt: ackAt } : {}),
      ...(applicantAckAt ? { matchApplicantAckAt: applicantAckAt } : {}),
      ...(ownerScheduleAt ? { matchOwnerScheduleAt: ownerScheduleAt } : {}),
      ...(ownerReviewConfirmAt ? { matchOwnerReviewConfirmAt: ownerReviewConfirmAt } : {}),
      ...(matchCompletedAt != null && matchCompletedAt !== ''
        ? { matchCompletedAt }
        : {}),
      ...(matchAppointmentDate ? { matchAppointmentDate } : {}),
      ...(matchAppointmentWeekday ? { matchAppointmentWeekday } : {}),
      ...(matchAppointmentAmPm ? { matchAppointmentAmPm } : {}),
      ...(matchAppointmentTime ? { matchAppointmentTime } : {}),
      ...(matchAppointmentAt ? { matchAppointmentAt } : {}),
      ...(reviewEligible === true ? { reviewEligible: true } : {}),
      ...(img ? { image: img } : {}),
      ...(mergedMp ? { matchedPartner: mergedMp } : {}),
    } as T;
  }).concat(
    prev.filter((p) => {
      if (!isRecruitMatchHistoryListRow(p)) return false;
      const k = recruitMatchHistoryMergeKey(p);
      if (!k) return false;
      if (!shouldPreservePrevRecruitMhRow(p)) return false;
      return !rows.some((row) => recruitMatchHistoryMergeKey(row) === k);
    }),
  );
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
    const uid = String(
      (origin as any).authorUserId || (origin as any).userId || (origin as any).createdBy || '',
    ).trim();
    const name = [
      (origin as any).name,
      (origin as any).storeName,
      (origin as any).companyName,
      (origin as any).tradeName,
      (origin as any).authorName,
      (origin as any).ownerName,
      (origin as any).writerName,
      (origin as any).createdByName,
    ]
      .map((value) => normalizeRecruitDisplayName(value))
      .find((value) => !!value) || '';
    const snapUid = String((row as any).matchOriginAuthorUserId || '').trim();
    const snapName = String((row as any).matchOriginAuthorName || '').trim();
    const originCategory = resolveGujikOriginCategory(origin, row);
    const listingSnap: Record<string, unknown> = {};
    for (const key of RECRUIT_ORIGIN_LISTING_SNAPSHOT_KEYS) {
      const ov = (origin as any)[key];
      if (ov != null && String(ov).trim() !== '') listingSnap[key] = ov;
    }
    if (originCategory) listingSnap.matchOriginCategory = originCategory;
    const snapUidOk = snapUid === uid && snapName === name;
    const snapListingOk =
      !originCategory ||
      String((row as any).matchOriginCategory || '').trim() === originCategory;
    if (snapUidOk && snapListingOk && Object.keys(listingSnap).length === 0) return row;
    if (!uid && !name && Object.keys(listingSnap).length === 0) return row;
    return {
      ...row,
      ...listingSnap,
      ...(uid ? { matchOriginAuthorUserId: uid } : {}),
      ...(name ? { matchOriginAuthorName: name } : {}),
    } as T;
  });
}

/** 로컬 items 에 구직 MH 1건 upsert(동일 원글+신청자 키 제거 후 prepend) */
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

/** 구직 원글 id 에 연결된 매칭내역(MH) 행 — 목록 state 에서 조회 */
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

/**
 * 매칭내역 탭·PC/모바일 공통 정렬 — 최신 matchedAt 우선, 동일 시 originId·id.
 */
export function sortRecruitMatchHistoryRowsForViewer<T extends Record<string, unknown>>(
  rows: readonly T[],
): T[] {
  const mhs: T[] = [];
  const rest: T[] = [];
  for (const row of rows) {
    if (isRecruitMatchHistoryListRow(row)) mhs.push(row);
    else rest.push(row);
  }
  mhs.sort((a, b) => {
    const ta = Number((a as any).matchedAt || (a as any).updatedAt || 0);
    const tb = Number((b as any).matchedAt || (b as any).updatedAt || 0);
    if (tb !== ta) return tb - ta;
    const oa = String((a as any).matchOriginId || '');
    const ob = String((b as any).matchOriginId || '');
    if (oa !== ob) return oa.localeCompare(ob);
    return String(getItemId(a)).localeCompare(String(getItemId(b)));
  });
  return [...mhs, ...rest];
}
