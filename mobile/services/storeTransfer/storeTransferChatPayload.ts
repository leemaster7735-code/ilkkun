/**
 * 부동산 매칭 채팅 payload — guin/errand 미사용.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { registrantMemberNoRaw } from '../../components/mobile/utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  loadMemberProfile,
  resolveMemberRepImageUrl,
} from './storeTransferPlatform';
import {
  isStoreTransferMatchHistoryApplicant,
  isStoreTransferMatchHistoryOriginOwner,
} from './storeTransferMatchHelpers';
import {
  ensureJobMatchTradeRoom,
  isStoreTransferMatchTradeRoom,
  tradeRoomKey,
  type TradeRoomMeta,
} from './storeTransferChatStore';
import {
  resolveJobMatchApplicantImageUrl,
  resolveJobMatchRegistrantImageUrl,
} from '../chat/tradeRoomRepImage';
import type {
  StoreTransferChatCounterpartProfile,
  StoreTransferChatOpenPayload,
} from './storeTransferChatTypes';

const STORE_PAGE_TITLE = '부동산';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function resolveMatchChatListingId(
  matchRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null,
): string | number | undefined {
  const fromOrigin = originRow ? getItemId(originRow) : undefined;
  if (fromOrigin != null && fromOrigin !== '') return fromOrigin;
  const originId = String((matchRow as { matchOriginId?: unknown }).matchOriginId || '').trim();
  if (originId) return originId;
  return getItemId(matchRow);
}

function resolveMatchRequesterUserId(
  matchRow: Record<string, unknown>,
  authUserId: string | undefined,
  isApplicant: boolean,
): string {
  return pickStr(
    matchRow.matchRequesterUserId,
    (matchRow.matchedPartner as { userId?: string } | undefined)?.userId,
    (matchRow as { applicantId?: string }).applicantId,
    isApplicant ? authUserId : '',
  );
}

function resolveMatchChatOriginJob(
  matchRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null,
): Record<string, unknown> {
  if (originRow) return originRow;
  const originId = String((matchRow as { matchOriginId?: unknown }).matchOriginId || '').trim();
  if (!originId) return matchRow;
  return {
    id: originId,
    type: 'posting',
    category: STORE_PAGE_TITLE,
    name: pickStr(matchRow.matchOriginAuthorName, matchRow.name, matchRow.storeName, matchRow.businessName),
    storeName: matchRow.storeName,
    businessName: matchRow.businessName,
    address: matchRow.address,
    image: matchRow.image,
    authorUserId: pickStr(matchRow.matchOriginAuthorUserId, matchRow.authorUserId),
    userId: pickStr(matchRow.matchOriginAuthorUserId, matchRow.authorUserId),
  };
}

function buildMatchChatCounterpartProfile(params: {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  isOwner: boolean;
}): StoreTransferChatCounterpartProfile {
  const { targetJob, originJob, isOwner } = params;
  const src = originJob || targetJob;
  if (isOwner && targetJob.isMatchHistory) {
    const reqName = pickStr(targetJob.matchRequesterName, (targetJob.matchedPartner as { name?: string })?.name);
    const reqUid = pickStr(targetJob.matchRequesterUserId);
    const reqProf = reqUid ? loadMemberProfile(reqUid) : null;
    return {
      displayName: reqName || '신청자',
      memberLine: formatPersonalMemberNoDisplay(
        pickStr(targetJob.matchRequesterMemberNo, targetJob.matchRequesterUserId) || undefined,
      ),
      category: pickStr(src.category, targetJob.category) || STORE_PAGE_TITLE,
      statusLabel: '매칭중',
      imageUrl:
        pickStr(
          reqProf?.profileImage,
          reqProf?.image,
          (reqProf?.images as { profile?: string })?.profile,
          (targetJob.matchedPartner as { image?: string })?.image,
        ) || undefined,
      accountTypeLabel: '개인회원',
    };
  }
  const posterUid = pickStr((src as { authorUserId?: string }).authorUserId, (src as { userId?: string }).userId);
  return {
    displayName: pickStr(src.storeName, src.businessName, src.name) || STORE_PAGE_TITLE,
    memberLine: formatCompanyMemberNoDisplay(registrantMemberNoRaw(src, posterUid) || undefined),
    category: pickStr(src.category) || STORE_PAGE_TITLE,
    statusLabel: '등록자',
    imageUrl: resolveMemberRepImageUrl(posterUid, src) || undefined,
    accountTypeLabel: '기업회원',
  };
}

function buildMatchChatSelfProfile(params: {
  userName: string;
  authUserId?: string;
  userRole?: string;
}): StoreTransferChatCounterpartProfile {
  const uid = pickStr(params.authUserId);
  const prof = uid ? loadMemberProfile(uid) : null;
  const isCompany = String(params.userRole || prof?.memberType || '').includes('기업');
  return {
    displayName: pickStr(prof?.storeName, prof?.businessName, prof?.name, params.userName) || '나',
    memberLine: isCompany
      ? formatCompanyMemberNoDisplay(registrantMemberNoRaw(prof, uid) || undefined)
      : formatPersonalMemberNoDisplay(uid || undefined),
    statusLabel: '본인',
    imageUrl: resolveMemberRepImageUrl(uid, prof) || undefined,
    accountTypeLabel: isCompany ? '기업회원' : '개인회원',
  };
}

export function resolveStoreTransferMatchChatBarProfiles(payload: {
  counterpartProfile: StoreTransferChatCounterpartProfile;
  selfProfile?: StoreTransferChatCounterpartProfile;
  barProfiles?: {
    registrant: StoreTransferChatCounterpartProfile;
    applicant: StoreTransferChatCounterpartProfile;
  };
  currentUser: { name: string };
}): { registrant: StoreTransferChatCounterpartProfile; applicant: StoreTransferChatCounterpartProfile } {
  const { counterpartProfile, selfProfile, barProfiles, currentUser } = payload;
  const registrant =
    barProfiles?.registrant ||
    (selfProfile?.accountTypeLabel?.includes('기업') ? selfProfile : counterpartProfile);
  const applicant =
    barProfiles?.applicant ||
    (selfProfile?.accountTypeLabel?.includes('기업')
      ? counterpartProfile
      : selfProfile || {
          displayName: currentUser.name || '나',
          statusLabel: '본인',
          accountTypeLabel: '개인회원',
        });
  return { registrant, applicant };
}

export function buildStoreTransferChatOpenPayloadFromTradeRoom(params: {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): StoreTransferChatOpenPayload | null {
  const { meta, userName, authUserId, userRole } = params;
  if (!isStoreTransferMatchTradeRoom(meta)) return null;
  const myUid = pickStr(authUserId);
  const prof = myUid ? loadMemberProfile(myUid) : null;
  const isBuyer = meta.buyerUserId === myUid;
  const sendPx = isBuyer
    ? pickStr(userName, prof?.name)
    : pickStr(prof?.storeName, prof?.businessName, prof?.name, userName);
  const registrantPhoto = resolveJobMatchRegistrantImageUrl(meta);
  const applicantPhoto = resolveJobMatchApplicantImageUrl(meta);

  return {
    targetJob: { isMatchHistory: true, matchOriginId: meta.listingId },
    originJob: null,
    matchListContextTitle: STORE_PAGE_TITLE,
    matchChatTitle: isBuyer ? meta.sellerDisplayName : meta.buyerDisplayName,
    sendDisplayPrefix: sendPx || userName,
    jobMatchTradeRoomKey: meta.roomKey,
    requesterUserIdForTrade: meta.buyerUserId,
    roomId: meta.roomKey,
    currentUser: { id: myUid || 'user_unknown', name: userName },
    counterpartProfile: isBuyer
      ? {
          displayName: meta.sellerDisplayName,
          imageUrl: registrantPhoto || undefined,
          accountTypeLabel: '기업회원',
        }
      : {
          displayName: meta.buyerDisplayName,
          imageUrl: applicantPhoto || undefined,
          accountTypeLabel: '개인회원',
        },
    selfProfile: buildMatchChatSelfProfile({ userName, authUserId, userRole }),
    barProfiles: {
      registrant: { displayName: meta.sellerDisplayName, imageUrl: registrantPhoto || undefined },
      applicant: { displayName: meta.buyerDisplayName, imageUrl: applicantPhoto || undefined },
    },
    pageHeading: '부동산 매칭 채팅',
    skipEnsureOnMount: true,
  };
}

export function buildStoreTransferChatOpenPayload(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): StoreTransferChatOpenPayload | null {
  const { matchRow, originRow, allItems, userName, authUserId } = params;
  const viewer = { userName, authUserId };
  const isOwner = isStoreTransferMatchHistoryOriginOwner(matchRow, allItems, viewer);
  const isApplicant = isStoreTransferMatchHistoryApplicant(matchRow, viewer);
  if (!isOwner && !isApplicant) return null;

  const originJob = resolveMatchChatOriginJob(matchRow, originRow);
  const listingId = resolveMatchChatListingId(matchRow, originRow);
  const requesterUserIdForTrade = resolveMatchRequesterUserId(matchRow, authUserId, isApplicant);
  if (listingId == null || listingId === '' || !requesterUserIdForTrade) return null;

  const jobMatchTradeRoomKey = tradeRoomKey(listingId, requesterUserIdForTrade);
  const myUid = pickStr(authUserId);
  const prof = myUid ? loadMemberProfile(myUid) : null;
  const sendPx = isOwner
    ? pickStr(prof?.storeName, prof?.businessName, prof?.name, userName)
    : pickStr(userName, prof?.name);

  return {
    targetJob: matchRow,
    originJob,
    matchListContextTitle: STORE_PAGE_TITLE,
    matchChatTitle: isOwner
      ? pickStr(matchRow.matchRequesterName, (matchRow.matchedPartner as { name?: string })?.name) || '신청자'
      : pickStr(originJob.storeName, originJob.businessName, originJob.name) || STORE_PAGE_TITLE,
    sendDisplayPrefix: sendPx || userName,
    jobMatchTradeRoomKey,
    requesterUserIdForTrade,
    roomId: jobMatchTradeRoomKey,
    currentUser: { id: myUid || 'user_unknown', name: userName },
    counterpartProfile: buildMatchChatCounterpartProfile({ targetJob: matchRow, originJob: originRow, isOwner }),
    selfProfile: buildMatchChatSelfProfile({ userName, authUserId, userRole: params.userRole }),
    pageHeading: '부동산 매칭 채팅',
  };
}

export function ensureStoreTransferMatchTradeRoomFromPayload(payload: StoreTransferChatOpenPayload): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) return;
  ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: STORE_PAGE_TITLE,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      pickStr(payload.targetJob?.matchRequesterName, payload.currentUser.name) || '신청자',
  });
}
