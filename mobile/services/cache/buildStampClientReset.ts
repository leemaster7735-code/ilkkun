/**
 * 배포 빌드 스탬프가 바뀌면 브라우저에 남은 구 목록·오프라인 캐시를 비웁니다.
 * (APK 재설치와 달리 모바일 웹은 localStorage·sessionStorage·SW Cache 가 유지됨)
 */
import { offlineStore } from '../storage/offlineStore';
import { invalidateGuinJobsListLiveCache } from '../repositories/guinRepo';
import { invalidateGujikJobsListLiveCache } from '../repositories/gujikRepo';
import { invalidateDailyJobsListLiveCache } from '../repositories/dailyWageRepo';
import { invalidateAlbaJobsListLiveCache } from '../repositories/albaRepo';

const BUILD_KEY = 'ilkkun_client_build_stamp';

const SESSION_KEYS_ON_BUILD_BUMP = [
  'ilkkun_guin_v2_postings_v1',
  'ilkkun_gujik_v2_postings_v1',
  'ilkkun_daily_v2_postings_v1',
  'ilkkun_alba_v2_postings_v1',
] as const;

export function applyBuildStampClientCacheReset(): boolean {
  if (typeof window === 'undefined') return false;
  const build = String((window as unknown as { __ILKKUN_BUILD__?: string }).__ILKKUN_BUILD__ || '').trim();
  if (!build) return false;

  let prev = '';
  try {
    prev = String(sessionStorage.getItem(BUILD_KEY) || localStorage.getItem(BUILD_KEY) || '').trim();
  } catch {
    return false;
  }
  if (prev === build) return false;

  try {
    sessionStorage.setItem(BUILD_KEY, build);
    localStorage.setItem(BUILD_KEY, build);
  } catch {
    /* ignore */
  }

  try {
    offlineStore.clearByPrefix('offline_jobs_live_');
  } catch {
    /* ignore */
  }

  for (const k of SESSION_KEYS_ON_BUILD_BUMP) {
    try {
      sessionStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  }

  invalidateGuinJobsListLiveCache();
  invalidateGujikJobsListLiveCache();
  invalidateDailyJobsListLiveCache();
  invalidateAlbaJobsListLiveCache();

  return true;
}
