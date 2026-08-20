/**
 * 대시보드·stats 용 job 카운터 — registrationRoutes.mjs 호환.
 * (서버 구버전 registrationRoutes 가 이 모듈을 import)
 */
import { readJobsFile } from './jobUtils.mjs';
import { countRecruitMatchingInProgressJobs } from './recruitUiCanonical.mjs';

export { countRecruitMatchingInProgressJobs };

/** @param {{ readJobsFile?: () => Promise<unknown[]> }} [deps] */
export async function countLiveMatchingJobs(deps = {}) {
  const read = typeof deps.readJobsFile === 'function' ? deps.readJobsFile : readJobsFile;
  try {
    const jobs = await read();
    return countRecruitMatchingInProgressJobs(jobs);
  } catch {
    return 0;
  }
}

/** registrationRoutes 구버전 export 이름 호환 */
export const countLiveMatches = countLiveMatchingJobs;
export const resolveLiveMatchCount = countLiveMatchingJobs;
export const countDashboardLiveMatches = countLiveMatchingJobs;
