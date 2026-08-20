/**
 *  Ī Ȯ ? POST /api/jobs/match-confirm  (  SSOT).
 */
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './guinPlatform';
import { UserRole } from '../../types';
import { serverNow } from '../time/serverClock';
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './guinMatchHttp';
import { unmarkJobDeletedLocally } from './guinDeletedJobs';
import { unmarkGuinMatchHistoryCancelled } from './guinCancelledMatchHistory';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
  seedJobsMatchHistoryPeekCache,
  snapshotGuinMatchHistoryPeekCache,
} from './guinRepoAccess';
import { dispatchGuinMhSync } from './guinMhSyncEvents';
import { GUIN_MH_PAGE_TITLE } from './guinUiCanonical';
import { guinMatchProgressStatus } from './guinMatchProgressStatus';
import { provisionGuinMatchTradeRoomFromConfirmResult } from './guinChatPayload';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
  recruitCompletedSlots,
} from './guinSlots';
import {
  recruitMatchHistoryStableId,
  upsertRecruitMatchHistoryInList,
} from './guinMhRows';
import { normalizeGuinMatchPendingStatus } from './guinMatchProgressStatus';
import type { GuinPostingRow } from './guinTypes';
import { memberSignupAddressFromProfile } from './guinListingAddresses';

const GUIN_PAGE = '구인';

function stripRecruitPointHold<T extends Record<string, unknown>>(job: T): T {
  const o = { ...job } as Record<string, unknown>;
  delete o.errandApplyPointHoldId;
  delete o.errandApplyPointHoldAmount;
  return o as T;
}

export type GuinMatchViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

/** POST /api/jobs/match-confirm  */
export type GuinMatchConfirmServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
};

export type GuinMatchConfirmResult = {
  /** POST (Ŭ̾Ʈ ) */
  matchHistoryRow: Record<string, unknown>;
  originServerPatch: Record<string, unknown>;
  /**  Ʈ Ŀ  ? UI ݿ  ʵ常  */
  serverMatchHistory?: Record<string, unknown>;
  serverOwnerMatchHistory?: Record<string, unknown>;
  serverOrigin?: Record<string, unknown>;
};

/**  丸 SSOT ?   null */
export function mergeGuinMatchConfirmServerResponse(
  local: GuinMatchConfirmResult,
  server: GuinMatchConfirmServerResponse | null | undefined,
): GuinMatchConfirmResult | null {
  if (!server || server.ok === false) return null;
  const mhRaw =
    server.matchHistory && typeof server.matchHistory === 'object'
      ? server.matchHistory
      : null;
  if (!mhRaw) return null;
  const ownerRaw =
    server.ownerMatchHistory && typeof server.ownerMatchHistory === 'object'
      ? server.ownerMatchHistory
      : null;
  const originRaw =
    server.origin && typeof server.origin === 'object' ? server.origin : null;
  const matchHistoryRow = normalizeGuinMatchPendingStatus(
    {
      ...mhRaw,
      isMatchHistory: true,
      matchOriginId:
        String(mhRaw.matchOriginId || '').trim() ||
        String(local.originServerPatch.id || '').trim(),
    },
  ) as Record<string, unknown>;
  const ownerMatchHistoryRow = ownerRaw
    ? (normalizeGuinMatchPendingStatus({
        ...ownerRaw,
        isMatchHistory: true,
        matchOriginId:
          String(ownerRaw.matchOriginId || '').trim() ||
          String(local.originServerPatch.id || '').trim(),
      }) as Record<string, unknown>)
    : undefined;
  const originServerPatch = originRaw
    ? ({
        ...originRaw,
        id: getItemId(originRaw) || local.originServerPatch.id,
        isMatchHistory: false,
      } as Record<string, unknown>)
    : local.originServerPatch;
  return {
    matchHistoryRow,
    originServerPatch,
    serverMatchHistory: matchHistoryRow,
    serverOwnerMatchHistory: ownerMatchHistoryRow,
    serverOrigin: originRaw ?? undefined,
  };
}

