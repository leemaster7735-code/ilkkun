/**
 * 구인·매칭내역 목록 — 단말 캐시·pending 세션 정리 (PC 웹 vs APK 불일치 완화).
 */
import { guinRepo } from '../repositories/guinRepo';

const OFFLINE_PREFIX = 'ilkkun_offline:jobs_';
const NATIVE_PURGE_ONCE_KEY = 'ilkkun_native_jobs_cache_purge_v1';

export function clearJobsClientCaches(): number {
  let n = 0;
  try {
    n = guinRepo.clearOfflineCache?.() ?? 0;
  } catch {
    /* ignore */
  }
  if (typeof window === 'undefined') return n;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(OFFLINE_PREFIX)) toRemove.push(k);
    }
    for (const k of toRemove) window.localStorage.removeItem(k);
    window.sessionStorage.removeItem(NATIVE_PURGE_ONCE_KEY);
  } catch {
    /* ignore */
  }
  return n;
}
