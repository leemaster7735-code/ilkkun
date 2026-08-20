/**
 * 일당 매칭 채팅 payload — recruitMatchChatPayload 와 분리.
 */
import {
  resolveMemberRepImageUrl,
} from './dailyPlatform';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { UserRole } from '../../types';
import { registrantMemberNoRaw } from '../../components/mobile/utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  loadMemberProfile,
} from './dailyPlatform';
import { DAILY_STATUS } from './dailyUiCanonical';
import { resolveRecruitApplicantPortraitUrl } from './dailyApplicantPortrait';
import {
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
} from './dailyMatchHelpers';
import {
  ensureJobMatchTradeRoom,
  tradeRoomKey,
} from './dailyChatStore';
import {
  resolveJobMatchApplicantImageUrl,
  resolveJobMatchRegistrantImageUrl,
} from '../chat/tradeRoomRepImage';
import type {
  DailyChatCounterpartProfile,
  DailyChatOpenPayload,
} from './dailyChatTypes';
import type { TradeRoomMeta } from './dailyChatStore';
import { isDailyMatchTradeRoom } from './dailyChatStore';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

const DAILY_PAGE_TITLE = '일당';

function buildMatchChatCounterpartProfile(params: {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  isOwner: boolean;
}): DailyChatCounterpartProfile {
  const { targetJob, originJob, isOwner } = params;
  const src = originJob || targetJob;
  if (isOwner && targetJob.isMatchHistory) {
    const reqName = pickStr(targetJob.matchRequesterName, (targetJob.matchedPartner as any)?.name);
    const reqUid = pickStr(targetJob.matchRequesterUserId);
    const reqProf = reqUid ? loadMemberProfile(reqUid) : null;
    const applicantPhoto =
      resolveRecruitApplicantPortraitUrl(targetJob, originJob) ||
      pickStr(
        reqProf?.profileImage,
        reqProf?.image,
        (reqProf?.images as { profile?: string })?.profile,
        (targetJob.matchedPartner as any)?.image,
      );
    return {
      displayName: reqName || '신청자',
      memberLine: formatPersonalMemberNoDisplay(
        pickStr(targetJob.matchRequesterMemberNo, targetJob.matchRequesterUserId) || undefined,
      ),
      category: pickStr(src.category, targetJob.category) || undefined,
      statusLabel: DAILY_STATUS.ORIGIN_MATCHING,
      imageUrl: applicantPhoto || undefined,
      accountTypeLabel: '개인회원',
    };
  }
  const employerUid = pickStr((src as any).authorUserId, (src as any).userId);
  return {
    displayName: pickStr(src.storeName, src.businessName, src.name) || '일당',
    memberLine: formatCompanyMemberNoDisplay(registrantMemberNoRaw(src)),
    category: pickStr(src.category) || undefined,
    statusLabel: DAILY_STATUS.ORIGIN_MATCHING,
    imageUrl:
      resolveMemberRepImageUrl(employerUid, UserRole.EMPLOYER) || pickStr(src.image) || undefined,
    accountTypeLabel: '기업회원',
  };
}

function buildMatchChatSelfProfile(params: {
  userName: string;
  authUserId?: string;
  userRole?: string;
}): DailyChatCounterpartProfile {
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

function buildDailyMatchChatBarProfiles(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
}): { registrant: DailyChatCounterpartProfile; applicant: DailyChatCounterpartProfile } {
  const { matchRow, originRow } = params;
  const origin = (originRow || matchRow) as Record<string, unknown>;
  const registrantName = pickStr(
    origin.storeName,
    origin.businessName,
    origin.name,
    '등록자',
  );
  const registrantUid = pickStr(origin.authorUserId, (origin as any).userId);
  const registrantPhoto =
    resolveMemberRepImageUrl(registrantUid) ||
    pickStr(origin.image, origin.storeMainPhoto);
  const applicantName = pickStr(
    matchRow.matchRequesterName,
    (matchRow.matchedPartner as any)?.name,
    '신청자',
  );
  const reqUid = pickStr(matchRow.matchRequesterUserId);
  const applicantPhoto =
    resolveRecruitApplicantPortraitUrl(matchRow, origin) ||
    resolveMemberRepImageUrl(reqUid) ||
    pickStr((matchRow.matchedPartner as any)?.image);
  return {
    registrant: { displayName: registrantName, imageUrl: registrantPhoto || undefined },
    applicant: { displayName: applicantName, imageUrl: applicantPhoto || undefined },
  };
}

export function resolveMatchChatBarProfiles(payload: {
  counterpartProfile: DailyChatCounterpartProfile;
  selfProfile?: DailyChatCounterpartProfile;
  barProfiles?: {
    registrant: DailyChatCounterpartProfile;
    applicant: DailyChatCounterpartProfile;
  };
  currentUser: { name: string };
}): { registrant: DailyChatCounterpartProfile; applicant: DailyChatCounterpartProfile } {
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

export function buildDailyChatOpenPayloadFromTradeRoom(params: {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): DailyChatOpenPayload | null {
  const { meta, userName, authUserId, userRole } = params;
  if (!isDailyMatchTradeRoom(meta)) return null;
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
    matchListContextTitle: DAILY_PAGE_TITLE,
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
    pageHeading: '일당 매칭 채팅',
    skipEnsureOnMount: true,
  };
}

export function buildDailyChatOpenPayload(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): DailyChatOpenPayload | null {
  const { matchRow, originRow, allItems, userName, authUserId } = params;
  const viewer = { userName, authUserId };
  const isOwner = isRecruitMatchHistoryOriginOwner(matchRow, allItems, viewer);
  const isApplicant = isRecruitMatchHistoryApplicant(matchRow, viewer);
  if (!isOwner && !isApplicant) return null;

  const originJob = originRow || matchRow;
  const listingId = originRow ? getItemId(originRow) : getItemId(matchRow.matchOriginId || matchRow);
  const requesterUserIdForTrade = pickStr(
    matchRow.matchRequesterUserId,
    isApplicant ? authUserId : '',
  );
  if (listingId == null || !requesterUserIdForTrade) return null;

  const jobMatchTradeRoomKey = tradeRoomKey(listingId, requesterUserIdForTrade);
  const myUid = pickStr(authUserId);
  const prof = myUid ? loadMemberProfile(myUid) : null;
  const sendPx = isOwner
    ? pickStr(prof?.storeName, prof?.businessName, prof?.name, userName)
    : pickStr(userName, prof?.name);

  return {
    targetJob: matchRow,
    originJob: originJob as Record<string, unknown>,
    matchListContextTitle: DAILY_PAGE_TITLE,
    matchChatTitle: isOwner
      ? pickStr(matchRow.matchRequesterName, (matchRow.matchedPartner as any)?.name) || '신청자'
      : pickStr(originJob.storeName, originJob.businessName, originJob.name) || '일당',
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
    barProfiles: buildDailyMatchChatBarProfiles({ matchRow, originRow }),
    pageHeading: '일당 매칭 채팅',
  };
}

export function ensureRecruitMatchTradeRoomFromPayload(payload: DailyChatOpenPayload): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) {
    return;
  }
  ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: DAILY_PAGE_TITLE,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      pickStr(payload.targetJob?.matchRequesterName, payload.currentUser.name) || '신청자',
  });
}
