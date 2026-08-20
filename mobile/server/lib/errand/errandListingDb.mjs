/**
 * 심부름 원글(mobile_jobs_errand) — 트랜잭션 내 SELECT FOR UPDATE 잠금
 */

import {
  jobFromPgRow,
  useMobileJobsIsolationStorage,
  useMobileJobsByMenuStorage,
  useLegacyJobsTableStorage,
  getRemoteConfigPool,
} from '../dbUtils.mjs';
import { errandJobTx } from './errandJobTxStorage.mjs';
import { isErrandOriginListingRow } from '../../../services/errand/errandMatchHistoryRules.mjs';

const storageDeps = { getRemoteConfigPool };

/**
 * @returns {Promise<{ isolation: boolean, byMenu: boolean, legacyJobs: boolean }>}
 */
export async function getErrandJobsStorageFlags() {
  const isolation = await useMobileJobsIsolationStorage(storageDeps);
  const byMenu = isolation ? false : await useMobileJobsByMenuStorage(storageDeps);
  const legacyJobs = isolation || byMenu ? false : await useLegacyJobsTableStorage(storageDeps);
  return { isolation, byMenu, legacyJobs };
}

/**
 * @param {import('pg').PoolClient} client
 * @param {string} listingId
 * @param {{ isolation: boolean, byMenu: boolean, legacyJobs: boolean }} storage
 */
export async function lockErrandListingForUpdate(client, listingId, storage) {
  const id = String(listingId || '').trim();
  if (!id) return null;

  if (storage.isolation) {
    let rows;
    try {
      ({ rows } = await client.query(
        `SELECT id, body, updated_at, dep_lat, dep_lng, dest_lat, dest_lng
         FROM mobile_jobs_errand WHERE id = $1 FOR UPDATE`,
        [id],
      ));
    } catch {
      ({ rows } = await client.query(
        `SELECT id, body, updated_at FROM mobile_jobs_errand WHERE id = $1 FOR UPDATE`,
        [id],
      ));
    }
    return rows[0] ? jobFromPgRow(rows[0]) : null;
  }

  if (storage.byMenu) {
    const { rows } = await client.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_by_menu
       WHERE menu_key = 'errand' AND id = $1
       FOR UPDATE`,
      [id],
    );
    return rows[0] ? jobFromPgRow(rows[0]) : null;
  }

  if (storage.legacyJobs) {
    const { rows } = await client.query(
      `SELECT id, body, updated_at FROM jobs WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const job = rows[0] ? jobFromPgRow(rows[0]) : null;
    return job && isErrandOriginListingRow(job) ? job : null;
  }

  return null;
}

/**
 * @param {import('pg').PoolClient} client
 * @param {Record<string, unknown>} job
 * @param {{ isolation: boolean, byMenu: boolean, legacyJobs: boolean }} storage
 */
export async function upsertErrandListingWithClient(client, job, storage) {
  await errandJobTx.upsert(client, { ...job, isMatchHistory: false }, storage);
}
