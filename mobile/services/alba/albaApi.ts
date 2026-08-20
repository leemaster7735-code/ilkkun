/**
 * 아르바이트 페이지 전용 API — `albaRepo`·엔드포인트를 이 파일에서만 감쌉니다.
 */
import { albaRepo, invalidateAlbaJobsListLiveCache } from './albaRepoAccess';
import { fetchAlbaListingDetail } from './albaListingDetail';
import {
  filterOutDeletedJobs,
  markJobDeletedLocally,
  markListingReceiptDeletedLocally,
  reconcileLocalDeleteBlocklistWithServerRows,
} from './albaDeletedJobs';
import { reconcileRecruitOriginListingState } from './albaMatchHelpers';
import { safeNotifyJobsListRefresh } from './albaListRefresh';
import type { AlbaPostingRow } from './albaTypes';
import { albaListingFromApi, albaMatchFromApi } from './albaDomain';
import { settleAlbaRegisterHoldOnDelete } from './albaRegister';
import {
  buildAlbaMatchConfirmPayload,
  type AlbaMatchConfirmResult,
  type AlbaMatchConfirmViewer,
} from './albaMatchConfirm';

function isAlbaOriginRow(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === '';
}

function clearOfflineCache(): void {
  try {
    albaRepo.clearOfflineCache?.();
  } catch {
    /* ignore */
  }
}

export type FetchAlbaPostingsOpts = {
  signal?: AbortSignal;
  /** false — 오프라인 캐시 유지 (폴링·silent 기본) */
  clearOfflineCache?: boolean;
  /** true — live list 캐시 무효화 후 GET */
  bustLiveCache?: boolean;
};

/** 아르바이트 원글 목록 */
async function fetchAlbaPostings(
  opts?: FetchAlbaPostingsOpts,
): Promise<AlbaPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  if (opts?.bustLiveCache) {
    invalidateAlbaJobsListLiveCache();
  }
  const raw = await albaRepo.getAlbaPostings({
    signal: opts?.signal,
    bustLiveCache: opts?.bustLiveCache === true || opts?.clearOfflineCache === true,
  });
  const rows = raw as AlbaPostingRow[];
  reconcileLocalDeleteBlocklistWithServerRows(rows as Record<string, unknown>[]);
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    albaListingFromApi(reconcileRecruitOriginListingState(r as Record<string, unknown>)),
  ) as AlbaPostingRow[];
}

async function fetchAlbaMatchHistories(
  opts?: FetchAlbaPostingsOpts,
): Promise<AlbaPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  const raw = await albaRepo.getMatchHistories({
    signal: opts?.signal,
  });
  const rows = raw as AlbaPostingRow[];
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    albaMatchFromApi(r as Record<string, unknown>),
  ) as unknown as AlbaPostingRow[];
}

async function fetchAlbaPostingDetail(
  id: string,
  opts?: { signal?: AbortSignal },
): Promise<AlbaPostingRow> {
  return fetchAlbaListingDetail(id, { signal: opts?.signal });
}

/** 로컬 MH·원글 patch 생성 (서버 동기화 전 UI 선반영용) */
function prepareAlbaMatchConfirm(
  job: AlbaPostingRow,
  viewer: AlbaMatchConfirmViewer,
): AlbaMatchConfirmResult {
  return buildAlbaMatchConfirmPayload(job, viewer);
}

async function deleteAlbaPosting(
  row: AlbaPostingRow,
): Promise<{ ok: boolean }> {
  settleAlbaRegisterHoldOnDelete(row as Record<string, unknown>);
  const id = String((row as any).id ?? '').trim();
  if (!id) return { ok: false };
  const receipt = String((row as any).listingReceiptNo || '').trim();
  try {
    await albaRepo.deleteAlbaListing(id);
  } catch {
    return { ok: false };
  }
  if (id) markJobDeletedLocally(id);
  if (receipt) markListingReceiptDeletedLocally(receipt);
  if (receipt && albaRepo.purgeByListingReceipt) {
    try {
      await albaRepo.purgeByListingReceipt(receipt, { originJobId: id });
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[albaApi] purgeByListingReceipt failed', { status, receipt, id, e });
      /* 원글 DELETE 성공 시 목록 갱신은 진행 — MH 잔존 시 폴링으로 복구 가능 */
    }
  }
  invalidateAlbaJobsListLiveCache();
  safeNotifyJobsListRefresh('아르바이트');
  return { ok: true };
}

export type PurgeAlbaByReceiptOpts = {
  /** false — 로컬 blocklist·캐시만 */
  server?: boolean;
  /** 접수번호·MH 연결 보조 — 서버 purge 시 원글 id */
  originJobId?: string | number;
};

/** 접수번호 기준 원글·연결 MH 로컬 차단 + (권한 있을 때만) 서버 purge */
async function purgeAlbaByListingReceipt(
  listingReceiptNo: string,
  opts?: PurgeAlbaByReceiptOpts,
): Promise<{ removed: number }> {
  const receipt = String(listingReceiptNo || '').trim();
  if (!receipt) return { removed: 0 };
  markListingReceiptDeletedLocally(receipt);
  clearOfflineCache();
  let removed = 0;
  const tryServer = opts?.server !== false;
  if (tryServer && albaRepo.purgeByListingReceipt) {
    try {
      const r = await albaRepo.purgeByListingReceipt(receipt, opts?.originJobId
        ? { originJobId: opts.originJobId }
        : undefined);
      removed = Number(r?.removed ?? 0);
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[albaApi] purgeByListingReceipt server failed', { status, receipt, e });
    }
  }
  safeNotifyJobsListRefresh('아르바이트');
  return { removed };
}

export const albaApi = {
  clearOfflineCache,
  fetchAlbaPostings,
  fetchAlbaMatchHistories,
  fetchAlbaPostingDetail,
  fetchAlbaListingDetail,
  prepareAlbaMatchConfirm,
  deleteAlbaPosting,
  purgeAlbaByListingReceipt,
};

export {
  clearOfflineCache,
  fetchAlbaPostings,
  fetchAlbaMatchHistories,
  fetchAlbaPostingDetail,
  fetchAlbaListingDetail,
  prepareAlbaMatchConfirm,
  deleteAlbaPosting,
  purgeAlbaByListingReceipt,
};
