/**
 * 아르바이트 MH 행 보조 — albaMatchHelpers SSOT 위에 추가 식별자/동기화 유틸.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { isRecruitMatchPendingStatus } from './albaUiCanonical';
import { ALBA_STATUS } from './albaUiCanonical';
import {
  isRecruitMatchHistoryListRow,
  isRecruitMatchLostToOther,
  albaMatchHistoryMergeKey,
  resolveOriginListingForRecruit,
  recruitTotalSlots,
  recruitFilledSlots,
  isRecruitListingFullyComplete,
} from './albaMatchHelpers';

export {
  findOriginListing,
  isRecruitMatchHistoryListRow,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
  isRecruitMatchLostToOther,
  mergeRecruitMhDisplaySnapshotsFromPrev,
  resolveOriginListingForRecruit,
  upsertRecruitMatchHistoryInList,
  enrichRecruitMatchHistoryOwnerSnapshots,
  buildApplicantCardItemFromMatchHistory,
  dedupeRecruitMatchHistoryRows,
  patchRecruitListingOriginsFromMatchHistory,
  shouldHideLiveRecruitListingRow,
  recruitMatchHistoryStableId,
} from './albaMatchHelpers';

export { albaMatchHistoryMergeKey as guinMatchHistoryMergeKey } from './albaMatchHelpers';

/** 등록자 mirror 행 suffix — 서버 recruitMhViewerRows 와 동일 */
export const ALBA_MH_OWNER_SUFFIX = '__own';

export function albaMhPairBaseId(id: string | number | undefined): string {
  const s = String(id || '').trim();
  if (!s) return '';
  return s.endsWith(ALBA_MH_OWNER_SUFFIX)
    ? s.slice(0, -ALBA_MH_OWNER_SUFFIX.length)
    : s;
}

export function albaMhOwnerRowId(baseId: string | number | undefined): string {
  const base = albaMhPairBaseId(baseId);
  return base ? `${base}${ALBA_MH_OWNER_SUFFIX}` : '';
}

/** 신청자 base + 등록자 __own — 취소·로컬 blocklist 정리용 */
export function albaMhPairRowIds(id: string | number | undefined): string[] {
  const base = albaMhPairBaseId(id);
  if (!base) return [];
  const owner = albaMhOwnerRowId(base);
  return [...new Set([base, owner].filter(Boolean))];
}

/** 다른 신청자 매칭완료로 탈락한 구인 MH */
export function isRecruitMatchQuotaClosed(
  mh: Record<string, unknown> | null | undefined,
): boolean {
  if (!mh) return false;
  const st = String((mh as any).status || '').trim();
  if (
    st === ALBA_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === ALBA_STATUS.ALBA_CONFIRMED ||
    Boolean(String((mh as any).matchCompletedAt || '').trim())
  ) {
    return false;
  }
  if ((mh as any).matchQuotaClosed === true) return true;
  return st === '마감';
}

const ALBA_MH_HANDSHAKE_SYNC_KEYS = [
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
export function pickAlbaMhHandshakeSyncFields(
  src: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of ALBA_MH_HANDSHAKE_SYNC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(src, k)) {
      out[k] = src[k];
    }
  }
  return out;
}

/** MH sync 이벤트에서 현재 열린 행에 맞는 patch — 쌍 행이면 handshake 필드만 */
export function resolveAlbaMhSyncPatchForRow(
  currentRow: Record<string, unknown>,
  detail: {
    matchHistory?: Record<string, unknown>;
    ownerMatchHistory?: Record<string, unknown>;
  },
): Record<string, unknown> | null {
  const curId = String(getItemId(currentRow) || '').trim();
  if (!curId) return null;
  const curBase = albaMhPairBaseId(curId);

  const tryRow = (incoming: Record<string, unknown> | undefined): Record<string, unknown> | null => {
    if (!incoming || typeof incoming !== 'object') return null;
    const incomingId = String(getItemId(incoming) || '').trim();
    if (incomingId === curId) return { ...incoming };
    if (curBase && incomingId && albaMhPairBaseId(incomingId) === curBase) {
      return pickAlbaMhHandshakeSyncFields(incoming);
    }
    return null;
  };

  return tryRow(detail.ownerMatchHistory) ?? tryRow(detail.matchHistory);
}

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

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function resolveAlbaOriginCategory(
  originRow: Record<string, unknown> | null | undefined,
  mhRow?: Record<string, unknown> | null,
): string {
  const fromSnap = String((mhRow as any)?.matchOriginCategory ?? '').trim();
  if (fromSnap && fromSnap !== '아르바이트') return fromSnap;
  const fromOrigin = String((originRow as any)?.category ?? '').trim();
  if (originRow && fromOrigin && fromOrigin !== '아르바이트') return fromOrigin;
  if (originRow && fromOrigin) return fromOrigin;
  if (!mhRow) return fromOrigin;
  const fromMh = String((mhRow as any).category ?? '').trim();
  if (String((mhRow as any).type || '').trim() === 'posting' && fromMh && fromMh !== '아르바이트') {
    return fromMh;
  }
  return fromOrigin || fromMh;
}

