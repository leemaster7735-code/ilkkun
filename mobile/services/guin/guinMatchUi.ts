/**
 * 구인 전용 UI·가시성 로직 — 4메뉴 공통은 guinSlots/guinMhRows.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import {
  isRecruitCorpMatchApplicant,
  resolveRecruitApplicantPortraitUrl,
} from './guinApplicantPortrait';
import { GUIN_STATUS } from './guinUiCanonical';
import { formatGuinListingAddressSidoSigungu } from './guinListingAddresses';
import { loadMemberProfile } from './guinPlatform';
import {
  GUIN_MH_OWNER_SUFFIX,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryListRow,
  isRecruitMatchHistoryOriginOwner,
  normRecruitLoginId,
  resolveRecruitMhApplicantSnapshot,
  resolveRecruitOriginCategory,
  resolveRecruitOriginListingSnapshot,
} from './guinMhRows';

export type GuinMatchParticipantViewer = {
  userName: string;
  authUserId?: string;
  userRole?: string | null;
};

export function resolveGuinMatchViewerParticipantRole(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: GuinMatchParticipantViewer,
): { isApplicant: boolean; isOwner: boolean } {
  const uid = normRecruitLoginId(viewer.authUserId);
  const rowId = String(getItemId(mhRow) || '').trim();
  const viewerIdOnRow = normRecruitLoginId((mhRow as { mhViewerUserId?: string }).mhViewerUserId);
  const rowRole = String((mhRow as { mhViewerRole?: string }).mhViewerRole || '')
    .trim()
    .toLowerCase();

  if (viewerIdOnRow && uid && viewerIdOnRow === uid) {
    if (rowRole === 'registrant' || rowId.endsWith(GUIN_MH_OWNER_SUFFIX)) {
      return { isApplicant: false, isOwner: true };
    }
    if (rowRole === 'applicant') {
      return { isApplicant: true, isOwner: false };
    }
  }

  const rowOwner = isRecruitMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer);
  const rowApplicant = isRecruitMatchHistoryApplicant(mhRow, viewer);
  if (rowOwner) return { isApplicant: false, isOwner: true };
  if (rowApplicant) return { isApplicant: true, isOwner: false };

  const ur = String(viewer.userRole || '').trim().toUpperCase();
  if (ur === 'EMPLOYER') return { isApplicant: false, isOwner: true };
  if (ur === 'WORKER') return { isApplicant: true, isOwner: false };

  if (rowId.endsWith(GUIN_MH_OWNER_SUFFIX)) {
    return { isApplicant: false, isOwner: true };
  }
  return { isApplicant: false, isOwner: false };
}

export function shouldShowRecruitMatchHistoryRow(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: { userName: string; authUserId?: string; userRole?: string },
): boolean {
  const role = String(viewer.userRole || '').trim().toLowerCase();
  if (role === 'admin' || role === 'super_admin') return true;
  if (!isRecruitMatchHistoryListRow(mhRow)) return true;

  const scopedFlag = (mhRow as any).mhViewerScoped;
  const isScoped =
    scopedFlag === true ||
    String(scopedFlag ?? '')
      .trim()
      .toLowerCase() === 'true';

  if (isScoped) {
    const viewerId = normRecruitLoginId((mhRow as any).mhViewerUserId);
    const me = normRecruitLoginId(viewer.authUserId);
    const rowId = String(getItemId(mhRow) || '').trim();
    const rowRole = String((mhRow as any).mhViewerRole || '')
      .trim()
      .toLowerCase();
    const authorUid = normRecruitLoginId((mhRow as any).matchOriginAuthorUserId);
    const reqUid = normRecruitLoginId((mhRow as any).matchRequesterUserId);
    const isOwnerRow = rowRole === 'registrant' || rowId.endsWith(GUIN_MH_OWNER_SUFFIX);

    if (viewerId && me && viewerId === me) return true;
    if (me) {
      if (isOwnerRow && authorUid && authorUid === me) return true;
      if (!isOwnerRow && reqUid && reqUid === me) return true;
      /** __own 행이 아직 없어도 원글 등록자는 신청자 scoped 행을 볼 수 있다 */
      if (authorUid && authorUid === me) return true;
    }
    return false;
  }

  const uid = normRecruitLoginId(viewer.authUserId);
  if (uid) {
    const authorUid = normRecruitLoginId(
      (mhRow as any).matchOriginAuthorUserId ||
        (mhRow as any).authorUserId ||
        (mhRow as any).userId ||
        (mhRow as any).createdBy,
    );
    const reqUid = normRecruitLoginId((mhRow as any).matchRequesterUserId);
    if (authorUid && authorUid === uid) return true;
    if (reqUid && reqUid === uid) return true;
  }

  if (isRecruitMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer)) return true;
  if (isRecruitMatchHistoryApplicant(mhRow, viewer)) return true;

  if (import.meta.env.DEV) {
    console.warn(
      `[매칭내역 디버그] 누락: shouldShowRecruitMatchHistoryRow 통과 실패 (id: ${getItemId(mhRow)})`,
    );
  }
  return false;
}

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

