/**
 * 일당 페이지 전용 API — `dailyWageRepo`·엔드포인트를 이 파일에서만 감쌉니다.
 */
import { dailyWageRepo, invalidateDailyJobsListLiveCache } from './dailyRepoAccess';
import {
  filterOutDeletedJobs,
  markJobDeletedLocally,
  markListingReceiptDeletedLocally,
  reconcileLocalDeleteBlocklistWithServerRows,
} from './dailyDeletedJobs';
import { reconcileRecruitOriginListingState } from './dailyMatchHelpers';
import { safeNotifyJobsListRefresh } from './dailyListRefresh';
import type { DailyPostingRow } from './dailyTypes';
import { dailyListingFromApi, dailyMatchFromApi } from './dailyDomain';
import { fetchDailyListingDetail } from './dailyListingDetail';
import { settleDailyRegisterHoldOnDelete } from './dailyRegister';
import {
  buildDailyMatchConfirmPayload,
  type DailyMatchConfirmResult,
  type DailyMatchConfirmViewer,
} from './dailyMatchConfirm';

function isDailyOriginRow(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === '';
}

function clearOfflineCache(): void {
  try {
    dailyWageRepo.clearOfflineCache?.();
  } catch {
    /* ignore */
  }
}

export type FetchDailyPostingsOpts = {
  signal?: AbortSignal;
  /** false — 오프라인 캐시 유지 (폴링·silent 기본) */
  clearOfflineCache?: boolean;
  /** true — live list 캐시 무효화 후 GET */
  bustLiveCache?: boolean;
};

/** 일당 원글 목록 */
async function fetchDailyPostings(
  opts?: FetchDailyPostingsOpts,
): Promise<DailyPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  if (opts?.bustLiveCache) {
    invalidateDailyJobsListLiveCache();
  }
  const raw = await dailyWageRepo.getDailyWageList({
    signal: opts?.signal,
    bustLiveCache: opts?.bustLiveCache === true || opts?.clearOfflineCache === true,
  });
  const rows = raw as DailyPostingRow[];
  reconcileLocalDeleteBlocklistWithServerRows(rows as Record<string, unknown>[]);
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    dailyListingFromApi(reconcileRecruitOriginListingState(r as Record<string, unknown>)),
  ) as DailyPostingRow[];
}

async function fetchDailyMatchHistories(
  opts?: FetchDailyPostingsOpts,
): Promise<DailyPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  const raw = await dailyWageRepo.getMatchHistories({
    signal: opts?.signal,
  });
  const rows = raw as DailyPostingRow[];
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    dailyMatchFromApi(r as Record<string, unknown>),
  ) as unknown as DailyPostingRow[];
}

async function fetchDailyPostingDetail(id: string): Promise<DailyPostingRow> {
  return fetchDailyListingDetail(id);
}

/** 로컬 MH·원글 patch 생성 (서버 동기화 전 UI 선반영용) */
function prepareDailyMatchConfirm(
  job: DailyPostingRow,
  viewer: DailyMatchConfirmViewer,
): DailyMatchConfirmResult {
  return buildDailyMatchConfirmPayload(job, viewer);
}

async function deleteDailyPosting(
  row: DailyPostingRow,
): Promise<{ ok: boolean }> {
  settleDailyRegisterHoldOnDelete(row as Record<string, unknown>);
  const id = String((row as any).id ?? '').trim();
  if (!id) return { ok: false };
  const receipt = String((row as any).listingReceiptNo || '').trim();
  try {
    await dailyWageRepo.deleteDailyWageListing(id);
  } catch {
    return { ok: false };
  }
  if (id) markJobDeletedLocally(id);
  if (receipt) markListingReceiptDeletedLocally(receipt);
  if (receipt && dailyWageRepo.purgeByListingReceipt) {
    try {
      await dailyWageRepo.purgeByListingReceipt(receipt, { originJobId: id });
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[dailyApi] purgeByListingReceipt failed', { status, receipt, id, e });
      /* 원글 DELETE 성공 시 목록 갱신은 진행 — MH 잔존 시 폴링으로 복구 가능 */
    }
  }
  invalidateDailyJobsListLiveCache();
  safeNotifyJobsListRefresh('일당');
  return { ok: true };
}

export type PurgeDailyByReceiptOpts = {
  /** false — 로컬 blocklist·캐시만 */
  server?: boolean;
  /** 접수번호·MH 연결 보조 — 서버 purge 시 원글 id */
  originJobId?: string | number;
};

/** 접수번호 기준 원글·연결 MH 로컬 차단 + (권한 있을 때만) 서버 purge */
async function purgeDailyByListingReceipt(
  listingReceiptNo: string,
  opts?: PurgeDailyByReceiptOpts,
): Promise<{ removed: number }> {
  const receipt = String(listingReceiptNo || '').trim();
  if (!receipt) return { removed: 0 };
  markListingReceiptDeletedLocally(receipt);
  clearOfflineCache();
  let removed = 0;
  const tryServer = opts?.server !== false;
  if (tryServer && dailyWageRepo.purgeByListingReceipt) {
    try {
      const r = await dailyWageRepo.purgeByListingReceipt(receipt, opts?.originJobId
        ? { originJobId: opts.originJobId }
        : undefined);
      removed = Number(r?.removed ?? 0);
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[dailyApi] purgeByListingReceipt server failed', { status, receipt, e });
    }
  }
  safeNotifyJobsListRefresh('일당');
  return { removed };
}

export const dailyApi = {
  clearOfflineCache,
  fetchDailyPostings,
  fetchDailyMatchHistories,
  fetchDailyPostingDetail,
  fetchDailyListingDetail,
  prepareDailyMatchConfirm,
  deleteDailyPosting,
  purgeDailyByListingReceipt,
};

export {
  clearOfflineCache,
  fetchDailyPostings,
  fetchDailyMatchHistories,
  fetchDailyPostingDetail,
  fetchDailyListingDetail,
  prepareDailyMatchConfirm,
  deleteDailyPosting,
  purgeDailyByListingReceipt,
};
