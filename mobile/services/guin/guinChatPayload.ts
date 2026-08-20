/**
 * 구인 매칭 채팅 payload — recruitMatchChatPayload 와 분리.
 */
import {
  resolveMemberRepImageUrl,
} from './guinPlatform';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { UserRole } from '../../types';
import { registrantMemberNoRaw } from '../../components/mobile/utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoDisplay,
  loadMemberProfile,
} from './guinPlatform';
import { GUIN_STATUS } from './guinUiCanonical';
import { resolveRecruitApplicantPortraitUrl } from './guinApplicantPortrait';
import {
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
  resolveRecruitMhApplicantSnapshot,
} from './guinMhRows';
import {
  closeJobMatchTradeRoom,
  ensureJobMatchTradeRoom,
  isGuinMatchTradeRoom,
  tradeRoomKey,
  type TradeRoomMeta,
} from './guinChatStore';
import {
  resolveJobMatchApplicantImageUrl,
  resolveJobMatchRegistrantImageUrl,
} from '../chat/tradeRoomRepImage';
import type {
  GuinChatCounterpartProfile,
  GuinChatOpenPayload,
} from './guinChatTypes';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

const GUIN_PAGE_TITLE = '구인';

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
    storeMainPhoto: matchRow.storeMainPhoto,
    authorUserId: pickStr(matchRow.matchOriginAuthorUserId, matchRow.authorUserId),
    userId: pickStr(matchRow.matchOriginAuthorUserId, matchRow.authorUserId),
  };
}

function buildMatchChatCounterpartProfile(params: {
  targetJob: Record<string, unknown>;
  originJob: Record<string, unknown> | null;
  isOwner: boolean;
}): GuinChatCounterpartProfile {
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
      statusLabel: GUIN_STATUS.ORIGIN_MATCHING,
      imageUrl: applicantPhoto || undefined,
      accountTypeLabel: '개인회원',
    };
  }
  const employerUid = pickStr((src as any).authorUserId, (src as any).userId);
  return {
    displayName: pickStr(src.storeName, src.businessName, src.name) || '구인',
    memberLine: formatCompanyMemberNoDisplay(registrantMemberNoRaw(src)),
    category: pickStr(src.category) || undefined,
    statusLabel: GUIN_STATUS.ORIGIN_MATCHING,
    imageUrl:
      resolveMemberRepImageUrl(employerUid, UserRole.EMPLOYER) || pickStr(src.image) || undefined,
    accountTypeLabel: '기업회원',
  };
}

