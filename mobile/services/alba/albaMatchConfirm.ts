/**
 * 아르바이트 매칭 확정 — POST /api/jobs/match-confirm 단일 파이프라인(서버 응답 SSOT).
 */
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './albaPlatform';
import { UserRole } from '../../types';
import { serverNow } from '../time/serverClock';
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './albaMatchHttp';
import { unmarkJobDeletedLocally } from './albaDeletedJobs';
import { unmarkAlbaMatchHistoryCancelled } from './albaCancelledMatchHistory';
import { safeNotifyJobsListRefresh } from './albaListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './albaRepoAccess';
import { ALBA_MH_PAGE_TITLE } from './albaUiCanonical';
import { albaMatchProgressStatus } from './albaMatchProgressStatus';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
  recruitCompletedSlots,
  recruitMatchHistoryStableId,
  upsertRecruitMatchHistoryInList,
} from './albaMatchHelpers';
import { normalizeAlbaMatchPendingStatus } from './albaMatchProgressStatus';
import type { AlbaPostingRow } from './albaTypes';
import { memberSignupAddressFromProfile } from './albaListingAddresses';
import { snapshotAlbaMatchHistoryPeekCache } from './albaRepoAccess';

const ALBA_PAGE = '아르바이트';

function stripRecruitPointHold<T extends Record<string, unknown>>(job: T): T {
  const o = { ...job } as Record<string, unknown>;
  delete o.errandApplyPointHoldId;
  delete o.errandApplyPointHoldAmount;
  return o as T;
}

export type AlbaMatchViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

/** POST /api/jobs/match-confirm 응답 */
export type AlbaMatchConfirmServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
};

export type AlbaMatchConfirmResult = {
  /** POST 본문용(클라이언트 빌드) */
  matchHistoryRow: Record<string, unknown>;
  originServerPatch: Record<string, unknown>;
  /** 서버 트랜잭션 커밋 직후 — UI 반영은 이 필드만 사용 */
  serverMatchHistory?: Record<string, unknown>;
  serverOrigin?: Record<string, unknown>;
};

/** 서버 응답만 SSOT — 실패 시 null */
export function mergeAlbaMatchConfirmServerResponse(
  local: AlbaMatchConfirmResult,
  server: AlbaMatchConfirmServerResponse | null | undefined,
): AlbaMatchConfirmResult | null {
  if (!server?.ok) return null;
  const mhRaw =
    server.matchHistory && typeof server.matchHistory === 'object'
      ? server.matchHistory
      : null;
  if (!mhRaw) return null;
  const originRaw =
    server.origin && typeof server.origin === 'object' ? server.origin : null;
  const matchHistoryRow = normalizeAlbaMatchPendingStatus(
    {
      ...mhRaw,
      isMatchHistory: true,
      matchOriginId:
        String(mhRaw.matchOriginId || '').trim() ||
        String(local.originServerPatch.id || '').trim(),
    },
    ALBA_PAGE,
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
export function applyAlbaMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: AlbaMatchConfirmResult,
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

export function buildAlbaMatchConfirmPayload(
  job: AlbaPostingRow,
  viewer: AlbaMatchViewer,
): AlbaMatchConfirmResult {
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
  const nextStatus = nextCurrent > 0 ? '매칭중' : '아르바이트중';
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
          matchSourcePage: ALBA_PAGE,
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
      : { matchSourcePage: ALBA_PAGE };

  const originServerPatch: Record<string, unknown> = {
    id: getItemId(job),
    status: nextStatus,
    isMatching: nextCurrent > 0,
    matchedAt: nextCurrent > 0 ? nowTs : undefined,
    matchWindowExpiresAt: nextCurrent > 0 ? matchWindowExpiresAt : undefined,
    recruitCurrent: nextCurrent,
    matchSourcePage: ALBA_PAGE,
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

  const mhProgressSt = albaMatchProgressStatus();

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
    matchSourcePage: ALBA_PAGE,
    category: String((job as any).category || '아르바이트').trim(),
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

  unmarkAlbaMatchHistoryCancelled(matchHistoryRow);

  return { matchHistoryRow, originServerPatch };
}

/** 서버 동기화 — 성공 시에만 UI 반영 */
export async function syncAlbaMatchConfirmToServer(
  result: AlbaMatchConfirmResult,
): Promise<AlbaMatchConfirmServerResponse> {
  const originId = String(result.originServerPatch.id || '').trim();
  const body = await postMatch(
    ENDPOINTS.ALBA.MATCH_CONFIRM,
    {
      originId,
      jobPatch: result.originServerPatch,
      matchHistory: result.matchHistoryRow,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as AlbaMatchConfirmServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache('아르바이트');
  invalidateJobsMatchHistoryLiveCache();
  safeNotifyJobsListRefresh(ALBA_MH_PAGE_TITLE);
  safeNotifyJobsListRefresh('아르바이트');
  return parsed;
}

export function applyOptimisticAlbaMatchConfirmToItems<T extends Record<string, unknown>>(
  prev: T[],
  result: AlbaMatchConfirmResult,
): T[] {
  return applyAlbaMatchConfirmToItems(prev, {
    ...result,
    serverMatchHistory:
      (result.serverMatchHistory ?? result.matchHistoryRow) as Record<string, unknown>,
    serverOrigin: result.serverOrigin ?? result.originServerPatch,
  });
}

/** Peek 캐시(미리보기) 매칭 행들을 현재 목록에 병합 */
export function mergeAlbaMatchPeekRowsIntoList<T extends Record<string, unknown>>(
  current: T[],
): T[] {
  const peek = snapshotAlbaMatchHistoryPeekCache() as T[] | null;
  if (!peek?.length) return current;
  const merged = [...current];
  for (const row of peek) {
    const key = String(getItemId(row) || '').trim();
    if (!key) continue;
    if (!merged.some((r) => String(getItemId(r)) === key)) {
      merged.unshift(row);
    }
  }
  return merged;
}

/** 로컬 확정 결과를 목록에 즉시 병합 — 서버 응답 전 낙관적 업데이트 */
export function mergeAlbaLocalMatchRowsIntoList<T extends Record<string, unknown>>(
  current: T[],
  result: AlbaMatchConfirmResult,
): T[] {
  return applyAlbaMatchConfirmToItems(current, {
    ...result,
    serverMatchHistory:
      (result.serverMatchHistory ?? result.matchHistoryRow) as Record<string, unknown>,
    serverOrigin: result.serverOrigin ?? result.originServerPatch,
  }) as T[];
}
