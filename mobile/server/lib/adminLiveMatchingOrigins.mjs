/**
 * PC 관리자 실시간매칭 — 모바일 4메뉴 GET 과 동일한 DB·세그먼트로 원글을 읽습니다.
 * (guin=readGuinJobsList, daily/alba=_full, gujik=seeker + filterJobsListForMenuSegment)
 */
import {
  ERRAND_CATEGORY_CANONICAL,
  isErrandCategoryRow,
} from '../../services/errand/errandMatchHistoryRules.mjs';
import { readGuinJobsList } from './guin/guinDbOps.mjs';
import { readJobsListNarrow } from './readJobsListNarrow.mjs';
import { filterJobsListForMenuSegment } from './fiveMenuApiAliases.mjs';
import { jobToMenuKey } from './jobToMenuKey.mjs';
import { isRecruitAdminLiveMatchingListVisible } from './recruitUiCanonical.mjs';
import { isJobSoftDeleted } from './jobsSoftDelete.mjs';

const LIVE_MENU_SCOPES = [
  { scope: 'recruit', menuKey: 'guin', wantType: 'posting', segment: 'guin' },
  { scope: 'search', menuKey: 'gujik', wantType: 'seeker', segment: 'gujik' },
  { scope: 'daily', menuKey: 'daily', wantType: '_full', segment: 'daily' },
  { scope: 'alba', menuKey: 'alba', wantType: '_full', segment: 'alba' },
];

function rowUpdatedMs(row) {
  return Date.parse(String(row?.updatedAt || row?.createdAt || 0)) || 0;
}

/**
 * 접수번호·id 중복 제거 — canonical menu(scope)와 일치하는 행 우선, 없으면 최신 updatedAt.
 * @param {Array<{ job: Record<string, unknown>, scope: string }>} tagged
 */
export function dedupeTaggedRecruitLiveOrigins(tagged) {
  if (!Array.isArray(tagged)) return [];
  const groups = new Map();

  for (const entry of tagged) {
    const j = entry?.job;
    const scope = String(entry?.scope || '').trim();
    if (!j || typeof j !== 'object' || j.isMatchHistory === true || !j.id) continue;
    const receipt = String(j.listingReceiptNo || '').trim();
    const key = receipt ? `r:${receipt}` : `id:${j.id}`;
    const list = groups.get(key) || [];
    list.push({ job: j, scope });
    groups.set(key, list);
  }

  const out = [];
  for (const list of groups.values()) {
    const hasDeletedOrArchived = list.some(
      ({ job }) =>
        isJobSoftDeleted(job) ||
        job.archivedToAdminRealtime === true ||
        String(job.archivedToAdminRealtime || '').toLowerCase() === 'true',
    );
    if (hasDeletedOrArchived) continue;

    const liveOnly = list.filter(
      ({ job }) =>
        !isJobSoftDeleted(job) &&
        job.archivedToAdminRealtime !== true &&
        String(job.archivedToAdminRealtime || '').toLowerCase() !== 'true',
    );
    if (!liveOnly.length) continue;

    const canonical = liveOnly.filter(({ job, scope }) => jobToMenuKey(job) === scope);
    const pickFrom = canonical.length ? canonical : liveOnly;
    pickFrom.sort((a, b) => rowUpdatedMs(b.job) - rowUpdatedMs(a.job));
    const winner = pickFrom[0]?.job;
    if (!winner || isJobSoftDeleted(winner)) continue;
    out.push(winner);
  }
  return out;
}

/**
 * @param {{
 *   narrowDeps: Parameters<typeof readJobsListNarrow>[0] | null;
 *   readGuinJobsListFn?: typeof readGuinJobsList;
 * }} deps
 */
export async function readRecruitLiveMatchingOriginsLikeMobile(deps) {
  const { narrowDeps, readGuinJobsListFn = readGuinJobsList } = deps || {};
  const tagged = [];

  try {
    let guinRows = await readGuinJobsListFn();
    if (!guinRows.length && narrowDeps) {
      const part = await readJobsListNarrow(narrowDeps, 'recruit', 'posting');
      guinRows = filterJobsListForMenuSegment(part, 'guin', isErrandCategoryRow);
    }
    for (const j of guinRows) {
      if (!j || j.isMatchHistory) continue;
      tagged.push({ job: j, scope: 'recruit' });
    }
  } catch (guinErr) {
    console.warn('[admin/live-matching] readGuinJobsList failed', guinErr?.message || guinErr);
    if (narrowDeps) {
      try {
        const part = await readJobsListNarrow(narrowDeps, 'recruit', 'posting');
        const filtered = filterJobsListForMenuSegment(part, 'guin', isErrandCategoryRow);
        for (const j of filtered) {
          if (!j || j.isMatchHistory) continue;
          tagged.push({ job: j, scope: 'recruit' });
        }
      } catch (narrowErr) {
        console.warn('[admin/live-matching] guin narrow fallback failed', narrowErr?.message || narrowErr);
      }
    }
  }

  if (narrowDeps) {
    for (const { scope, menuKey, wantType, segment } of LIVE_MENU_SCOPES) {
      if (scope === 'recruit') continue;
      try {
        const part = await readJobsListNarrow(narrowDeps, menuKey, wantType);
        const filtered = filterJobsListForMenuSegment(part, segment, isErrandCategoryRow);
        for (const j of filtered) {
          if (!j || j.isMatchHistory) continue;
          tagged.push({ job: j, scope });
        }
      } catch (narrowErr) {
        console.warn(
          `[admin/live-matching] narrow read failed for ${menuKey}/${wantType}`,
          narrowErr?.message || narrowErr,
        );
      }
    }
  }

  return dedupeTaggedRecruitLiveOrigins(tagged);
}

/** @param {Record<string, unknown>[]} origins @param {number} [nowMs] */
export function filterRecruitLiveMatchingVisibleOrigins(origins, nowMs = Date.now()) {
  if (!Array.isArray(origins)) return [];
  return origins.filter((j) => isRecruitAdminLiveMatchingListVisible(j, nowMs));
}

/** PC 관리자·모바일 실시간매칭 — 메뉴별(구인/구직/일당/아르바이트) 분류 */
export function classifyRecruitLiveMatchingMenuType(job) {
  if (!job || typeof job !== 'object') return '구인';
  const page = String(job.matchSourcePage || job.page || job.category || '').trim();
  if (page === '구직' || String(job.type || '').trim() === 'seeker') return '구직';
  if (page === '일당') return '일당';
  if (page === '아르바이트') return '아르바이트';
  const emp = String(job.employmentType || '').trim();
  const pay = String(job.payType || '').trim();
  if (emp.includes('일당') || pay.includes('일당')) return '일당';
  if (emp.includes('아르바이트') || emp.includes('알바')) return '아르바이트';
  return '구인';
}

export { LIVE_MENU_SCOPES };
