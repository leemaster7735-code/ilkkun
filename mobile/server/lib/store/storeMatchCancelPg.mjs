/**
 * 부동산 매칭 취소 — 등록 원글 유지, MH 만 삭제. store / store_match 테이블만.
 */
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';
import { STORE_TRANSFER_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import { RECRUIT_DB_STATUS } from '../recruitUiCanonical.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import {
  recruitMhPairRowIds,
  recruitMhPairBaseId,
  recruitMhOwnerRowId,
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

const PROGRESS_ONLY_STATUSES = new Set([
  '매칭중',
  '매칭완료',
  '구인중',
  '대기중',
  '일정협의중',
  '매칭확정',
  '확정대기',
]);

function buildTradeListingOriginCancelPatch(origin, remainingActive) {
  const preserved = String(origin.status || '').trim();
  const listingStatus =
    preserved && !PROGRESS_ONLY_STATUSES.has(preserved)
      ? preserved
      : remainingActive > 0
        ? RECRUIT_DB_STATUS.ORIGIN_MATCHING
        : '등록중';
  return {
    status: listingStatus,
    isMatching: remainingActive > 0,
    matchedAt: remainingActive > 0 ? origin.matchedAt ?? null : null,
    matchWindowExpiresAt: remainingActive > 0 ? origin.matchWindowExpiresAt ?? null : null,
    matchRequesterName: null,
    matchRequesterUserId: null,
    matchRequesterRole: null,
    matchedPartner: null,
  };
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
export async function cancelStoreTransferMatchInTransaction(pool, deps) {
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
    if (oid === mhId || oid === String(mh.id || '').trim()) {
      throw new Error('MATCH_HISTORY_NOT_FOUND');
    }

    const origin = await readJobById(oid, { client, menuKey: menuSpec.menuKey });
    if (!origin || origin.isMatchHistory === true) {
      throw new Error('ORIGIN_NOT_FOUND');
    }
    assertRecruitMenuRow(origin, menuSpec, 'origin');

    const clientPatch =
      originPatchIn && typeof originPatchIn === 'object' ? originPatchIn : {};
    const remainingActive = Math.max(
      0,
      Number(clientPatch.__remainingActiveCount ?? clientPatch.remainingActiveCount ?? 0) || 0,
    );
    const tradePatch = buildTradeListingOriginCancelPatch(origin, remainingActive);
    const mergedOrigin = {
      ...origin,
      ...tradePatch,
      ...clientPatch,
      status: clientPatch.status ?? tradePatch.status,
      isMatching:
        clientPatch.isMatching != null ? Boolean(clientPatch.isMatching) : tradePatch.isMatching,
      id: origin.id ?? oid,
      isMatchHistory: false,
      matchSourcePage: menuSpec.sourcePage,
      category: String(origin.category || menuSpec.sourcePage).trim() || menuSpec.sourcePage,
      updatedAt: new Date().toISOString(),
    };
    delete mergedOrigin.__remainingActiveCount;
    delete mergedOrigin.remainingActiveCount;

    await tx.upsert(client, mergedOrigin, storageFlags);

    const resolvedMhId = String(mh.id || mhId).trim();
    const removeIds = recruitMhPairRowIds(resolvedMhId);
    for (const pid of removeIds) {
      await tx.remove(client, pid, mh, storageFlags);
    }

    await client.query('COMMIT');
    console.log(`[${logTag}] trade-listing cancel committed`, {
      menu: menuSpec.sourcePage,
      originId: oid,
      mhId: resolvedMhId,
      remainingActive,
      ms: Date.now() - t0,
    });
    return {
      ok: true,
      origin: mergedOrigin,
      matchHistoryId: resolvedMhId,
      cancelled: true,
      matchHistoryIdsToRemove: removeIds,
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error(`[${logTag}] trade-listing cancel rollback`, e?.message || e);
    throw e;
  } finally {
    client.release();
  }
}
