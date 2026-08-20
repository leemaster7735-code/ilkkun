/**
 * 구인·구직·일당·아르바이트 테스트 데이터 일괄 삭제 (원글 + MH).
 */
import { purgeAllMatchHistory } from './purgeAllMatchHistory.mjs';
import {
  deleteJobFromPg,
  readAllJobsFromPg,
} from './jobsPostgresPurgeIO.mjs';

const RECRUIT_MENUS = new Set(['구인', '구직', '일당', '아르바이트']);
const RECRUIT_CATEGORIES = new Set(['구인', '구직', '일당', '아르바이트']);

export function isRecruitTestJob(body) {
  if (!body || typeof body !== 'object') return false;
  const cat = String(body.category || '').trim();
  if (cat.includes('심부름')) return false;
  const src = String(body.matchSourcePage || '').trim();
  if (RECRUIT_MENUS.has(src)) return true;
  if (RECRUIT_CATEGORIES.has(cat)) return true;
  if (body.isMatchHistory === true && String(body.matchOriginId || '').trim()) {
    const t = String(body.type || '').trim();
    return t === 'posting' || t === 'seeker' || RECRUIT_MENUS.has(src);
  }
  const t = String(body.type || '').trim();
  return (
    (t === 'posting' || t === 'seeker') &&
    !body.isMatchHistory &&
    RECRUIT_CATEGORIES.has(cat)
  );
}

/**
 * @param {object} opts
 * @param {'mh'|'recruit'} opts.scope — mh: 매칭내역만, recruit: 4메뉴 원글+MH 전부
 * @param {boolean} [opts.dryRun]
 * @param {import('pg').Pool} opts.pool
 */
export async function purgeRecruitTestData(opts) {
  const dryRun = opts.dryRun === true;
  const scope = String(opts.scope || 'recruit').trim();
  const pool = opts.pool;

  if (scope === 'mh') {
    return purgeAllMatchHistory({
      dryRun,
      readJobsList: () => readAllJobsFromPg(pool),
      deleteJob: (id) => deleteJobFromPg(pool, id),
      upsertJob: async () => {},
    });
  }

  const list = await readAllJobsFromPg(pool);
  const targets = list.filter((j) => isRecruitTestJob(j));
  const deleteIds = new Set(targets.map((j) => String(j.id)));

  if (!dryRun) {
    for (const id of deleteIds) {
      await deleteJobFromPg(pool, id);
    }
  }

  return {
    dryRun,
    scope: 'recruit',
    removed: targets.length,
    mhRemoved: targets.filter((j) => j.isMatchHistory).length,
    originsRemoved: targets.filter((j) => !j.isMatchHistory).length,
    remainingTotal: dryRun ? list.length : list.length - targets.length,
    sample: targets.slice(0, 20).map((j) => ({
      id: j.id,
      category: j.category,
      isMatchHistory: j.isMatchHistory,
      status: j.status,
      name: j.name,
      matchRequesterName: j.matchRequesterName,
    })),
  };
}
