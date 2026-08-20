/**
 * 메뉴 고정 테이블에만 upsert/delete.
 * job JSON(`jobToMenuKey`)으로 다른 메뉴 테이블을 고르지 않는다.
 * 원글 vs MH 는 같은 메뉴 안에서만 `isMatchHistory` 로 고른다.
 *
 * @param {{
 *   menuKey: string;
 *   matchMenuKey: string;
 *   originTable: string;
 *   originTableLegacy?: string | null;
 *   matchTable: string;
 *   matchTableLegacy?: string | null;
 * }} opts
 */
import { resolveListingTable } from './listingTableResolve.mjs';

export function createMenuJobTxStorage(opts) {
  const {
    menuKey,
    matchMenuKey,
    originTable,
    originTableLegacy = null,
    matchTable,
    matchTableLegacy = null,
  } = opts;

  async function originTn() {
    return resolveListingTable(originTable, originTableLegacy);
  }

  async function matchTn() {
    return resolveListingTable(matchTable, matchTableLegacy);
  }

  function isMhRow(job) {
    return Boolean(job && job.isMatchHistory === true);
  }

  /**
   * @param {import('pg').PoolClient} client
   * @param {Record<string, unknown>} job
   * @param {{ isolation: boolean; byMenu: boolean; legacyJobs: boolean }} storage
   */
  async function upsert(client, job, storage) {
    const id = String(job?.id || '').trim();
    if (!id) throw new Error('JOB_ID_REQUIRED');
    const bodyJson = JSON.stringify(job);
    const mh = isMhRow(job);
    const table = mh ? await matchTn() : await originTn();
    const key = mh ? matchMenuKey : menuKey;

    if (storage.isolation) {
      await client.query(
        `INSERT INTO ${table} (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
    if (storage.byMenu) {
      await client.query(
        `INSERT INTO mobile_jobs_by_menu (menu_key, id, body, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (menu_key, id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [key, id, bodyJson],
      );
    }
    if (storage.legacyJobs) {
      await client.query(
        `INSERT INTO jobs (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
  }

  /**
   * @param {import('pg').PoolClient} client
   * @param {string} jobId
   * @param {Record<string, unknown>|null|undefined} jobHint
   * @param {{ isolation: boolean; byMenu: boolean; legacyJobs: boolean }} storage
   */
  async function remove(client, jobId, jobHint, storage) {
    const id = String(jobId || '').trim();
    if (!id) return;
    const mh = isMhRow(jobHint);
    const table = mh ? await matchTn() : await originTn();
    const key = mh ? matchMenuKey : menuKey;
    if (storage.isolation) {
      await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
    }
    if (storage.byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu WHERE menu_key = $1 AND id = $2', [
        key,
        id,
      ]);
    }
    if (storage.legacyJobs) {
      await client.query('DELETE FROM jobs WHERE id = $1', [id]);
    }
  }

  return { upsert, remove };
}
