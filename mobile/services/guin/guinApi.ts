/**
 * 구인 페이지 전용 API — `guinRepo`·엔드포인트를 이 파일에서만 감쌉니다.
 */
import { guinRepo, invalidateGuinJobsListLiveCache } from './guinRepoAccess';
import { fetchGuinListingDetail } from './guinListingDetail';
import {
  filterOutDeletedJobs,
  markJobDeletedLocally,
  markListingReceiptDeletedLocally,
  reconcileLocalDeleteBlocklistWithServerRows,
} from './guinDeletedJobs';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import type { GuinPostingRow } from './guinTypes';
import { guinMatchFromApi } from './guinDomain';
import { settleGuinRegisterHoldOnDelete } from './guinRegister';
import {
  buildGuinMatchConfirmPayload,
  type GuinMatchConfirmResult,
  type GuinMatchViewer,
} from './guinMatchConfirm';

function isGuinPosting(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === '';
}

function clearOfflineCache(): void {
  try {
    guinRepo.clearOfflineCache?.();
    invalidateGuinJobsListLiveCache();
  } catch {
    /* ignore */
  }
}

export type FetchGuinPostingsOpts = {
  signal?: AbortSignal;
  /** false — 오프라인 캐시 유지 (폴링·silent 기본) */
  clearOfflineCache?: boolean;
  /** true — live list 캐시 무효화 후 GET */
  bustLiveCache?: boolean;
};

/** 구인 원글 목록 */
async function fetchGuinPostings(
  opts?: FetchGuinPostingsOpts,
): Promise<GuinPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  if (opts?.bustLiveCache) {
    invalidateGuinJobsListLiveCache();
  }
  const raw = await guinRepo.getJobsList({
    signal: opts?.signal,
    bustLiveCache: opts?.bustLiveCache === true || opts?.clearOfflineCache === true,
  });
  const rows = (raw as GuinPostingRow[]).filter((r) =>
    isGuinPosting(r as Record<string, unknown>),
  );
  if (opts?.bustLiveCache === true || opts?.clearOfflineCache === true) {
    reconcileLocalDeleteBlocklistWithServerRows(rows as Record<string, unknown>[]);
  }
  return filterOutDeletedJobs(rows as Record<string, unknown>[]) as GuinPostingRow[];
}

async function fetchGuinMatchHistories(
  opts?: FetchGuinPostingsOpts,
): Promise<GuinPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  const raw = await guinRepo.getMatchHistories({
    signal: opts?.signal,
  });
  const rows = raw as GuinPostingRow[];
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    guinMatchFromApi(r as Record<string, unknown>),
  ) as unknown as GuinPostingRow[];
}

async function fetchGuinPostingDetail(
  id: string,
  opts?: { signal?: AbortSignal },
): Promise<GuinPostingRow> {
  return fetchGuinListingDetail(id, { signal: opts?.signal });
}

/** 로컬 MH·원글 patch 생성 (서버 동기화 전 UI 선반영용) */
function prepareGuinMatchConfirm(
  job: GuinPostingRow,
  viewer: GuinMatchViewer,
): GuinMatchConfirmResult {
  return buildGuinMatchConfirmPayload(job, viewer);
}

async function deleteGuinPosting(
  row: GuinPostingRow,
): Promise<{ ok: boolean }> {
  settleGuinRegisterHoldOnDelete(row as Record<string, unknown>);
  const id = String((row as any).id ?? '').trim();
  if (!id) return { ok: false };
  const receipt = String((row as any).listingReceiptNo || '').trim();
  try {
    await guinRepo.deleteJob(id);
  } catch {
    return { ok: false };
  }
  if (id) markJobDeletedLocally(id);
  if (receipt) markListingReceiptDeletedLocally(receipt);
  const purge = (guinRepo as { purgeByListingReceipt?: (r: string) => Promise<{ removed?: number }> })
    .purgeByListingReceipt;
  if (receipt && purge) {
    try {
      await purge(receipt);
    } catch {
      /* 원글 DELETE 성공 시 목록 갱신은 진행 */
    }
  }
  return { ok: true };
}

export type PurgeGuinByReceiptOpts = {
  /** false — 로컬 blocklist·캐시만 (운영 접수번호·비소유자 403 방지) */
  server?: boolean;
};

/** 접수번호 기준 원글·연결 MH 로컬 차단 + (권한 있을 때만) 서버 purge */
async function purgeGuinByListingReceipt(
  listingReceiptNo: string,
  opts?: PurgeGuinByReceiptOpts,
): Promise<{ removed: number }> {
  const receipt = String(listingReceiptNo || '').trim();
  if (!receipt) return { removed: 0 };
  markListingReceiptDeletedLocally(receipt);
  clearOfflineCache();
  let removed = 0;
  const tryServer = opts?.server !== false;
  const purge = (guinRepo as { purgeByListingReceipt?: (r: string) => Promise<{ removed?: number }> })
    .purgeByListingReceipt;
  if (tryServer && purge) {
    try {
      const r = await purge(receipt);
      removed = Number(r?.removed ?? 0);
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      if (status === 403 || status === 401) {
        /* 비소유·미로그인 — 로컬 차단만 유지 */
      } else {
        console.warn('[guinApi] purgeByListingReceipt server failed', e);
      }
    }
  }
  safeNotifyJobsListRefresh('구인');
  return { removed };
}

export const guinApi = {
  clearOfflineCache,
  fetchGuinPostings,
  fetchGuinMatchHistories,
  fetchGuinPostingDetail,
  fetchGuinListingDetail,
  prepareGuinMatchConfirm,
  deleteGuinPosting,
  purgeGuinByListingReceipt,
};

export {
  clearOfflineCache,
  fetchGuinPostings,
  fetchGuinMatchHistories,
  fetchGuinPostingDetail,
  fetchGuinListingDetail,
  prepareGuinMatchConfirm,
  deleteGuinPosting,
  purgeGuinByListingReceipt,
};
