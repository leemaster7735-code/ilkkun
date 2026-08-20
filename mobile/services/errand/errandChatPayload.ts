/**
 * 심부름 매칭 채팅 payload — guinChatPayload 미사용.
 */
import { ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { UserRole } from '../../types';
import { registrantMemberNoRaw } from '../../components/mobile/utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  loadMemberProfile,
  resolveMemberRepImageUrl,
} from './errandPlatform';
import {
  isErrandMatchHistoryApplicant,
  isErrandMatchHistoryOriginOwner,
} from './errandMatchHelpers';
import {
  ensureJobMatchTradeRoom,
  isErrandMatchTradeRoom,
  tradeRoomKey,
  type TradeRoomMeta,
} from './errandChatStore';
import {
  resolveJobMatchApplicantImageUrl,
  resolveJobMatchRegistrantImageUrl,
} from '../chat/tradeRoomRepImage';
import type { ErrandChatCounterpartProfile, ErrandChatOpenPayload } from './errandChatTypes';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

const ERRAND_PAGE_TITLE = ERRAND_SUBPAGE_OR_LIST_CONTEXT;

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
    category: ERRAND_PAGE_TITLE,
    name: pickStr(
      matchRow.matchOriginAuthorName,
      matchRow.name,
      matchRow.storeName,
      matchRow.businessName,
    ),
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
}): ErrandChatCounterpartProfile {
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
      category: pickStr(src.category, targetJob.category) || ERRAND_PAGE_TITLE,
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
    displayName: pickStr(src.storeName, src.businessName, src.name) || ERRAND_PAGE_TITLE,
    memberLine: formatCompanyMemberNoDisplay(registrantMemberNoRaw(src)),
    category: pickStr(src.category) || ERRAND_PAGE_TITLE,
    statusLabel: '매칭중',
    imageUrl:
      resolveMemberRepImageUrl(posterUid, UserRole.EMPLOYER) || pickStr(src.image) || undefined,
    accountTypeLabel: '기업회원',
  };
}

function buildMatchChatSelfProfile(params: {
  userName: string;
  authUserId?: string;
  userRole?: string;
}): ErrandChatCounterpartProfile {
  const uid = pickStr(params.authUserId);
  const prof = uid ? loadMemberProfile(uid) : null;
  const isCorp = String(params.userRole || prof?.accountType || '')
    .toUpperCase()
    .includes('EMPLOY');
  const displayName = pickStr(prof?.storeName, prof?.businessName, prof?.name, params.userName);
  return {
    displayName: displayName || '나',
    memberLine: isCorp
      ? formatCompanyMemberNoDisplay(pickStr(prof?.memberNo, uid))
      : formatPersonalMemberNoDisplay(pickStr(prof?.memberNo, uid)),
    statusLabel: '본인',
    imageUrl:
      resolveMemberRepImageUrl(uid, isCorp ? UserRole.EMPLOYER : UserRole.WORKER) ||
      pickStr(prof?.profileImage, prof?.image) ||
      undefined,
    accountTypeLabel: isCorp ? '기업회원' : '개인회원',
  };
}

export function resolveErrandMatchChatBarProfiles(payload: {
  counterpartProfile: ErrandChatCounterpartProfile;
  selfProfile?: ErrandChatCounterpartProfile;
  barProfiles?: {
    registrant: ErrandChatCounterpartProfile;
    applicant: ErrandChatCounterpartProfile;
  };
  currentUser: { name: string };
}): { registrant: ErrandChatCounterpartProfile; applicant: ErrandChatCounterpartProfile } {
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

export function buildErrandChatOpenPayloadFromTradeRoom(params: {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): ErrandChatOpenPayload | null {
  const { meta, userName, authUserId, userRole } = params;
  if (!isErrandMatchTradeRoom(meta)) return null;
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
    matchListContextTitle: ERRAND_PAGE_TITLE,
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
    pageHeading: '심부름 매칭 채팅',
    skipEnsureOnMount: true,
  };
}

export function buildErrandChatOpenPayload(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): ErrandChatOpenPayload | null {
  const { matchRow, originRow, allItems, userName, authUserId } = params;
  const viewer = { userName, authUserId };
  const isOwner = isErrandMatchHistoryOriginOwner(matchRow, allItems, viewer);
  const isApplicant = isErrandMatchHistoryApplicant(matchRow, viewer);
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
    originJob: originJob as Record<string, unknown>,
    matchListContextTitle: ERRAND_PAGE_TITLE,
    matchChatTitle: isOwner
      ? pickStr(matchRow.matchRequesterName, (matchRow.matchedPartner as { name?: string })?.name) ||
        '신청자'
      : pickStr(originJob.storeName, originJob.businessName, originJob.name) || ERRAND_PAGE_TITLE,
    sendDisplayPrefix: sendPx || userName,
    jobMatchTradeRoomKey,
    requesterUserIdForTrade,
    roomId: jobMatchTradeRoomKey,
    currentUser: { id: myUid || 'user_unknown', name: userName },
    counterpartProfile: buildMatchChatCounterpartProfile({
      targetJob: matchRow,
      originJob: originRow,
      isOwner,
    }),
    selfProfile: buildMatchChatSelfProfile({
      userName,
      authUserId,
      userRole: params.userRole,
    }),
    pageHeading: '심부름 매칭 채팅',
  };
}

export function ensureErrandMatchTradeRoomFromPayload(payload: ErrandChatOpenPayload): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) {
    return;
  }
  ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: ERRAND_PAGE_TITLE,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      pickStr(payload.targetJob?.matchRequesterName, payload.currentUser.name) || '신청자',
  });
}
