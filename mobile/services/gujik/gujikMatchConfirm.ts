/**
 * 구직 매칭 확정 — POST /api/jobs/match-confirm 단일 파이프라인(서버 응답 SSOT).
 */
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './gujikPlatform';
import { UserRole } from '../../types';
import { serverNow } from '../time/serverClock';
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './gujikMatchHttp';
import { unmarkJobDeletedLocally } from './gujikDeletedJobs';
import { unmarkGujikMatchHistoryCancelled } from './gujikCancelledMatchHistory';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
  snapshotGujikMatchHistoryPeekCache,
} from './gujikRepoAccess';
import { SEEKER_MH_PAGE_TITLE } from './gujikUiCanonical';
import { gujikMatchProgressStatus } from './gujikMatchProgressStatus';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
  recruitCompletedSlots,
  recruitMatchHistoryStableId,
  upsertRecruitMatchHistoryInList,
} from './gujikMatchHelpers';
import { normalizeGujikMatchPendingStatus } from './gujikMatchProgressStatus';
import type { GujikPostingRow } from './gujikTypes';
import { memberSignupAddressFromProfile } from './gujikListingAddresses';

const SEEKER_PAGE = '구직';

function stripRecruitPointHold<T extends Record<string, unknown>>(job: T): T {
  const o = { ...job } as Record<string, unknown>;
  delete o.errandApplyPointHoldId;
  delete o.errandApplyPointHoldAmount;
  return o as T;
}

export type GujikMatchViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

/** POST /api/jobs/match-confirm 응답 */
export type GujikMatchConfirmServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
};

export type GujikMatchConfirmResult = {
  /** POST 본문용(클라이언트 빌드) */
  matchHistoryRow: Record<string, unknown>;
  originServerPatch: Record<string, unknown>;
  /** 서버 트랜잭션 커밋 직후 — UI 반영은 이 필드만 사용 */
  serverMatchHistory?: Record<string, unknown>;
  serverOrigin?: Record<string, unknown>;
};

/** 서버 응답만 SSOT — 실패 시 null */
export function mergeGujikMatchConfirmServerResponse(
  local: GujikMatchConfirmResult,
  server: GujikMatchConfirmServerResponse | null | undefined,
): GujikMatchConfirmResult | null {
  if (!server?.ok) return null;
  const mhRaw =
    server.matchHistory && typeof server.matchHistory === 'object'
      ? server.matchHistory
      : null;
  if (!mhRaw) return null;
  const originRaw =
    server.origin && typeof server.origin === 'object' ? server.origin : null;
  const matchHistoryRow = normalizeGujikMatchPendingStatus(
    {
      ...mhRaw,
      isMatchHistory: true,
      matchOriginId:
        String(mhRaw.matchOriginId || '').trim() ||
        String(local.originServerPatch.id || '').trim(),
    },
    SEEKER_PAGE,
  ) as Record<string, unknown>;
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
    serverOrigin: originRaw ?? undefined,
  };
}

/** SubPageView `items` — 서버 `serverMatchHistory`·`serverOrigin` 만 upsert */
export function applyGujikMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: GujikMatchConfirmResult,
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