export function buildGuinOriginListingCardForMatchDetail(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
  opts?: { matchFullyComplete?: boolean },
): Record<string, unknown> {
  const origin = resolveRecruitOriginListingSnapshot(mhRow, originRow);
  const rc = Math.max(1, Number((origin as any).recruitCurrent ?? (mhRow as any).recruitCurrent) || 0);
  return {
    ...origin,
    type: 'posting',
    status: GUIN_STATUS.ORIGIN_MATCHING,
    recruitCurrent: rc,
    isMatching: true,
    matchDetailFrozenMatching: opts?.matchFullyComplete === true,
  };
}

function pickRecruitMhStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

export function buildGuinOwnerMatchDetailListingCard(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
  opts?: { matchFullyComplete?: boolean; allItems?: ReadonlyArray<Record<string, unknown>> },
): Record<string, unknown> {
  const listing = resolveRecruitOriginListingSnapshot(mhRow, originRow);
  const snap = resolveRecruitMhApplicantSnapshot(mhRow, opts?.allItems);
  const reqUid = pickRecruitMhStr(
    (snap as any).matchRequesterUserId,
    (snap as any).matchedPartner?.userId,
  );
  const reqName = pickRecruitMhStr(
    (snap as any).matchRequesterName,
    (snap as any).matchedPartner?.name,
    '신청자',
  );
  const prof = reqUid ? loadMemberProfile(reqUid) : null;
  const portrait = resolveRecruitApplicantPortraitUrl(snap, originRow);
  const memberNo = pickRecruitMhStr(
    (snap as any).matchRequesterMemberNo,
    (snap as any).memberNo,
    reqUid,
  );
  const signupAddr = pickRecruitMhStr(
    (snap as any).matchRequesterSignupAddress,
    (prof as { address?: string } | null)?.address,
    [(prof as { addressMain?: string } | null)?.addressMain, (prof as { detailAddress?: string } | null)?.detailAddress]
      .filter(Boolean)
      .join(' '),
  );
  const regionLine = signupAddr
    ? formatGuinListingAddressSidoSigungu({ address: signupAddr })
    : '';
  const rc = Math.max(1, Number((listing as any).recruitCurrent ?? (mhRow as any).recruitCurrent) || 0);

  return {
    ...listing,
    type: 'seeker',
    authorAccountType: 'personal',
    name: reqName,
    image: portrait,
    memberNo,
    matchRequesterMemberNo: memberNo,
    matchRequesterUserId: reqUid,
    authorUserId: reqUid,
    rating: (prof as { rating?: number; averageRating?: number } | null)?.rating ??
      (prof as { averageRating?: number } | null)?.averageRating,
    averageRating: (prof as { averageRating?: number } | null)?.averageRating,
    authorRating: (prof as { authorRating?: number } | null)?.authorRating,
    address: signupAddr || (listing as any).address,
    addressListSummary: regionLine || (listing as any).addressListSummary,
    listingReceiptNo: (listing as any).listingReceiptNo,
    status: GUIN_STATUS.ORIGIN_MATCHING,
    recruitCurrent: rc,
    isMatching: true,
    matchDetailApplicantHeader: true,
    matchDetailFrozenMatching: opts?.matchFullyComplete === true,
  };
}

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
    category: resolveRecruitOriginCategory(origin, mhRow),
    employmentType: (mhRow as any).employmentType ?? (origin as any).employmentType,
    nationality: (mhRow as any).nationality ?? (origin as any).nationality,
    address: (mhRow as any).address ?? (origin as any).address,
    comment: (mhRow as any).comment ?? (origin as any).comment,
    matchRequesterName: reqName,
    matchRequesterUserId: (mhRow as any).matchRequesterUserId,
    memberNo: (mhRow as any).memberNo ?? (mhRow as any).matchRequesterMemberNo,
  };
}
