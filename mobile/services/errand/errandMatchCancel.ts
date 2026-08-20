/**
 * 심부름 매칭 취소 — 100% 심부름 전용(구인·공용 매칭 모듈 비의존).
 *
 * 다른 메뉴(구인·구직·일당·아르바이트)와 로직이 유사하더라도 공유하지 않고
 * 심부름만의 독립 구현을 유지합니다.
 *
 * 취소 시 규칙:
 *   - 원글 신청자 수(`errandApplyCount`) 1 감소
 *   - 남은 신청자 > 0 → 원글 status '매칭중' 유지
 *   - 남은 신청자 = 0 → 원글 status '대기중' 복귀
 *   - 원글 errandStatus 는 항상 'open'(신규 신청 수신 가능)
 */

import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { patchErrandApplyCount, readErrandApplyCount } from './errandApplyCount';
import {
  errandMatchHistoryMergeKey,
  resolveOriginListingForErrand,
} from './errandMatchHelpers';
import { postMatch } from './errandMatchHttp';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
  removeErrandMatchHistoryPeekRows,
} from './errandRepoAccess';
import { safeNotifyJobsListRefresh } from './errandListRefresh';
import { ERRAND_MATCH_TAB_PAGE_TITLE } from './errandMatchHelpers';
import { markJobDeletedLocally } from './errandDeletedJobs';
import { markErrandMatchHistoryCancelled } from './errandCancelledMatchHistory';
import { getErrandAiRuntimeState, setErrandAiScanItems } from './errandAiAutoDispatchRuntime';
import { isErrandMatchHistoryRow } from '@ilkkun/errand-rules';

export type ErrandMatchCancelOriginPatch = Record<string, unknown>;

function errandItemId(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '';
  return String((row as { id?: unknown; _id?: unknown }).id ?? (row as { _id?: unknown })._id ?? '').trim();
}

/** 원글 신청자 수 1 감소 patch (0 이면 '대기중' 복귀) */
export function buildErrandOriginCancelPatch(
  origin: Record<string, unknown>,
): ErrandMatchCancelOriginPatch {
  const prevCount = readErrandApplyCount(origin);
  const nextCount = Math.max(0, prevCount - 1);
  return {
    id: errandItemId(origin),
    status: nextCount > 0 ? '매칭중' : '대기중',
    isMatching: false,
    matchedAt: undefined,
    matchedPartner: undefined,
    matchWindowExpiresAt: undefined,
    matchRequesterName: undefined,
    matchRequesterUserId: undefined,
    ...patchErrandApplyCount(nextCount),
    errandDeadlineAt: 0,
    errandMatchRequestedAt: 0,
    errandStatus: 'open',
  };
}

/** MH 행 제거 + 원글에 취소 patch 반영 (낙관적 UI) */
export function applyErrandMatchCancelToItems<T extends Record<string, unknown>>(
  items: T[],
  mhRowId: string,
  originPatch: ErrandMatchCancelOriginPatch | null,
): T[] {
  const mhId = String(mhRowId || '').trim();
  const originId = originPatch ? String(originPatch.id ?? '').trim() : '';
  return items
    .filter((i) => errandItemId(i) !== mhId)
    .map((i) =>
      originPatch && originId && errandItemId(i) === originId
        ? ({ ...i, ...originPatch } as T)
        : i,
    );
}

export type ErrandMatchCancelServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistoryId?: string;
  cancelled?: boolean;
};

export type ErrandMatchCancelPayload = {
  matchHistoryId: string;
  originId: string;
  originPatch: ErrandMatchCancelOriginPatch;
  mhStableId: string;
};

export function buildErrandMatchCancelPayload(
  job: Record<string, unknown>,
  items: ReadonlyArray<Record<string, unknown>>,
): ErrandMatchCancelPayload {
  const mhRowId = String(getItemId(job)).trim();
  const oid = String((job as { matchOriginId?: string }).matchOriginId || '').trim();
  const origin =
    resolveOriginListingForErrand(items, oid, job) ||
    ({ id: oid, errandApplyCount: readErrandApplyCount(job) } as Record<string, unknown>);
  const originPatch = buildErrandOriginCancelPatch(origin);
  const mhStableId = errandMatchHistoryMergeKey(job) || mhRowId;
  return {
    matchHistoryId: mhRowId,
    originId: oid,
    originPatch,
    mhStableId,
  };
}

export async function syncErrandMatchCancelToServer(
  payload: ErrandMatchCancelPayload,
): Promise<ErrandMatchCancelServerResponse> {
  let body: unknown;
  try {
    body = await postMatch(
      ENDPOINTS.ERRAND.MATCH_CANCEL,
      {
        matchHistoryId: payload.matchHistoryId,
        originId: payload.originId,
        originPatch: payload.originPatch,
      },
    );
  } catch (e) {
    /** 낙관적 취소·만료·로컬 MH id — 서버에 없으면 이미 취소된 것으로 간주(멱등) */
    const status = Number((e as { status?: number })?.status ?? 0);
    if (status === 404) {
      body = { ok: true, cancelled: true, origin: payload.originPatch };
    } else {
      throw e;
    }
  }
  const parsed =
    body && typeof body === 'object'
      ? (body as ErrandMatchCancelServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache();
  invalidateJobsMatchHistoryLiveCache();
  safeNotifyJobsListRefresh();
  safeNotifyJobsListRefresh(ERRAND_MATCH_TAB_PAGE_TITLE);
  return parsed;
}

export function markErrandMatchCancelledLocally(
  job: Record<string, unknown>,
  payload: ErrandMatchCancelPayload,
): void {
  /** 실제 MH row id 만 삭제 블록 — merge key(origin|u:…) 는 재신청 id 와 무관해 오염 방지 */
  markJobDeletedLocally(payload.matchHistoryId);
  markErrandMatchHistoryCancelled(job);
  const removeIds = new Set(
    [payload.matchHistoryId, payload.mhStableId].map((x) => String(x || '').trim()).filter(Boolean),
  );
  if (removeIds.size) {
    removeErrandMatchHistoryPeekRows(removeIds);
  }
  try {
    const oid = String(payload.originId || '').trim();
    const nextScan = getErrandAiRuntimeState().scanItems.filter((row) => {
      const id = String((row as { id?: unknown }).id ?? '').trim();
      if (id && removeIds.has(id)) return false;
      if (
        isErrandMatchHistoryRow(row) &&
        oid &&
        String((row as { matchOriginId?: string }).matchOriginId || '').trim() === oid &&
        String((row as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim() ===
          String((job as { matchRequesterUserId?: string }).matchRequesterUserId || '').trim()
      ) {
        return false;
      }
      return true;
    });
    setErrandAiScanItems(nextScan);
  } catch {
    /* ignore */
  }
}

export function applyErrandMatchCancelServerOriginToItems<T extends Record<string, unknown>>(
  prev: T[],
  payload: ErrandMatchCancelPayload,
  serverOrigin?: Record<string, unknown> | null,
): T[] {
  const oid = payload.originId;
  const patch = serverOrigin
    ? { ...payload.originPatch, ...serverOrigin, id: oid, isMatchHistory: false }
    : payload.originPatch;
  return prev
    .map((i) => (String(getItemId(i)) === oid ? ({ ...i, ...patch, isMatchHistory: false } as T) : i))
    .filter(
      (i) =>
        String(getItemId(i)) !== payload.matchHistoryId &&
        String(getItemId(i)) !== payload.mhStableId,
    );
}
