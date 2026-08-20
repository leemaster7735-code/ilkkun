/** 구인·구직 등 목록 — 등록·수정 후 다른 탭·다른 사용자 화면을 빨리 맞추기 위한 신호 */
export const JOBS_LIST_REFRESH_BC = 'ilkkun_jobs_list_refresh_v1';

export type JobsListRefreshDetail = {
  page?: string;
  at?: number;
  /** true면 등록 탭은 낙관적 반영만 하고 전체 재조회 생략(캐시 지연 역행 방지) */
  skipSameTabRefetch?: boolean;
  bustLiveCache?: boolean;
  bustMatchHistory?: boolean;
};

export type JobsListRefreshOptions = {
  /** true면 400ms 디바운스 없이 즉시 전파 */
  immediate?: boolean;
  skipSameTabRefetch?: boolean;
  bustLiveCache?: boolean;
  bustMatchHistory?: boolean;
};

const REFRESH_DEBOUNCE_MS = 80;
let refreshDebounceTimer: ReturnType<typeof setTimeout> | null = null;
const refreshDebounceQueue: JobsListRefreshOptions & { page?: string }[] = [];

function dispatchJobsListRefresh(page?: string, opts?: JobsListRefreshOptions): void {
  if (typeof window === 'undefined') return;
  const detail: JobsListRefreshDetail = {
    page: page ? String(page).trim() : undefined,
    at: Date.now(),
    skipSameTabRefetch: opts?.skipSameTabRefetch === true,
    bustLiveCache: opts?.bustLiveCache === true,
    bustMatchHistory: opts?.bustMatchHistory === true,
  };
  try {
    window.dispatchEvent(new CustomEvent('ilkkun_jobs_list_refresh', { detail }));
  } catch {
    /* ignore */
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(JOBS_LIST_REFRESH_BC);
      bc.postMessage(detail);
      bc.close();
    }
  } catch {
    /* ignore */
  }
}

export function notifyJobsListRefresh(page?: string, opts?: JobsListRefreshOptions): void {
  if (opts?.immediate) {
    dispatchJobsListRefresh(page, opts);
    return;
  }
  scheduleJobsListRefresh(page, opts);
}

/** 연속 notify(확정·취소·invalidate 직후)를 한 번의 loadData 로 합칩니다. */
function scheduleJobsListRefresh(page?: string, opts?: JobsListRefreshOptions): void {
  if (typeof window === 'undefined') {
    dispatchJobsListRefresh(page, opts);
    return;
  }
  refreshDebounceQueue.push({ page, ...opts });
  if (refreshDebounceTimer != null) {
    clearTimeout(refreshDebounceTimer);
  }
  refreshDebounceTimer = setTimeout(() => {
    refreshDebounceTimer = null;
    const batch = [...refreshDebounceQueue];
    refreshDebounceQueue.length = 0;
    if (batch.length === 0) {
      dispatchJobsListRefresh();
      return;
    }
    for (const item of batch) {
      dispatchJobsListRefresh(item.page, item);
    }
  }, REFRESH_DEBOUNCE_MS);
}

/** purge·삭제 후 ReferenceError 로 전체 스크립트가 멈추지 않도록 */
export function safeNotifyJobsListRefresh(page?: string, opts?: JobsListRefreshOptions): void {
  try {
    notifyJobsListRefresh(page, opts);
  } catch (e) {
    console.warn('[jobsListRefresh] notify failed', e);
  }
}
