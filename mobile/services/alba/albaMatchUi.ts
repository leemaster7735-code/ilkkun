/**
 * 아르바이트 전용 UI·가시성 로직 — 4메뉴 공통은 albaMhRows/albaMatchHelpers.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  isRecruitCorpMatchApplicant,
  resolveRecruitApplicantPortraitUrl,
} from './albaApplicantPortrait';
import { ALBA_STATUS } from './albaUiCanonical';
import { memberSignupAddressFromProfile } from './albaListingAddresses';
import { loadMemberProfile } from './albaPlatform';
import {
  ALBA_MH_OWNER_SUFFIX,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
  normRecruitLoginId,
  resolveRecruitMhApplicantSnapshot,
  resolveRecruitOriginListingSnapshot,
} from './albaMhRows';
import { formatAlbaListingAddressSidoSigungu } from './albaListingAddresses';

export type AlbaMatchParticipantViewer = {
  userName: string;
  authUserId?: string;
  userRole?: string | null;
};

export function resolveAlbaMatchViewerParticipantRole(
  mhRow: Record<string, unknown>,
  itemsOrMap: Array<Record<string, unknown>> | Map<string, Record<string, unknown>>,
  viewer: AlbaMatchParticipantViewer,
): { isApplicant: boolean; isOwner: boolean } {
  const rowApplicant = isRecruitMatchHistoryApplicant(mhRow, viewer);
  const rowOwner = isRecruitMatchHistoryOriginOwner(mhRow, itemsOrMap, viewer);
  const ur = String(viewer.userRole || '').trim().toUpperCase();

  if (ur === 'EMPLOYER') {
    return { isApplicant: false, isOwner: true };
  }
  if (ur === 'WORKER') {
    return { isApplicant: true, isOwner: false };
  }

  if (rowApplicant) return { isApplicant: true, isOwner: false };
  if (rowOwner) return { isApplicant: false, isOwner: true };
  return { isApplicant: false, isOwner: false };
}

export function buildAlbaOriginListingCardForMatchDetail(
  mhRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
  opts?: { matchFullyComplete?: boolean },
): Record<string, unknown> {
  const origin = resolveRecruitOriginListingSnapshot(mhRow, originRow);
  const rc = Math.max(1, Number((origin as any).recruitCurrent ?? (mhRow as any).recruitCurrent) || 0);
  return {
    ...origin,
    type: 'posting',
    status: ALBA_STATUS.ORIGIN_MATCHING,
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

export function buildAlbaOwnerMatchDetailListingCard(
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
    ? formatAlbaListingAddressSidoSigungu({ address: signupAddr })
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
    status: ALBA_STATUS.ORIGIN_MATCHING,
    recruitCurrent: rc,
    isMatching: true,
    matchDetailApplicantHeader: true,
    matchDetailFrozenMatching: opts?.matchFullyComplete === true,
  };
}