/** SubPageView `items` ?  `serverMatchHistory``serverOrigin`  upsert */
export function applyGuinMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: GuinMatchConfirmResult,
): T[] {
  const matchHistoryRow = result.serverMatchHistory;
  if (!matchHistoryRow || matchHistoryRow.isMatchHistory !== true) {
    return prev;
  }
  const originServerPatch = result.serverOrigin
    ? (preserveRecruitListingIdentityFields(
        {
          ...result.serverOrigin,
          isMatchHistory: false,
        },
        result.serverOrigin,
      ) as Record<string, unknown>)
    : null;
  const oid = String(
    (originServerPatch && getItemId(originServerPatch)) ||
      matchHistoryRow.matchOriginId ||
      '',
  ).trim();
  let next = upsertRecruitMatchHistoryInList(prev, matchHistoryRow as T, (row) => {
    if (!oid || !originServerPatch || String(getItemId(row)) !== oid) {
      return row;
    }
    return preserveRecruitListingIdentityFields(
      { ...row, ...originServerPatch, isMatchHistory: false },
      row as Record<string, unknown>,
    ) as T;
  });
  const ownerRow = result.serverOwnerMatchHistory;
  if (ownerRow && ownerRow.isMatchHistory === true) {
    next = upsertRecruitMatchHistoryInList(next, ownerRow as T);
  }
  const hasOrigin =
    oid &&
    next.some(
      (r) =>
        !(r as { isMatchHistory?: boolean }).isMatchHistory &&
        String(getItemId(r)) === oid,
    );
  if (oid && originServerPatch && !hasOrigin) {
    const originSnap = preserveRecruitListingIdentityFields(
      {
        ...originServerPatch,
        id: oid,
        isMatchHistory: false,
        type: 'posting',
      },
      originServerPatch,
    );
    next = [originSnap as T, ...next];
  }
  return next;
}

