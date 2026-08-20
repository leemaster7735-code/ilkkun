/**
 * Ticket 3 — menuKey·wantType 타겟 Narrow SELECT (LIMIT 256).
 */

import { menuTableName } from './jobToMenuKey.mjs';
import { resolvePhysicalJobsTable } from './listingTableResolve.mjs';
import { jobMatchesListWantType } from './jobMatchesListWantType.mjs';

const NARROW_LIMIT = 256;

const NOT_DELETED_SQL = `(body->>'isDeleted' IS NULL OR body->>'isDeleted' != 'true')`;

/**
 * @param {import('pg').Pool} pool
 * @param {string} table
 * @param {string} whereSql
 * @param {unknown[]} params
 */
async function selectIsolationRowsWithOptionalErrandGeo(pool, table, whereSql, params) {
  const wantGeo = table === 'mobile_jobs_errand' || table === 'mobile_jobs_errand_match';
  if (wantGeo) {
    try {
      const q = await pool.query(
        `SELECT id, body, updated_at,
                dep_lat, dep_lng, dest_lat, dest_lng
         FROM ${table}
         WHERE ${whereSql}
         ORDER BY updated_at DESC, id DESC
         LIMIT $${params.length}`,
        params,
      );
      return q.rows;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e || '');
      if (!/dep_lat|column .* does not exist/i.test(msg)) throw e;
      /* 024 미적용 — body-only */
    }
  }
  const q = await pool.query(
    `SELECT id, body, updated_at
     FROM ${table}
     WHERE ${whereSql}
     ORDER BY updated_at DESC, id DESC
     LIMIT $${params.length}`,
    params,
  );
  return q.rows;
}

/**
 * @param {{
 *   pool: import('pg').Pool;
 *   jobFromPgRow: (row: unknown) => Record<string, unknown> | null;
 *   useIsolation: () => Promise<boolean>;
 *   useByMenu?: () => Promise<boolean>;
 * }} deps
 * @param {string} menuKey
 * @param {'posting' | 'seeker' | '_full'} wantType
 * @returns {Promise<Record<string, unknown>[]>}
 */
export async function readJobsListNarrow(deps, menuKey, wantType) {
  const { pool, jobFromPgRow, useIsolation, useByMenu } = deps;
  if (!pool) return [];

  let isolation = false;
  try {
    isolation = !!(await useIsolation());
  } catch (e) {
    console.warn('[readJobsListNarrow] useIsolation failed', e?.message || e);
  }
  let rows = [];

  const readFromByMenu = async (menuKeyFilter, limit) => {
    if (!useByMenu || !(await useByMenu())) return [];
    const mk = String(menuKeyFilter || '').trim();
    const sql = mk
      ? `SELECT menu_key, id, body, updated_at
         FROM mobile_jobs_by_menu
         WHERE menu_key = $1
         ORDER BY updated_at DESC, id DESC
         LIMIT $2`
      : `SELECT menu_key, id, body, updated_at
         FROM mobile_jobs_by_menu
         ORDER BY updated_at DESC, menu_key ASC, id DESC
         LIMIT $1`;
    const params = mk ? [mk, limit] : [limit];
    const q = await pool.query(sql, params);
    return q.rows;
  };

  try {
    /** 일당·아르바이트 등 `_full` — 해당 격리 테이블 전체(posting+seeker). unified_v LIMIT 256 은
     *  구인·매칭 MH 가 많을 때 일당/구직 행이 잘려 공개 GET 이 [] 로 보이는 원인이 됨. */
    if (wantType === '_full' && isolation && menuKey !== 'match' && !String(menuKey).endsWith('_match')) {
      const table = await resolvePhysicalJobsTable(menuKey);
      rows = await selectIsolationRowsWithOptionalErrandGeo(pool, table, NOT_DELETED_SQL, [
        NARROW_LIMIT,
      ]);
    } else if (isolation && (menuKey === 'match' || String(menuKey).endsWith('_match'))) {
      if (menuKey === 'match') {
        const q = await pool.query(
          `SELECT menu_key, id, body, updated_at
           FROM mobile_jobs_unified_v
           WHERE body @> '{"isMatchHistory":true}'
           ORDER BY updated_at DESC, menu_key ASC, id DESC
           LIMIT $1`,
          [NARROW_LIMIT],
        );
        rows = q.rows;
      } else {
        const table = await resolvePhysicalJobsTable(menuKey);
        rows = await selectIsolationRowsWithOptionalErrandGeo(pool, table, NOT_DELETED_SQL, [
          NARROW_LIMIT,
        ]);
      }
    } else if (isolation) {
      const table = await resolvePhysicalJobsTable(menuKey);
      rows = await selectIsolationRowsWithOptionalErrandGeo(pool, table, NOT_DELETED_SQL, [
        NARROW_LIMIT,
      ]);
    } else {
      const q = await pool.query(
        `SELECT id, body, updated_at FROM jobs ORDER BY updated_at DESC, id DESC LIMIT $1`,
        [NARROW_LIMIT],
      );
      rows = q.rows;
    }
  } catch (e) {
    console.warn('[readJobsListNarrow]', e?.message || e);
    return [];
  }

const MENU_KEY_TO_PAGE = {
  recruit: '구인',
  search: '구직',
  daily: '일당',
  alba: '아르바이트',
  errand: '심부름',
  recruit_match: '구인',
  search_match: '구직',
  daily_match: '일당',
  alba_match: '아르바이트',
  errand_match: '심부름',
  closeout_match: '상품판매',
  storeTransfer_match: '부동산',
  lease_match: '점포임대',
  match: '매칭내역',
};

  const out = [];
  for (const row of rows) {
    const j = jobFromPgRow(row);
    if (!j) continue;
    const mk = String(row.menu_key || menuKey || '').trim();
    if (!j.page || String(j.page).trim() === '') {
      const inferredPage = MENU_KEY_TO_PAGE[mk] || mk;
      if (inferredPage) j.page = inferredPage;
    }
    if (!j.matchSourcePage || String(j.matchSourcePage).trim() === '') {
      const inferred =
        MENU_KEY_TO_PAGE[mk] || String(j.page || j.category || '').trim();
      if (inferred) j.matchSourcePage = inferred;
    }
    out.push(j);
  }

  if (wantType === '_full' || menuKey === 'match' || String(menuKey).endsWith('_match')) return out;

  return out.filter((j) => jobMatchesListWantType(j, wantType));
}

export function isJobsListNarrowReadEnabled() {
  return String(process.env.JOBS_LIST_NARROW_READ || '1').trim() !== '0';
}
