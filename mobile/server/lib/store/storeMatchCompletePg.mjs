/**
 * 부동산 진행완료·최종완료 — mobile_jobs_store / mobile_jobs_store_match 만.
 */
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';
import { STORE_TRANSFER_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import {
  recruitMhPairBaseId,
  recruitMhOwnerRowId,
  recruitMhPairRowIds,
} from '../match/recruitMhViewerRows.mjs';

const menuSpec = STORE_TRANSFER_MENU_SPEC;
const tx = createMenuJobTxStorage({
  menuKey: 'store',
  matchMenuKey: 'store_match',
  originTable: 'mobile_jobs_store',
  originTableLegacy: 'mobile_jobs_store_transfer',
  matchTable: 'mobile_jobs_store_match',
  matchTableLegacy: 'mobile_jobs_store_transfer_match',
});

/**
 * @param {import('pg').Pool} pool
 * @param {{
 *   mode: 'progress'|'final';
 *   matchHistoryId: string;
 *   originId?: string;
 *   matchHistoryPatch?: Record<string, unknown>;
 *   siblingPatches?: Array<{ matchHistoryId: string; patch: Record<string, unknown> }>;
 *   originPatch?: Record<string, unknown>;
 *   readJobById: (id: string, opts?: { client?: import('pg').PoolClient }) => Promise<Record<string, unknown>|null>;
 *   storageFlags?: { isolation: boolean; byMenu: boolean; legacyJobs: boolean };
 * }} deps
 */
export async function completeStoreTransferMatchInTransaction(pool, deps) {
  const {
    mode,
    matchHistoryId,
    originId: originIdIn,
    matchHistoryPatch = {},
    siblingPatches = [],
    originPatch = {},
    readJobById,
    storageFlags = { isolation: true, byMenu: true, legacyJobs: true },
  } = deps;
  const mhId = String(matchHistoryId || '').trim();
  if (!mhId) throw new Error('MATCH_HISTORY_ID_REQUIRED');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let mh = await readJobById(mhId, { client, menuKey: menuSpec.matchMenuKey });
    if (!mh || mh.isMatchHistory !== true) {
      const base = recruitMhPairBaseId(mhId);
      if (base && base !== mhId) mh = await readJobById(base, { client, menuKey: menuSpec.matchMenuKey });
    }
    if (!mh || mh.isMatchHistory !== true) {
      const ownerId = recruitMhOwnerRowId(recruitMhPairBaseId(mhId));
      if (ownerId) mh = await readJobById(ownerId, { client, menuKey: menuSpec.matchMenuKey });
    }
    if (!mh || mh.isMatchHistory !== true) throw new Error('MATCH_HISTORY_NOT_FOUND');
    assertRecruitMenuRow(mh, menuSpec, 'mh');

    const oid = String(originIdIn || mh.matchOriginId || '').trim();
    let origin = oid ? await readJobById(oid, { client, menuKey: menuSpec.menuKey }) : null;
    if (origin && origin.isMatchHistory === true) origin = null;

    const nowIso = new Date().toISOString();
    const nextMh = {
      ...mh,
      ...matchHistoryPatch,
      id: mh.id,
      isMatchHistory: true,
      matchOriginId: oid || mh.matchOriginId,
      updatedAt: nowIso,
    };
    await tx.upsert(client, nextMh, storageFlags);

    const pairIds = recruitMhPairRowIds(String(mh.id || mhId));
    for (const pid of pairIds) {
      if (!pid || pid === String(mh.id)) continue;
      const pair = await readJobById(pid, { client, menuKey: menuSpec.matchMenuKey });
      if (!pair || pair.isMatchHistory !== true) continue;
      const nextPair = {
        ...pair,
        ...matchHistoryPatch,
        id: pair.id,
        isMatchHistory: true,
        updatedAt: nowIso,
      };
      await tx.upsert(client, nextPair, storageFlags);
    }

    const siblingOut = [];
    if (mode === 'final') {
      for (const sib of siblingPatches) {
        const sid = String(sib?.matchHistoryId || '').trim();
        if (!sid) continue;
        let srow = await readJobById(sid, { client, menuKey: menuSpec.matchMenuKey });
        if (!srow || srow.isMatchHistory !== true) continue;
        assertRecruitMenuRow(srow, menuSpec, 'mh');
        const nextSib = {
          ...srow,
          ...(sib.patch || {}),
          id: srow.id,
          isMatchHistory: true,
          updatedAt: nowIso,
        };
        await tx.upsert(client, nextSib, storageFlags);
        siblingOut.push(nextSib);
        for (const pid of recruitMhPairRowIds(String(srow.id || sid))) {
          if (!pid || pid === String(srow.id)) continue;
          const pair = await readJobById(pid, { client, menuKey: menuSpec.matchMenuKey });
          if (!pair || pair.isMatchHistory !== true) continue;
          await tx.upsert(
            client,
            { ...pair, ...(sib.patch || {}), id: pair.id, isMatchHistory: true, updatedAt: nowIso },
            storageFlags,
          );
        }
      }
      if (origin) {
        const nextOrigin = {
          ...origin,
          ...originPatch,
          id: origin.id,
          isMatchHistory: false,
          updatedAt: nowIso,
        };
        await tx.upsert(client, nextOrigin, storageFlags);
        origin = nextOrigin;
      }
    }

    await client.query('COMMIT');
    return {
      matchHistory: nextMh,
      siblings: siblingOut,
      origin: origin || null,
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}