export function buildGuinMatchConfirmPayload(
  job: GuinPostingRow,
  viewer: GuinMatchViewer,
): GuinMatchConfirmResult {
  const jobSansHold = stripRecruitPointHold(job as Record<string, unknown>);
  const applyHoldId = String((job as any).errandApplyPointHoldId || '').trim();
  const applyHoldAmt = Math.max(
    0,
    Math.floor(Number((job as any).errandApplyPointHoldAmount || 0)),
  );
  const holdPatch =
    applyHoldId && applyHoldAmt > 0
      ? { errandApplyPointHoldId: applyHoldId, errandApplyPointHoldAmount: applyHoldAmt }
      : {};

  //   ð  Ŀ  ?  ð  ȭ鸶 ܿð ޶  .
  const matchWindowExpiresAt = new Date(serverNow() + 30 * 60 * 1000).toISOString();
  const current = Number((job as any).recruitCurrent || 0);
  const total = Math.max(1, Number((job as any).recruitTotal || 1));
  const completedSlots = recruitCompletedSlots(job as Record<string, unknown>);
  const isPostingMulti =
    String((job as any).type || '').trim() === 'posting' && total > 1;
  const nextCurrent = isPostingMulti
    ? current + 1
    : Math.min(Math.max(0, total - completedSlots), current + 1);
  const nextStatus = nextCurrent > 0 ? '매칭중' : '구인중';
  const matchReqUid = String(
    viewer.authUserId || readCurrentLoginId() || '',
  ).trim();
  const userName = String(viewer.userName || '').trim();
  const userRole = viewer.userRole ?? UserRole.WORKER;
  const nowIso = new Date(serverNow()).toISOString();
  const applicantSignupAddr = memberSignupAddressFromProfile(
    matchReqUid || readCurrentLoginId(),
  );
  const identityPatch = pickRecruitListingIdentityPatch(job as Record<string, unknown>);
  const originAuthorUid = String(
    (job as any)?.authorUserId ||
      (job as any)?.userId ||
      (job as any)?.createdBy ||
      (job as any)?.authorLoginId ||
      (job as any)?.loginId ||
      '',
  ).trim();
  const originAuthorName = String(
    (identityPatch.name as string) ||
      (job as any)?.name ||
      (job as any)?.storeName ||
      '',
  ).trim();

  const applicantOnOrigin =
    !isPostingMulti
      ? {
          matchRequesterName: userName,
          matchSourcePage: GUIN_PAGE,
          ...(matchReqUid ? { matchRequesterUserId: matchReqUid } : {}),
          ...(applicantSignupAddr
            ? { matchRequesterSignupAddress: applicantSignupAddr }
            : {}),
          matchedPartner: {
            name: userName,
            role: userRole,
            phone: '010-1234-5678',
          },
        }
      : { matchSourcePage: GUIN_PAGE };

  const originServerPatch: Record<string, unknown> = {
    id: getItemId(job),
    status: nextStatus,
    isMatching: nextCurrent > 0,
    matchedAt: nextCurrent > 0 ? nowIso : undefined,
    matchWindowExpiresAt: nextCurrent > 0 ? matchWindowExpiresAt : undefined,
    recruitCurrent: nextCurrent,
    recruitTotal: total,
    recruitCompletedCount: completedSlots,
    matchSourcePage: GUIN_PAGE,
    ...applicantOnOrigin,
    ...identityPatch,
    ...(Object.keys(holdPatch).length ? holdPatch : {}),
  };

  const applicantProfileImg = (() => {
    const lid = String(viewer.authUserId || readCurrentLoginId() || '').trim();
    if (!lid) return '';
    const prof = loadMemberProfile(lid);
    const raw = String(prof?.images?.profile || '').trim();
    return resolveBackendMediaUrl(raw) || raw;
  })();

  const recruitOriginId = String(getItemId(job));
  const mhStableId = recruitMatchHistoryStableId(
    recruitOriginId,
    matchReqUid,
    userName,
  );
  unmarkJobDeletedLocally(mhStableId);

  const mhProgressSt = guinMatchProgressStatus();

  const matchHistoryRow: Record<string, unknown> = {
    ...jobSansHold,
    ...identityPatch,
    id: mhStableId,
    status: mhProgressSt,
    isMatching: false,
    matchedAt: nowIso,
    errandMatchRequestedAt: nowIso,
    matchWindowExpiresAt,
    isMatchHistory: true,
    matchOriginId: recruitOriginId,
    matchSourcePage: GUIN_PAGE,
    category: String((job as any).category || '구인').trim() || '구인',
    matchOriginCategory: String((job as any).category || '구인').trim(),
    matchRequesterName: userName,
    matchRequesterRole: userRole,
    ...(applicantProfileImg ? { image: applicantProfileImg } : {}),
    ...(matchReqUid ? { matchRequesterUserId: matchReqUid } : {}),
    ...(applicantSignupAddr
      ? { matchRequesterSignupAddress: applicantSignupAddr }
      : {}),
    ...(originAuthorUid ? { matchOriginAuthorUserId: originAuthorUid } : {}),
    ...(originAuthorName ? { matchOriginAuthorName: originAuthorName } : {}),
    matchedPartner: {
      name: userName,
      role: userRole,
      phone: '010-1234-5678',
      ...(applicantProfileImg ? { image: applicantProfileImg } : {}),
    },
    ...holdPatch,
  };

  unmarkGuinMatchHistoryCancelled(matchHistoryRow);

  return { matchHistoryRow, originServerPatch };
}

/** Ī Ȯ  ? θĪ ǡpeek ĳáMH ȭ ̺Ʈ ݿ */
export function publishGuinMatchConfirmLocal(result: GuinMatchConfirmResult): void {
  const mhRaw = result.serverMatchHistory ?? result.matchHistoryRow;
  if (!mhRaw || typeof mhRaw !== 'object') return;
  const mhRow = normalizeGuinMatchPendingStatus({
    ...mhRaw,
    isMatchHistory: true,
    matchSourcePage: String(mhRaw.matchSourcePage || GUIN_PAGE).trim() || GUIN_PAGE,
  }) as Record<string, unknown>;
  const ownerRaw = result.serverOwnerMatchHistory;
  const peekRows: Record<string, unknown>[] = [mhRow];
  if (ownerRaw && typeof ownerRaw === 'object') {
    peekRows.push(
      normalizeGuinMatchPendingStatus({
        ...ownerRaw,
        isMatchHistory: true,
        matchSourcePage: String(ownerRaw.matchSourcePage || GUIN_PAGE).trim() || GUIN_PAGE,
      }) as Record<string, unknown>,
    );
  }
  const origin = (result.serverOrigin ?? result.originServerPatch) as
    | Record<string, unknown>
    | undefined;
  seedJobsMatchHistoryPeekCache(peekRows);
  dispatchGuinMhSync({
    matchHistoryId: String(getItemId(mhRow) || ''),
    matchHistory: mhRow,
    ...(ownerRaw && typeof ownerRaw === 'object'
      ? { ownerMatchHistory: ownerRaw }
      : {}),
    origin: origin && typeof origin === 'object' ? origin : undefined,
    reason: 'guin.match-confirm',
  });
  provisionGuinMatchTradeRoomFromConfirmResult(result);
}

