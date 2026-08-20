/**
 * gujik 매칭 취소 — mobile_jobs_gujik / mobile_jobs_gujik_match 만.
 */
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';
import { GUJIK_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import {
  RECRUIT_DB_STATUS,
  recruitOriginIdleStatusForJobType,
} from '../recruitUiCanonical.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import {
  recruitMhPairRowIds,
  recruitMhPairBaseId,
  recruitMhOwnerRowId,
} from '../match/recruitMhViewerRows.mjs';

const menuSpec = GUJIK_MENU_SPEC;
const tx = createMenuJobTxStorage({
  menuKey: 'gujik',
  matchMenuKey: 'gujik_match',
  originTable: 'mobile_jobs_gujik',
  originTableLegacy: 'mobile_jobs_search',
  matchTable: 'mobile_jobs_gujik_match',
  matchTableLegacy: 'mobile_jobs_search_match',
});

function buildOriginCancelPatch(origin) {
  const current = Number(origin.recruitCurrent || 0);
  const nextCurrent = Math.max(0, current - 1);
  const isPosting = String(origin.type || '').trim() === 'posting';
  const resetStatus = recruitOriginIdleStatusForJobType(isPosting ? 'posting' : 'seeker');
  const patch = {
    status: nextCurrent > 0 ? RECRUIT_DB_STATUS.ORIGIN_MATCHING : resetStatus,
    isMatching: nextCurrent > 0,
    recruitCurrent: nextCurrent,
    matchedAt: null,
    matchedPartner: null,
    matchWindowExpiresAt: null,
  };
  if (nextCurrent === 0) {
    patch.matchRequesterName = null;
    patch.matchRequesterUserId = null;
    patch.matchRequesterRole = null;
  }
  const name =
    String(origin.name || '').trim() ||
    String(origin.storeName || '').trim() ||
    String(origin.tradeName || '').trim() ||
    String(origin.companyName || '').trim();
  if (name) patch.name = name;
  const storeName =
    String(origin.storeName || '').trim() || String(origin.companyName || '').trim();
  if (storeName) patch.storeName = storeName;
  return patch;
}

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
export async function cancelGujikMatchInTransaction(pool, deps) {
  const {
    matchHistoryId,
    originId: originIdIn,
    originPatch: originPatchIn,
    readJobById,
    storageFlags = { isolation: true, byMenu: true, legacyJobs: true },
  } = deps;
  const mhId = String(matchHistoryId || '').trim();
  if (!mhId) throw new Error('MATCH_HISTORY_ID_REQUIRED');
  const logTag = `${menuSpec.logTag}CancelPg`;

  const client = await pool.connect();
  const t0 = Date.now();
  try {
    await client.query('BEGIN');

    let mh = await readJobById(mhId, { client, menuKey: menuSpec.matchMenuKey });
    if (!mh || mh.isMatchHistory !== true) {
      const base = recruitMhPairBaseId(mhId);
      if (base && base !== mhId) {
        mh = await readJobById(base, { client, menuKey: menuSpec.matchMenuKey });
      }
    }
    if (!mh || mh.isMatchHistory !== true) {
      const ownerId = recruitMhOwnerRowId(recruitMhPairBaseId(mhId));
      if (ownerId) {
        mh = await readJobById(ownerId, { client, menuKey: menuSpec.matchMenuKey });
      }
    }
    if (!mh || mh.isMatchHistory !== true) {
      throw new Error('MATCH_HISTORY_NOT_FOUND');
    }
    assertRecruitMenuRow(mh, menuSpec, 'mh');

    const mhSt = String(mh.status || '').trim();
    if (
      mhSt === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
      mhSt === RECRUIT_DB_STATUS.GUIN_CONFIRMED ||
      mhSt === '매칭완료' ||
      Boolean(String(mh.matchCompletedAt || '').trim())
    ) {
      throw new Error('MATCH_ALREADY_FINALIZED');
    }

    const oid = String(originIdIn || mh.matchOriginId || '').trim();
    if (!oid) throw new Error('ORIGIN_ID_REQUIRED');

    const origin = await readJobById(oid, { client, menuKey: menuSpec.menuKey });
    if (!origin || origin.isMatchHistory === true) {
      throw new Error('ORIGIN_NOT_FOUND');
    }
    assertRecruitMenuRow(origin, menuSpec, 'origin');

    const cancelPatch = buildOriginCancelPatch(origin);
    const clientPatch =
      originPatchIn && typeof originPatchIn === 'object' ? originPatchIn : {};
    const mergedOrigin = {
      ...origin,
      ...cancelPatch,
      ...clientPatch,
      status: clientPatch.status ?? cancelPatch.status,
      recruitCurrent:
        clientPatch.recruitCurrent != null
          ? Math.max(0, Number(clientPatch.recruitCurrent) || 0)
          : cancelPatch.recruitCurrent,
      isMatching:
        clientPatch.isMatching != null
          ? Boolean(clientPatch.isMatching)
          : cancelPatch.isMatching,
      id: origin.id ?? oid,
      isMatchHistory: false,
      matchSourcePage: menuSpec.sourcePage,
      updatedAt: new Date().toISOString(),
    };
    await tx.upsert(client, mergedOrigin, storageFlags);
    const resolvedMhId = String(mh.id || mhId).trim();
    for (const pid of recruitMhPairRowIds(resolvedMhId)) {
      await tx.remove(client, pid, mh, storageFlags);
    }

    await client.query('COMMIT');
    console.log(`[${logTag}] committed`, {
      menu: menuSpec.sourcePage,
      originId: oid,
      mhId: resolvedMhId,
      ms: Date.now() - t0,
    });
    return {
      ok: true,
      origin: mergedOrigin,
      matchHistoryId: resolvedMhId,
      cancelled: true,
      matchHistoryIdsToRemove: recruitMhPairRowIds(resolvedMhId),
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error(`[${logTag}] rollback`, e?.message || e);
    throw e;
  } finally {
    client.release();
  }
}
