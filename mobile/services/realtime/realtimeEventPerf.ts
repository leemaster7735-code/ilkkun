/**
 * SSE 이벤트 처리 — 지연 측정·배치·스로틀 (CPU 부하 완화).
 */
import { reportMenuPerfSample } from '../perf/menuPerfReporter';
import {
  isMenuPerfConsoleVerbose,
  isMenuPerfServerReportEnabled,
  MENU_PERF_SSE_CONSOLE_MS,
} from '../perf/menuPerfMode';

export type JobsListRefreshPayload = {
  reason?: string;
  eventType?: string;
  jobId?: string;
  menuKey?: string;
  action?: 'refresh' | 'delete' | 'cancel';
  originId?: string;
};

const LOG_THRESHOLD_MS = MENU_PERF_SSE_CONSOLE_MS;

export function shouldLogRealtimePerf(): boolean {
  return isMenuPerfConsoleVerbose();
}

export function measureRealtimeHandler(
  eventType: string,
  menuKey: string | undefined,
  fn: () => void,
): void {
  const t0 =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  fn();
  const ms =
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()) - t0;
  const trace = isMenuPerfConsoleVerbose() || isMenuPerfServerReportEnabled();
  if (!trace) return;
  if (isMenuPerfConsoleVerbose() && ms >= LOG_THRESHOLD_MS) {
    console.info(
      `[realtime-perf] ${eventType} menu=${menuKey || '*'} ${ms.toFixed(1)}ms`,
    );
  }
  reportMenuPerfSample({
    source: 'realtime',
    menuKey: menuKey || 'legacy',
    label: eventType,
    ms,
  });
}

type JobsRefreshJob = {
  payload: JobsListRefreshPayload;
  run: () => void;
  at: number;
};

const jobsRefreshPending = new Map<string, JobsRefreshJob>();
let jobsRefreshTimer: ReturnType<typeof setTimeout> | null = null;
const JOBS_REFRESH_BATCH_MS = 120;
const JOBS_REFRESH_THROTTLE_MS = 60;
const JOBS_REFRESH_PENDING_MAX = 128;

function jobsRefreshKey(payload: JobsListRefreshPayload): string {
  const mk = String(payload.menuKey || '').trim() || '__legacy__';
  const jobId = String(payload.jobId || '').trim();
  const action = String(payload.action || 'refresh').trim();
  const reason = String(payload.reason || '').trim().slice(0, 48);
  return `${mk}|${action}|${jobId}|${reason}`;
}

function capJobsRefreshPending(): void {
  while (jobsRefreshPending.size > JOBS_REFRESH_PENDING_MAX) {
    const oldest = jobsRefreshPending.keys().next().value as string | undefined;
    if (!oldest) break;
    jobsRefreshPending.delete(oldest);
  }
}

/** 동일 menuKey·jobId 이벤트를 배치·스로틀 — 즉시 중복 연산 생략 */
export function scheduleBatchedJobsListRefresh(
  payload: JobsListRefreshPayload,
  run: () => void,
): void {
  const key = jobsRefreshKey(payload);
  const now =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const prev = jobsRefreshPending.get(key);
  if (prev && now - prev.at < JOBS_REFRESH_THROTTLE_MS) {
    jobsRefreshPending.set(key, { payload, run, at: now });
    capJobsRefreshPending();
    return;
  }
  jobsRefreshPending.set(key, { payload, run, at: now });
  capJobsRefreshPending();
  if (jobsRefreshTimer != null) return;
  jobsRefreshTimer = setTimeout(() => {
    jobsRefreshTimer = null;
    const batch = [...jobsRefreshPending.values()];
    jobsRefreshPending.clear();
    const seenMk = new Set<string>();
    for (const job of batch) {
      const mk = String(job.payload.menuKey || '').trim() || '__legacy__';
      if (seenMk.has(mk) && mk !== '__legacy__') continue;
      seenMk.add(mk);
      const menuKey = mk === '__legacy__' ? undefined : mk;
      measureRealtimeHandler('jobs_list_refresh', menuKey, job.run);
    }
  }, JOBS_REFRESH_BATCH_MS);
}

type MhSyncJob = { signature: string; run: () => void; at: number };

let mhSyncPending: MhSyncJob | null = null;
let mhSyncTimer: ReturnType<typeof setTimeout> | null = null;
const MH_SYNC_BATCH_MS = 80;
const MH_SYNC_THROTTLE_MS = 40;

export function scheduleThrottledRecruitMhSync(
  signature: string,
  run: () => void,
): void {
  const now =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  if (
    mhSyncPending &&
    mhSyncPending.signature === signature &&
    now - mhSyncPending.at < MH_SYNC_THROTTLE_MS
  ) {
    mhSyncPending = { signature, run, at: now };
    return;
  }
  mhSyncPending = { signature, run, at: now };
  if (mhSyncTimer != null) return;
  mhSyncTimer = setTimeout(() => {
    mhSyncTimer = null;
    const job = mhSyncPending;
    mhSyncPending = null;
    if (!job) return;
    measureRealtimeHandler('recruit_mh_sync', 'match', job.run);
  }, MH_SYNC_BATCH_MS);
}
