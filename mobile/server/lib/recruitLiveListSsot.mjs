/**
 * 구인·구직·일당·아르바이트 라이브 목록 SSOT.
 * 모바일 4메뉴 GET 과 PC 관리자 실시간매칭이 동일한 원글 집합을 쓰도록 합니다.
 */
import { getRemoteConfigPool, jobFromPgRow, useMobileJobsIsolationStorage } from './dbUtils.mjs';
import {
  readRecruitLiveMatchingOriginsLikeMobile,
  filterRecruitLiveMatchingVisibleOrigins,
} from './adminLiveMatchingOrigins.mjs';
import { filterJobsListForMenuSegment } from './fiveMenuApiAliases.mjs';
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';

export const RECRUIT_LIVE_MENU_SEGMENTS = ['guin', 'gujik', 'daily', 'alba'];

/** @param {{ getRemoteConfigPool?: () => import('pg').Pool | null }} [jobsStorageDeps] */
export function buildRecruitLiveNarrowDeps(jobsStorageDeps = { getRemoteConfigPool }) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  return {
    pool,
    jobFromPgRow,
    useIsolation: () => useMobileJobsIsolationStorage(jobsStorageDeps),
    useByMenu: async () => false,
  };
}

/** @param {{ getRemoteConfigPool?: () => import('pg').Pool | null }} [jobsStorageDeps] */
export async function resolveRecruitLiveNarrowDeps(jobsStorageDeps = { getRemoteConfigPool }) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  return buildRecruitLiveNarrowDeps(jobsStorageDeps);
}

/**
 * PC 관리자 실시간매칭 — 접수번호 중복 제거·가시성 필터 후 전체 원글.
 * @param {{ getRemoteConfigPool?: () => import('pg').Pool | null }} [jobsStorageDeps]
 */
export async function readRecruitLiveMatchingAllSsot(jobsStorageDeps = { getRemoteConfigPool }) {
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  const narrowDeps = await resolveRecruitLiveNarrowDeps(jobsStorageDeps);
  const origins = await readRecruitLiveMatchingOriginsLikeMobile({ narrowDeps });
  return filterRecruitLiveMatchingVisibleOrigins(origins);
}

/**
 * 모바일 메뉴별 라이브 목록 — 관리자와 동일 SSOT 후 세그먼트만 분기.
 * @param {'guin'|'gujik'|'daily'|'alba'} segment
 * @param {{ getRemoteConfigPool?: () => import('pg').Pool | null }} [jobsStorageDeps]
 */
export async function readRecruitMenuLiveListSsot(segment, jobsStorageDeps = { getRemoteConfigPool }) {
  const visible = await readRecruitLiveMatchingAllSsot(jobsStorageDeps);
  const seg = String(segment || '').trim();
  if (!seg || !RECRUIT_LIVE_MENU_SEGMENTS.includes(seg)) return visible;
  return filterJobsListForMenuSegment(visible, seg, isErrandCategoryRow);
}
