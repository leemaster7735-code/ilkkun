/**
 * 부동산 매칭 신청(승계진행) — errand/guin 미사용.
 */
import { UserRole } from '../../types';
import { ENDPOINTS } from '../api/endpoints';
import { serverNow } from '../time/serverClock';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { postMatch } from './storeTransferMatchHttp';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './storeTransferRepoAccess';
import { notifyStoreTransferListRefresh } from './storeTransferListRefresh';
import { STORE_TRANSFER_MATCH_TAB_PAGE_TITLE } from './storeTransferMatchHelpers';
import { loadMemberProfile, readCurrentLoginId } from './storeTransferPlatform';
import { resolveBackendMediaUrl } from '../api/mediaUrl';

const STORE_PAGE = STORE_TRANSFER_MATCH_TAB_PAGE_TITLE;

export type StoreTransferMatchViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

export type StoreTransferMatchConfirmResult = {
  matchHistoryRow: Record<string, unknown>;
  originServerPatch: Record<string, unknown>;
  serverMatchHistory?: Record<string, unknown>;
  serverOrigin?: Record<string, unknown>;
};

function storeTransferMhStableId(originId: string, reqUid: string, reqName: string): string {
  const oid = String(originId || '').trim();
  const uid = String(reqUid || '').trim();
  if (oid && uid) return `${oid}::${uid}`;
  const name = String(reqName || '').trim();
  if (oid && name) return `${oid}::name:${name}`;
  return `mh_${oid}_${Date.now()}`;
}

export function buildStoreTransferMatchConfirmPayload(
  listing: Record<string, unknown>,
  viewer: StoreTransferMatchViewer,
): StoreTransferMatchConfirmResult {
  const originId = String(getItemId(listing)).trim();
  const matchReqUid = String(viewer.authUserId || readCurrentLoginId() || '').trim();
  const userName = String(viewer.userName || '').trim();
  const userRole = viewer.userRole ?? UserRole.WORKER;
  const nowTs = Date.now();
  const matchWindowExpiresAt = new Date(serverNow() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const originAuthorUid = String(
    (listing as { authorUserId?: string }).authorUserId ||
      (listing as { userId?: string }).userId ||
      '',
  ).trim();
  const originAuthorName = String(
    (listing as { name?: string }).name ||
      (listing as { storeName?: string }).storeName ||
      '',
  ).trim();

  const applicantProfileImg = (() => {
    const lid = matchReqUid;
    if (!lid) return '';
    const prof = loadMemberProfile(lid);
    const raw = String(prof?.images?.profile || '').trim();
    return resolveBackendMediaUrl(raw) || raw;
  })();

  const originServerPatch: Record<string, unknown> = {
    id: originId,
    isMatching: true,
    matchSourcePage: STORE_PAGE,
    category: String((listing as { category?: string }).category || STORE_PAGE).trim() || STORE_PAGE,
  };

  const mhStableId = storeTransferMhStableId(originId, matchReqUid, userName);
  const matchHistoryRow: Record<string, unknown> = {
    id: mhStableId,
    status: '매칭중',
    isMatching: true,
    matchedAt: nowTs,
    matchWindowExpiresAt,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: STORE_PAGE,
    category: STORE_PAGE,
    matchRequesterName: userName,
    matchRequesterRole: userRole,
    ...(matchReqUid ? { matchRequesterUserId: matchReqUid } : {}),
    ...(originAuthorUid ? { matchOriginAuthorUserId: originAuthorUid } : {}),
    ...(originAuthorName ? { matchOriginAuthorName: originAuthorName } : {}),
    ...(applicantProfileImg ? { image: applicantProfileImg, matchRequesterPhotoUrl: applicantProfileImg } : {}),
    matchedPartner: {
      name: userName,
      role: userRole,
      ...(applicantProfileImg ? { image: applicantProfileImg } : {}),
    },
    name: originAuthorName || String((listing as { storeName?: string }).storeName || '').trim(),
    storeName: (listing as { storeName?: string }).storeName,
    address: (listing as { address?: string }).address,
    image: (listing as { image?: string }).image,
  };

  return { matchHistoryRow, originServerPatch };
}

export type StoreTransferMatchConfirmServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
};

export async function syncStoreTransferMatchConfirmToServer(
  result: StoreTransferMatchConfirmResult,
): Promise<StoreTransferMatchConfirmServerResponse> {
  const originId = String(result.originServerPatch.id || '').trim();
  const body = await postMatch(
    ENDPOINTS.STORE_TRANSFER.MATCH_CONFIRM,
    {
      originId,
      jobPatch: result.originServerPatch,
      matchHistory: result.matchHistoryRow,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as StoreTransferMatchConfirmServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache(STORE_PAGE);
  invalidateJobsMatchHistoryLiveCache();
  notifyStoreTransferListRefresh();
  return parsed;
}

export function mergeStoreTransferMatchConfirmServerResponse(
  local: StoreTransferMatchConfirmResult,
  server: StoreTransferMatchConfirmServerResponse | null | undefined,
): StoreTransferMatchConfirmResult {
  if (!server || server.ok === false) return local;
  return {
    ...local,
    serverMatchHistory:
      (server.matchHistory as Record<string, unknown> | undefined) ?? local.matchHistoryRow,
    serverOrigin:
      (server.origin as Record<string, unknown> | undefined) ?? local.originServerPatch,
  };
}
