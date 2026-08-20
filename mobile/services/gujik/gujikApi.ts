/**
 * 구직 페이지 전용 API — `gujikRepo`·엔드포인트를 이 파일에서만 감쌉니다.
 */
import { gujikRepo, invalidateGujikJobsListLiveCache } from './gujikRepoAccess';
import {
  filterOutDeletedJobs,
  markJobDeletedLocally,
  markListingReceiptDeletedLocally,
  reconcileLocalDeleteBlocklistWithServerRows,
} from './gujikDeletedJobs';
import { reconcileRecruitOriginListingState } from './gujikMatchHelpers';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import type { GujikPostingRow } from './gujikTypes';
import { gujikListingFromApi, gujikMatchFromApi } from './gujikDomain';
import { settleGujikRegisterHoldOnDelete } from './gujikRegister';
import {
  buildGujikMatchConfirmPayload,
  type GujikMatchConfirmResult,
  type GujikMatchConfirmViewer,
} from './gujikMatchConfirm';

function isGujikOriginRow(row: Record<string, unknown>): boolean {
  if ((row as any).isMatchHistory) return false;
  const t = String((row as any).type || '').trim();
  return t === 'posting' || t === '';
}

function clearOfflineCache(): void {
  try {
    gujikRepo.clearOfflineCache?.();
  } catch {
    /* ignore */
  }
}

export type FetchGujikPostingsOpts = {
  signal?: AbortSignal;
  /** false — 오프라인 캐시 유지 (폴링·silent 기본) */
  clearOfflineCache?: boolean;
  /** true — live list 캐시 무효화 후 GET */
  bustLiveCache?: boolean;
};

/** 구직 원글 목록 */
async function fetchGujikPostings(
  opts?: FetchGujikPostingsOpts,
): Promise<GujikPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  if (opts?.bustLiveCache) {
    invalidateGujikJobsListLiveCache();
  }
  const raw = await gujikRepo.getGujikSeekerList({
    signal: opts?.signal,
    bustLiveCache: opts?.bustLiveCache === true || opts?.clearOfflineCache === true,
  });
  const rows = raw as GujikPostingRow[];
  reconcileLocalDeleteBlocklistWithServerRows(rows as Record<string, unknown>[]);
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    gujikListingFromApi(reconcileRecruitOriginListingState(r as Record<string, unknown>)),
  ) as GujikPostingRow[];
}

async function fetchGujikMatchHistories(
  opts?: FetchGujikPostingsOpts,
): Promise<GujikPostingRow[]> {
  if (opts?.clearOfflineCache === true) {
    clearOfflineCache();
  }
  const raw = await gujikRepo.getMatchHistories({
    signal: opts?.signal,
  });
  const rows = raw as GujikPostingRow[];
  return filterOutDeletedJobs(rows as Record<string, unknown>[]).map((r) =>
    gujikMatchFromApi(r as Record<string, unknown>),
  ) as unknown as GujikPostingRow[];
}

import { fetchGujikListingDetail } from './gujikListingDetail';

async function fetchGujikPostingDetail(id: string): Promise<GujikPostingRow> {
  return fetchGujikListingDetail(id);
}

/** 로컬 MH·원글 patch 생성 (서버 동기화 전 UI 선반영용) */
function prepareGujikMatchConfirm(
  job: GujikPostingRow,
  viewer: GujikMatchConfirmViewer,
): GujikMatchConfirmResult {
  return buildGujikMatchConfirmPayload(job, viewer);
}

async function deleteGujikPosting(
  row: GujikPostingRow,
): Promise<{ ok: boolean }> {
  settleGujikRegisterHoldOnDelete(row as Record<string, unknown>);
  const id = String((row as any).id ?? '').trim();
  if (!id) return { ok: false };
  const receipt = String((row as any).listingReceiptNo || '').trim();
  try {
    await gujikRepo.deleteGujikListing(id);
  } catch {
    return { ok: false };
  }
  if (id) markJobDeletedLocally(id);
  if (receipt) markListingReceiptDeletedLocally(receipt);
  if (receipt && gujikRepo.purgeByListingReceipt) {
    try {
      await gujikRepo.purgeByListingReceipt(receipt, { originJobId: id });
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[gujikApi] purgeByListingReceipt failed', { status, receipt, id, e });
      /* 원글 DELETE 성공 시 목록 갱신은 진행 — MH 잔존 시 폴링으로 복구 가능 */
    }
  }
  invalidateGujikJobsListLiveCache();
  safeNotifyJobsListRefresh('구직');
  return { ok: true };
}

export type PurgeGujikByReceiptOpts = {
  /** false — 로컬 blocklist·캐시만 */
  server?: boolean;
  /** 접수번호·MH 연결 보조 — 서버 purge 시 원글 id */
  originJobId?: string | number;
};

/** 접수번호 기준 원글·연결 MH 로컬 차단 + (권한 있을 때만) 서버 purge */
async function purgeGujikByListingReceipt(
  listingReceiptNo: string,
  opts?: PurgeGujikByReceiptOpts,
): Promise<{ removed: number }> {
  const receipt = String(listingReceiptNo || '').trim();
  if (!receipt) return { removed: 0 };
  markListingReceiptDeletedLocally(receipt);
  clearOfflineCache();
  let removed = 0;
  const tryServer = opts?.server !== false;
  if (tryServer && gujikRepo.purgeByListingReceipt) {
    try {
      const r = await gujikRepo.purgeByListingReceipt(receipt, opts?.originJobId
        ? { originJobId: opts.originJobId }
        : undefined);
      removed = Number(r?.removed ?? 0);
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      console.warn('[gujikApi] purgeByListingReceipt server failed', { status, receipt, e });
    }
  }
  safeNotifyJobsListRefresh('구직');
  return { removed };
}

export const gujikApi = {
  clearOfflineCache,
  fetchGujikPostings,
  fetchGujikMatchHistories,
  fetchGujikPostingDetail,
  prepareGujikMatchConfirm,
  deleteGujikPosting,
  purgeGujikByListingReceipt,
};

export {
  clearOfflineCache,
  fetchGujikPostings,
  fetchGujikMatchHistories,
  fetchGujikPostingDetail,
  prepareGujikMatchConfirm,
  deleteGujikPosting,
  purgeGujikByListingReceipt,
};
