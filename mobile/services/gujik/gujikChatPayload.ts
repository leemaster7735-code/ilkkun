/**
 * 구직 매칭 채팅 payload — recruitMatchChatPayload 와 분리.
 */
import {
  resolveMemberRepImageUrl,
} from './gujikPlatform';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { UserRole } from '../../types';
import { registrantMemberNoRaw } from '../../components/mobile/utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  loadMemberProfile,
} from './gujikPlatform';
import { SEEKER_STATUS } from './gujikUiCanonical';
import { resolveRecruitApplicantPortraitUrl } from './gujikApplicantPortrait';
import {
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
} from './gujikMatchHelpers';
import {
  ensureJobMatchTradeRoom,
  tradeRoomKey,
} from './gujikChatStore';
import {
  resolveJobMatchApplicantImageUrl,
  resolveJobMatchRegistrantImageUrl,
} from '../chat/tradeRoomRepImage';
import type {
  GujikChatCounterpartProfile,
  GujikChatOpenPayload,
} from './gujikChatTypes';
import type { TradeRoomMeta } from './gujikChatStore';
import { isGujikMatchTradeRoom } from './gujikChatStore';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

const SEEKER_PAGE_TITLE = '구직';

function buildMatchChatCounterpartProfile(params: {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  isOwner: boolean;
}): GujikChatCounterpartProfile {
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
      statusLabel: SEEKER_STATUS.ORIGIN_MATCHING,
      imageUrl: applicantPhoto || undefined,
      accountTypeLabel: '개인회원',
    };
  }
  if (String(src.type || '').trim() === 'seeker') {
    const seekerUid = pickStr((src as any).authorUserId, (src as any).userId);
    return {
      displayName: pickStr(src.name) || '구직자',
      memberLine: formatPersonalMemberNoDisplay(
        registrantMemberNoRaw(src) ?? (src as any).authorUserId,
      ),
      category: pickStr(src.category) || undefined,
      statusLabel: SEEKER_STATUS.ORIGIN_MATCHING,
      imageUrl:
        resolveMemberRepImageUrl(seekerUid, UserRole.WORKER) || pickStr(src.image) || undefined,
      accountTypeLabel: '개인회원',
    };
  }
  const employerUid = pickStr((src as any).authorUserId, (src as any).userId);
  return {
    displayName: pickStr(src.storeName, src.businessName, src.name) || '구직자',
    memberLine: formatCompanyMemberNoDisplay(registrantMemberNoRaw(src)),
    category: pickStr(src.category) || undefined,
    statusLabel: SEEKER_STATUS.ORIGIN_MATCHING,
    imageUrl:
      resolveMemberRepImageUrl(employerUid, UserRole.EMPLOYER) || pickStr(src.image) || undefined,
    accountTypeLabel: '기업회원',
  };
}

function buildMatchChatSelfProfile(params: {
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GujikChatCounterpartProfile {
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

function buildGujikMatchChatBarProfiles(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
}): { registrant: GujikChatCounterpartProfile; applicant: GujikChatCounterpartProfile } {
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
  counterpartProfile: GujikChatCounterpartProfile;
  selfProfile?: GujikChatCounterpartProfile;
  barProfiles?: {
    registrant: GujikChatCounterpartProfile;
    applicant: GujikChatCounterpartProfile;
  };
  currentUser: { name: string };
}): { registrant: GujikChatCounterpartProfile; applicant: GujikChatCounterpartProfile } {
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

export function buildGujikChatOpenPayloadFromTradeRoom(params: {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GujikChatOpenPayload | null {
  const { meta, userName, authUserId, userRole } = params;
  if (!isGujikMatchTradeRoom(meta)) return null;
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
    matchListContextTitle: SEEKER_PAGE_TITLE,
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
    pageHeading: '구직 매칭 채팅',
    skipEnsureOnMount: true,
  };
}

export function buildGujikChatOpenPayload(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GujikChatOpenPayload | null {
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
    matchListContextTitle: SEEKER_PAGE_TITLE,
    matchChatTitle: isOwner
      ? pickStr(matchRow.matchRequesterName, (matchRow.matchedPartner as any)?.name) || '신청자'
      : pickStr(originJob.storeName, originJob.businessName, originJob.name) || '구직',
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
    barProfiles: buildGujikMatchChatBarProfiles({ matchRow, originRow }),
    pageHeading: '구직 매칭 채팅',
  };
}

export function ensureRecruitMatchTradeRoomFromPayload(payload: GujikChatOpenPayload): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) {
    return;
  }
  ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: SEEKER_PAGE_TITLE,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      pickStr(payload.targetJob?.matchRequesterName, payload.currentUser.name) || '신청자',
  });
}
