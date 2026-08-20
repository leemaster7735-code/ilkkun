/**
 * 심부름 매칭 취소 — 구인 assertRecruitMenuRow 없이 MH 삭제 + 원글 patch.
 */
import { errandJobTx } from './errandJobTxStorage.mjs';
import { isErrandCategoryRow } from '../../../services/errand/errandMatchHistoryRules.mjs';

/**
 * @param {import('pg').Pool} pool
 * @param {{
 *   matchHistoryId: string;
 *   originId?: string;
 *   originPatch?: Record<string, unknown>;
 *   readJobById: (id: string, opts?: { client?: import('pg').PoolClient }) => Promise<Record<string, unknown>|null>;
 *   storageFlags?: { isolation: boolean; byMenu: boolean; legacyJobs: boolean };
 * }} deps
 */
export async function cancelErrandMatchInTransaction(pool, deps) {
  const {
    matchHistoryId,
    originId: originIdIn,
    originPatch: originPatchIn,
    readJobById,
    storageFlags = { isolation: true, byMenu: true, legacyJobs: true },
  } = deps;
  const mhId = String(matchHistoryId || '').trim();
  if (!mhId) throw new Error('MATCH_HISTORY_ID_REQUIRED');

  const client = await pool.connect();
  const t0 = Date.now();
  try {
    await client.query('BEGIN');

    const mh = await readJobById(mhId, { client });
    if (!mh || mh.isMatchHistory !== true) {
      throw new Error('MATCH_HISTORY_NOT_FOUND');
    }
    if (!isErrandCategoryRow(mh)) {
      throw new Error('MENU_SCOPE_MISMATCH');
    }

    const mhSt = String(mh.status || '').trim();
    if (mhSt === '매칭완료' || Boolean(String(mh.matchCompletedAt || '').trim())) {
      throw new Error('MATCH_ALREADY_FINALIZED');
    }

    const oid = String(originIdIn || mh.matchOriginId || '').trim();
    if (!oid) throw new Error('ORIGIN_ID_REQUIRED');

    const origin = await readJobById(oid, { client });
    if (!origin || origin.isMatchHistory === true) {
      throw new Error('ORIGIN_NOT_FOUND');
    }
    if (!isErrandCategoryRow(origin)) {
      throw new Error('MENU_SCOPE_MISMATCH');
    }

    const clientPatch =
      originPatchIn && typeof originPatchIn === 'object' ? originPatchIn : {};
    const mergedOrigin = {
      ...origin,
      ...clientPatch,
      id: origin.id ?? oid,
      isMatchHistory: false,
      updatedAt: new Date().toISOString(),
    };
    await errandJobTx.upsert(client, mergedOrigin, storageFlags);

    const resolvedMhId = String(mh.id || mhId).trim();
    await errandJobTx.remove(client, resolvedMhId, mh, storageFlags);

    await client.query('COMMIT');
    console.log('[errandMatchCancelPg] committed', {
      originId: oid,
      mhId: resolvedMhId,
      ms: Date.now() - t0,
    });
    return {
      ok: true,
      origin: mergedOrigin,
      matchHistoryId: resolvedMhId,
      cancelled: true,
      matchHistoryIdsToRemove: [resolvedMhId],
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error('[errandMatchCancelPg] rollback', e?.message || e);
    throw e;
  } finally {
    client.release();
  }
}