/** peek ĳá MH Ͽ  ? θĪ  ε */
export function mergeGuinMatchPeekRowsIntoList(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  const peek = snapshotGuinMatchHistoryPeekCache();
  if (!peek?.length) return [...rows];
  let next = [...rows] as Record<string, unknown>[];
  for (const row of peek) {
    if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) continue;
    const src = String(
      (row as { matchSourcePage?: string; category?: string }).matchSourcePage ||
        (row as { category?: string }).category ||
        '',
    ).trim();
    if (src && src !== GUIN_PAGE) continue;
    next = upsertRecruitMatchHistoryInList(next, {
      ...row,
      isMatchHistory: true,
    }) as Record<string, unknown>[];
  }
  return next;
}

/** ؽƮ  Ȯ  Ͽ  */
export function mergeGuinLocalMatchRowsIntoList(
  rows: ReadonlyArray<Record<string, unknown>>,
  result: GuinMatchConfirmResult,
): Record<string, unknown>[] {
  const mhRaw = result.serverMatchHistory ?? result.matchHistoryRow;
  if (!mhRaw || typeof mhRaw !== 'object') return [...rows];
  const mhRow = normalizeGuinMatchPendingStatus({
    ...mhRaw,
    isMatchHistory: true,
    matchSourcePage: String(mhRaw.matchSourcePage || GUIN_PAGE).trim() || GUIN_PAGE,
  }) as Record<string, unknown>;
  const origin = (result.serverOrigin ?? result.originServerPatch) as
    | Record<string, unknown>
    | undefined;
  let next = upsertRecruitMatchHistoryInList([...rows], mhRow) as Record<string, unknown>[];
  const ownerRaw = result.serverOwnerMatchHistory;
  if (ownerRaw && typeof ownerRaw === 'object') {
    const ownerRow = normalizeGuinMatchPendingStatus({
      ...ownerRaw,
      isMatchHistory: true,
      matchSourcePage: String(ownerRaw.matchSourcePage || GUIN_PAGE).trim() || GUIN_PAGE,
    }) as Record<string, unknown>;
    next = upsertRecruitMatchHistoryInList(next, ownerRow) as Record<string, unknown>[];
  }
  const oid = String(getItemId(origin) || mhRow.matchOriginId || '').trim();
  if (oid && origin && typeof origin === 'object') {
    const hasOrigin = next.some(
      (r) =>
        !(r as { isMatchHistory?: boolean }).isMatchHistory &&
        String(getItemId(r)) === oid,
    );
    if (!hasOrigin) {
      next = [
        {
          ...origin,
          id: oid,
          isMatchHistory: false,
          type: String(origin.type || 'posting').trim() || 'posting',
        },
        ...next,
      ];
    }
  }
  return next;
}

/**  ȭ ?  ÿ UI ݿ */
export async function syncGuinMatchConfirmToServer(
  result: GuinMatchConfirmResult,
): Promise<GuinMatchConfirmServerResponse> {
  const originId = String(result.originServerPatch.id || '').trim();
  const body = await postMatch(
    ENDPOINTS.GUIN.MATCH_CONFIRM,
    {
      originId,
      jobPatch: result.originServerPatch,
      matchHistory: result.matchHistoryRow,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as GuinMatchConfirmServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache('구인');
  invalidateJobsMatchHistoryLiveCache();
  safeNotifyJobsListRefresh(GUIN_MH_PAGE_TITLE);
  safeNotifyJobsListRefresh('구인');
  return parsed;
}

export function applyOptimisticGuinMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: GuinMatchConfirmResult,
): T[] {
  return applyGuinMatchConfirmToItems(prev, {
    ...result,
    serverMatchHistory:
      (result.serverMatchHistory ?? result.matchHistoryRow) as Record<string, unknown>,
    serverOrigin: result.serverOrigin ?? result.originServerPatch,
  });
}
