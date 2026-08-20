/**
 * gujik 매칭 최종확정 — mobile_jobs_gujik / mobile_jobs_gujik_match 만.
 */
import { applicantMatchesRow } from '../recruitApplicantMatchPurge.mjs';
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';
import { GUJIK_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  recruitOriginIdleStatusForJobType,
} from '../recruitUiCanonical.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import { recruitMhPairRowIds } from '../match/recruitMhViewerRows.mjs';

const menuSpec = GUJIK_MENU_SPEC;
const tx = createMenuJobTxStorage({
  menuKey: 'gujik',
  matchMenuKey: 'gujik_match',
  originTable: 'mobile_jobs_gujik',
  originTableLegacy: 'mobile_jobs_search',
  matchTable: 'mobile_jobs_gujik_match',
  matchTableLegacy: 'mobile_jobs_search_match',
});

const ACTIVE_SIBLING_STATUSES = new Set([...RECRUIT_LIVE_MATCH_ACTIVE_STATUSES, '']);

function recruitCompletedSlots(row) {
  return Math.max(0, Number(row?.recruitCompletedCount ?? 0));
}

function recruitTotalSlots(row) {
  const raw = Number(row?.recruitTotal ?? 0);
  const t = String(row?.type || '').trim();
  const isPosting = t === 'posting' || t === '';
  if (isPosting && (!Number.isFinite(raw) || raw < 1)) return 1;
  return Math.max(1, raw);
}

function isActiveSiblingMh(mh) {
  if (!mh || mh.isMatchHistory !== true) return false;
  const st = String(mh.status || '').trim();
  if (
    mh.matchLost === true ||
    mh.matchQuotaClosed === true ||
    st === '마감' ||
    st === RECRUIT_DB_STATUS.FAILED ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === RECRUIT_DB_STATUS.GUIN_CONFIRMED
  ) {
    return false;
  }
  return ACTIVE_SIBLING_STATUSES.has(st);
}

function buildOriginFinalizePatch(origin) {
  const total = recruitTotalSlots(origin);
  const completed = Math.min(total, recruitCompletedSlots(origin) + 1);
  const prevCurrent = Math.max(0, Number(origin.recruitCurrent ?? 0));
  const nextCurrent = Math.max(0, prevCurrent - 1);
  const isPosting =
    String(origin.type || '').trim() === 'posting' || String(origin.type || '').trim() === '';
  const resetStatus = recruitOriginIdleStatusForJobType(isPosting ? 'posting' : 'seeker');
  const nextStatus =
    completed >= total
      ? RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE
      : nextCurrent > 0
        ? RECRUIT_DB_STATUS.ORIGIN_MATCHING
        : resetStatus;
  const patch = {
    status: nextStatus,
    isMatching: nextCurrent > 0,
    recruitCurrent: nextCurrent,
    recruitCompletedCount: completed,
    matchedAt: nextCurrent > 0 ? origin.matchedAt : null,
    matchWindowExpiresAt: nextCurrent > 0 ? origin.matchWindowExpiresAt : null,
  };
  if (nextCurrent === 0) {
    patch.matchedPartner = null;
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
 *   loginId: string;
 *   userName?: string;
 *   siblingMatchHistoryIds?: string[];
 *   readJobById: (id: string, opts?: { client?: import('pg').PoolClient }) => Promise<Record<string, unknown>|null>;
 *   storageFlags: { isolation: boolean; byMenu: boolean; legacyJobs: boolean };
 * }} deps
 */