export function buildGujikMatchConfirmPayload(
  job: GujikPostingRow,
  viewer: GujikMatchViewer,
): GujikMatchConfirmResult {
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

  // 서버 기준 시각으로 만료 앵커 계산 — 기기 시계 편차로 화면마다 잔여시간이 달라지는 문제 방지.
  const matchWindowExpiresAt = new Date(serverNow() + 30 * 60 * 1000).toISOString();
  const current = Number((job as any).recruitCurrent || 0);
  const total = Math.max(1, Number((job as any).recruitTotal || 1));
  const completedSlots = recruitCompletedSlots(job as Record<string, unknown>);
  const nextCurrent = Math.min(
    Math.max(0, total - completedSlots),
    current + 1,
  );
  const isPostingMulti =
    String((job as any).type || '').trim() === 'posting' && total > 1;
  const nextStatus = nextCurrent > 0 ? '매칭중' : '구직중';
  const matchReqUid = String(viewer.authUserId || '').trim();
  const userName = String(viewer.userName || '').trim();
  const userRole = viewer.userRole ?? UserRole.WORKER;
  const nowTs = Date.now();
  const applicantSignupAddr = memberSignupAddressFromProfile(
    matchReqUid || readCurrentLoginId(),
  );
  const identityPatch = pickRecruitListingIdentityPatch(job as Record<string, unknown>);
  const originAuthorUid = String(
    (job as any)?.authorUserId || (job as any)?.userId || '',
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
          matchSourcePage: SEEKER_PAGE,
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
      : { matchSourcePage: SEEKER_PAGE };

  const originServerPatch: Record<string, unknown> = {
    id: getItemId(job),
    status: nextStatus,
    isMatching: nextCurrent > 0,
    matchedAt: nextCurrent > 0 ? nowTs : undefined,
    matchWindowExpiresAt: nextCurrent > 0 ? matchWindowExpiresAt : undefined,
    recruitCurrent: nextCurrent,
    matchSourcePage: SEEKER_PAGE,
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

  const mhProgressSt = gujikMatchProgressStatus();

  const matchHistoryRow: Record<string, unknown> = {
    ...jobSansHold,
    ...identityPatch,
    id: mhStableId,
    status: mhProgressSt,
    isMatching: false,
    matchedAt: nowTs,
    errandMatchRequestedAt: nowTs,
    matchWindowExpiresAt,
    isMatchHistory: true,
    matchOriginId: recruitOriginId,
    matchSourcePage: SEEKER_PAGE,
    category: String((job as any).category || '구직').trim(),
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

  unmarkGujikMatchHistoryCancelled(matchHistoryRow);

  return { matchHistoryRow, originServerPatch };
}

/** 서버 동기화 — 성공 시에만 UI 반영 */
export async function syncGujikMatchConfirmToServer(
  result: GujikMatchConfirmResult,
): Promise<GujikMatchConfirmServerResponse> {
  const originId = String(result.originServerPatch.id || '').trim();
  const body = await postMatch(
    ENDPOINTS.GUJIK.MATCH_CONFIRM,
    {
      originId,
      jobPatch: result.originServerPatch,
      matchHistory: result.matchHistoryRow,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as GujikMatchConfirmServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache('구직');
  invalidateJobsMatchHistoryLiveCache();
  safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE);
  safeNotifyJobsListRefresh('구직');
  return parsed;
}

export function applyOptimisticGujikMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: GujikMatchConfirmResult,
): T[] {
  return applyGujikMatchConfirmToItems(prev, {
    ...result,
    serverMatchHistory:
      (result.serverMatchHistory ?? result.matchHistoryRow) as Record<string, unknown>,
    serverOrigin: result.serverOrigin ?? result.originServerPatch,
  });
}

export function mergeGujikMatchPeekRowsIntoList(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  const peek = snapshotGujikMatchHistoryPeekCache();
  if (!peek?.length) return [...rows];
  let next = [...rows] as Record<string, unknown>[];
  for (const row of peek) {
    if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) continue;
    const src = String(
      (row as { matchSourcePage?: string; category?: string }).matchSourcePage ||
        (row as { category?: string }).category ||
        '',
    ).trim();
    if (src && src !== SEEKER_PAGE) continue;
    next = upsertRecruitMatchHistoryInList(next, {
      ...row,
      isMatchHistory: true,
    }) as Record<string, unknown>[];
  }
  return next;
}

/** 목록→매칭 탭 핸드오프 — 로컬 확정 행을 목록에 병합 */
export function mergeGujikLocalMatchRowsIntoList(
  rows: ReadonlyArray<Record<string, unknown>>,
  result: GujikMatchConfirmResult,
): Record<string, unknown>[] {
  const mhRaw = result.serverMatchHistory ?? result.matchHistoryRow;
  if (!mhRaw || typeof mhRaw !== 'object') return [...rows];
  const mhRow = normalizeGujikMatchPendingStatus({
    ...mhRaw,
    isMatchHistory: true,
    matchSourcePage: String(mhRaw.matchSourcePage || SEEKER_PAGE).trim() || SEEKER_PAGE,
  }) as Record<string, unknown>;
  const origin = (result.serverOrigin ?? result.originServerPatch) as
    | Record<string, unknown>
    | undefined;
  let next = upsertRecruitMatchHistoryInList([...rows], mhRow) as Record<string, unknown>[];
  const ownerRaw = result.serverOwnerMatchHistory;
  if (ownerRaw && typeof ownerRaw === 'object') {
    const ownerRow = normalizeGujikMatchPendingStatus({
      ...ownerRaw,
      isMatchHistory: true,
      matchSourcePage: String(ownerRaw.matchSourcePage || SEEKER_PAGE).trim() || SEEKER_PAGE,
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