/** 매칭 상세·지도 — 아르바이트 등록 원글 필드 SSOT (원글 없으면 MH 스냅샷) */
export function resolveRecruitOriginListingSnapshot(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const o = originRow && typeof originRow === 'object' ? originRow : null;
  if (!o) {
    return {
      ...mhRow,
      type: 'posting',
      category: resolveAlbaOriginCategory(null, mhRow),
    };
  }
  const snap: Record<string, unknown> = { ...mhRow, ...o, type: 'posting' };
  for (const key of RECRUIT_ORIGIN_LISTING_SNAPSHOT_KEYS) {
    const ov = (o as any)[key];
    if (ov != null && String(ov).trim() !== '') snap[key] = ov;
  }
  snap.category = resolveAlbaOriginCategory(o, mhRow);
  return snap;
}

/** MH 쌍(base/__own)에서 신청자 식별 필드 보강 — 등록자 mirror 행 채팅·표시용 */
export function resolveAlbaMhApplicantSnapshot(
  mhRow: Record<string, unknown> | null | undefined,
  allItems?: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown> {
  if (!mhRow || typeof mhRow !== 'object') return {};
  const reqUid = pickStr(
    (mhRow as any).matchRequesterUserId,
    (mhRow as any).matchedPartner?.userId,
    (mhRow as any).applicantId,
  );
  if (reqUid) return mhRow;
  const baseId = albaMhPairBaseId(getItemId(mhRow));
  if (!baseId || !allItems?.length) return mhRow;
  const base = allItems.find((r) => String(getItemId(r)).trim() === baseId);
  if (!base) return mhRow;
  return {
    ...base,
    ...mhRow,
    matchRequesterUserId:
      pickStr(
        (mhRow as any).matchRequesterUserId,
        (base as any).matchRequesterUserId,
        (base as any).matchedPartner?.userId,
      ) || (mhRow as any).matchRequesterUserId,
    matchRequesterName:
      pickStr(
        (mhRow as any).matchRequesterName,
        (base as any).matchRequesterName,
        (base as any).matchedPartner?.name,
      ) || (mhRow as any).matchRequesterName,
    matchRequesterMemberNo:
      pickStr(
        (mhRow as any).matchRequesterMemberNo,
        (base as any).matchRequesterMemberNo,
        (base as any).memberNo,
      ) || (mhRow as any).matchRequesterMemberNo,
    matchRequesterSignupAddress:
      pickStr(
        (mhRow as any).matchRequesterSignupAddress,
        (base as any).matchRequesterSignupAddress,
      ) || (mhRow as any).matchRequesterSignupAddress,
  };
}

/** @deprecated use resolveAlbaMhApplicantSnapshot */
export const resolveRecruitMhApplicantSnapshot = resolveAlbaMhApplicantSnapshot;

export function normRecruitLoginId(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function isPostingListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'posting';
}

/** 매칭내역 탭·PC/모바일 공통 정렬 — 최신 matchedAt 우선, 동일 시 originId·id. */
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

export function shouldHideLiveAlbaListingRow(
  item: Record<string, unknown>,
  opts: { userName: string; authUserId?: string },
): boolean {
  if (isPostingListingRow(item) && recruitTotalSlots(item) > 1) {
    return isRecruitListingFullyComplete(item);
  }
  if (isRecruitListingFullyComplete(item)) return true;
  const st = String((item as any).status || '').trim();
  if (st !== '매칭완료') return false;
  const uid = normRecruitLoginId(opts.authUserId);
  const authorUid = normRecruitLoginId(
    (item as any).authorUserId || (item as any).userId || (item as any).createdBy,
  );
  if (uid && authorUid && uid === authorUid) return false;
  const uname = String(opts.userName || '').replace(/\(테스트\)/g, '').replace(/개인회원|기업회원/g, '').trim();
  const authorName = String((item as any).name || (item as any).authorName || '').trim();
  if (uname && authorName && uname === authorName) return false;
  return true;
}