export async function finalizeGujikMatchInTransaction(pool, deps) {
  const {
    matchHistoryId,
    loginId,
    userName = '',
    siblingMatchHistoryIds = [],
    readJobById,
    storageFlags,
  } = deps;
  const mhId = String(matchHistoryId || '').trim();
  if (!mhId) throw new Error('MATCH_HISTORY_ID_REQUIRED');
  const logTag = `${menuSpec.logTag}FinalizePg`;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const mh = await readJobById(mhId, { client, menuKey: menuSpec.matchMenuKey });
    if (!mh || mh.isMatchHistory !== true) {
      throw new Error('MATCH_HISTORY_NOT_FOUND');
    }
    assertRecruitMenuRow(mh, menuSpec, 'mh');

    if (!String(mh.matchRegistrantAckAt || '').trim()) {
      throw new Error('REGISTRANT_ACK_REQUIRED');
    }
    if (!applicantMatchesRow(mh, loginId, userName)) {
      throw new Error('APPLICANT_ONLY');
    }
    const st = String(mh.status || '').trim();
    if (st === '매칭완료' || st === RECRUIT_DB_STATUS.GUIN_CONFIRMED) {
      await client.query('COMMIT');
      const oidDone = String(mh.matchOriginId || '').trim();
      const originDone = oidDone ? await readJobById(oidDone, { menuKey: menuSpec.menuKey }) : null;
      return { ok: true, origin: originDone, matchHistory: mh, alreadyComplete: true };
    }

    const oid = String(mh.matchOriginId || '').trim();
    if (!oid) throw new Error('ORIGIN_ID_REQUIRED');

    const origin = await readJobById(oid, { client, menuKey: menuSpec.menuKey });
    if (!origin || origin.isMatchHistory === true) {
      throw new Error('ORIGIN_NOT_FOUND');
    }
    assertRecruitMenuRow(origin, menuSpec, 'origin');

    const nowIso = new Date().toISOString();
    const finalizedPatch = {
      status: menuSpec.finalizeMhStatus,
      isMatching: false,
      requesterFinalOk: true,
      reviewEligible: true,
      matchCompletedAt: nowIso,
      matchQuotaClosed: false,
      matchLost: false,
      updatedAt: nowIso,
    };
    for (const pairId of recruitMhPairRowIds(mhId)) {
      const row =
        pairId === mhId ? mh : await readJobById(pairId, { client, menuKey: menuSpec.matchMenuKey });
      if (!row || row.isMatchHistory !== true) continue;
      await tx.upsert(
        client,
        { ...row, ...finalizedPatch },
        storageFlags,
      );
    }
    const finalizedMh = { ...mh, ...finalizedPatch };

    const total = recruitTotalSlots(origin);
    const completedAfter = Math.min(total, recruitCompletedSlots(origin) + 1);
    const quotaFull = completedAfter >= total;
    const winnerPairIds = new Set(recruitMhPairRowIds(mhId).map((x) => String(x).trim()));

    for (const sid of siblingMatchHistoryIds) {
      const id = String(sid || '').trim();
      if (!id || winnerPairIds.has(id)) continue;
      for (const pairId of recruitMhPairRowIds(id)) {
        if (winnerPairIds.has(String(pairId).trim())) continue;
        const sibling = await readJobById(pairId, { client, menuKey: menuSpec.matchMenuKey });
        if (!sibling || sibling.isMatchHistory !== true) continue;
        assertRecruitMenuRow(sibling, menuSpec, 'mh');
        if (quotaFull) {
          const closedMh = {
            ...sibling,
            status: '마감',
            matchQuotaClosed: true,
            isMatching: false,
            matchedAt: sibling.matchedAt ?? null,
            matchWindowExpiresAt: null,
            updatedAt: nowIso,
          };
          await tx.upsert(client, closedMh, storageFlags);
          continue;
        }
        continue;
      }
    }

    const originPatch = buildOriginFinalizePatch(origin);
    const mergedOrigin = {
      ...origin,
      ...originPatch,
      id: origin.id ?? oid,
      isMatchHistory: false,
      matchSourcePage: menuSpec.sourcePage,
      updatedAt: nowIso,
    };
    await tx.upsert(client, mergedOrigin, storageFlags);

    await client.query('COMMIT');
    console.log(`[${logTag}] committed`, { menu: menuSpec.sourcePage, mhId, originId: oid });
    return {
      ok: true,
      origin: mergedOrigin,
      matchHistory: finalizedMh,
      alreadyComplete: false,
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