function buildMatchChatSelfProfile(params: {
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GuinChatCounterpartProfile {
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

function buildGuinMatchChatBarProfiles(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
}): { registrant: GuinChatCounterpartProfile; applicant: GuinChatCounterpartProfile } {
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
  counterpartProfile: GuinChatCounterpartProfile;
  selfProfile?: GuinChatCounterpartProfile;
  barProfiles?: {
    registrant: GuinChatCounterpartProfile;
    applicant: GuinChatCounterpartProfile;
  };
  currentUser: { name: string };
}): { registrant: GuinChatCounterpartProfile; applicant: GuinChatCounterpartProfile } {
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

export function buildGuinChatOpenPayloadFromTradeRoom(params: {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GuinChatOpenPayload | null {
  const { meta, userName, authUserId, userRole } = params;
  if (!isGuinMatchTradeRoom(meta)) return null;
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
    matchListContextTitle: GUIN_PAGE_TITLE,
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
    pageHeading: '구인 매칭 채팅',
    skipEnsureOnMount: true,
  };
}

function mergeRecruitMatchChatOriginJob(
  matchRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null,
): Record<string, unknown> {
  const origin = resolveMatchChatOriginJob(matchRow, originRow);
  const authorUid = pickStr(
    (origin as any).authorUserId,
    (origin as any).userId,
    (origin as any).createdBy,
    (matchRow as any).matchOriginAuthorUserId,
  );
  if (authorUid) {
    return { ...origin, authorUserId: authorUid, userId: authorUid };
  }
  return origin;
}

export function buildGuinChatOpenPayload(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
}): GuinChatOpenPayload | null {
  const { matchRow, originRow, allItems, userName, authUserId } = params;
  const mhForChat = resolveRecruitMhApplicantSnapshot(matchRow, allItems);
  const viewer = { userName, authUserId };
  const isOwner = isRecruitMatchHistoryOriginOwner(mhForChat, allItems, viewer);
  const isApplicant = isRecruitMatchHistoryApplicant(mhForChat, viewer);
  if (!isOwner && !isApplicant) return null;

  const originJob = mergeRecruitMatchChatOriginJob(mhForChat, originRow);
  const listingId = resolveMatchChatListingId(mhForChat, originRow);
  const requesterUserIdForTrade = resolveMatchRequesterUserId(
    mhForChat,
    authUserId,
    isApplicant,
  );
  if (listingId == null || listingId === '' || !requesterUserIdForTrade) return null;

  const jobMatchTradeRoomKey = tradeRoomKey(listingId, requesterUserIdForTrade);
  const myUid = pickStr(authUserId);
  const prof = myUid ? loadMemberProfile(myUid) : null;
  const sendPx = isOwner
    ? pickStr(prof?.storeName, prof?.businessName, prof?.name, userName)
    : pickStr(userName, prof?.name);

  return {
    targetJob: mhForChat,
    originJob: originJob as Record<string, unknown>,
    matchListContextTitle: GUIN_PAGE_TITLE,
    matchChatTitle: isOwner
      ? pickStr(mhForChat.matchRequesterName, (mhForChat.matchedPartner as any)?.name) || '신청자'
      : pickStr(originJob.storeName, originJob.businessName, originJob.name) || '구인',
    sendDisplayPrefix: sendPx || userName,
    jobMatchTradeRoomKey,
    requesterUserIdForTrade,
    roomId: jobMatchTradeRoomKey,
    currentUser: { id: myUid || 'user_unknown', name: userName },
    counterpartProfile: buildMatchChatCounterpartProfile({
      targetJob: mhForChat,
      originJob: originRow,
      isOwner,
    }),
    selfProfile: buildMatchChatSelfProfile({
      userName,
      authUserId,
      userRole: params.userRole,
    }),
    barProfiles: buildGuinMatchChatBarProfiles({ matchRow: mhForChat, originRow }),
    pageHeading: '구인 매칭 채팅',
  };
}

export function ensureRecruitMatchTradeRoomFromPayload(payload: GuinChatOpenPayload): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) {
    return;
  }
  const reqMemberNo = pickStr(
    (payload.targetJob as any)?.matchRequesterMemberNo,
    (payload.targetJob as any)?.memberNo,
  );
  ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: GUIN_PAGE_TITLE,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      pickStr(payload.targetJob?.matchRequesterName, payload.currentUser.name) || '신청자',
    requesterMemberNo: reqMemberNo || undefined,
  });
}

/** 구인 매칭 신청(확정) 직후 — 등록자↔신청자 1:1 채팅방을 즉시 생성(화면은 구인매칭 탭 유지) */
export function provisionGuinMatchTradeRoomFromConfirmResult(result: {
  serverMatchHistory?: Record<string, unknown>;
  matchHistoryRow?: Record<string, unknown>;
  serverOrigin?: Record<string, unknown>;
  originServerPatch?: Record<string, unknown>;
}): void {
  const mh = (result.serverMatchHistory ?? result.matchHistoryRow) as
    | Record<string, unknown>
    | undefined;
  if (!mh) return;
  const originRaw = (result.serverOrigin ?? result.originServerPatch) as
    | Record<string, unknown>
    | undefined;
  const origin =
    originRaw && typeof originRaw === 'object'
      ? originRaw
      : mergeRecruitMatchChatOriginJob(mh, null);
  const requesterUserId = pickStr(
    mh.matchRequesterUserId,
    (mh.matchedPartner as { userId?: string } | undefined)?.userId,
  );
  if (!requesterUserId) return;
  try {
    ensureJobMatchTradeRoom({
      originItem: origin,
      listPageTitle: GUIN_PAGE_TITLE,
      requesterUserId,
      requesterDisplayName: pickStr(mh.matchRequesterName) || '신청자',
      requesterMemberNo: pickStr(mh.matchRequesterMemberNo, mh.matchRequesterUserId) || undefined,
    });
  } catch (e) {
    console.warn('[guinChatPayload] provision trade room failed', e);
  }
}

/** 매칭 취소 시점부터 해당 1:1 채팅을 잠근다 */
export function closeGuinMatchTradeRoomFromRows(
  origin: Record<string, unknown> | null | undefined,
  matchRow: Record<string, unknown> | null | undefined,
): void {
  const listingId = String(
    getItemId(origin) ||
      (matchRow as { matchOriginId?: string })?.matchOriginId ||
      '',
  ).trim();
  const requesterUserId = pickStr(
    (matchRow as { matchRequesterUserId?: string })?.matchRequesterUserId,
  );
  if (!listingId || !requesterUserId) return;
  try {
    closeJobMatchTradeRoom(tradeRoomKey(listingId, requesterUserId));
  } catch (e) {
    console.warn('[guinChatPayload] close trade room failed', e);
  }
}
