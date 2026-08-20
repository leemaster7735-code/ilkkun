/**
 * gujik 매칭 confirm — mobile_jobs_gujik / mobile_jobs_gujik_match 만.
 * jobToMenuKey 로 타 메뉴 테이블을 고르지 않는다.
 */
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';
import { GUJIK_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
} from '../recruitUiCanonical.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import { stampRecruitMhOriginAuthorFromOrigin } from '../match/enrichRecruitMhFromOrigin.mjs';
import { pickOriginOwnerLoginIdForMhStamp } from '../recruitOriginOwner.mjs';
import {
  recruitMhPairRowIds,
  recruitMhOwnerRowId,
  stampApplicantViewerRow,
  buildOwnerMirrorRow,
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

const RECRUIT_CANCELLED_STATUSES = new Set([
  RECRUIT_DB_STATUS.CANCELLED,
  RECRUIT_DB_STATUS.CANCELLED_SHORT,
  RECRUIT_DB_STATUS.FAILED,
]);

function isCancelledRecruitMhRow(row) {
  if (!row || row.isMatchHistory !== true) return false;
  const st = String(row.status || '').trim();
  return RECRUIT_CANCELLED_STATUSES.has(st) || row.matchLost === true;
}

/**
 * @param {import('pg').Pool} pool
 * @param {{
 *   originId: string;
 *   originPatch: Record<string, unknown>;
 *   matchHistoryRow: Record<string, unknown>;
 *   readJobById: (id: string, opts?: { client?: import('pg').PoolClient }) => Promise<Record<string, unknown>|null>;
 *   storageFlags?: { isolation: boolean; byMenu: boolean; legacyJobs: boolean };
 *   registrantLoginId?: string;
 *   ensureOriginOwnerFields?: (origin: Record<string, unknown>) => Promise<Record<string, unknown>>;
 * }} deps
 */
export async function confirmGujikMatchInTransaction(pool, deps) {
  const {
    originId,
    originPatch,
    matchHistoryRow,
    readJobById,
    storageFlags = { isolation: true, byMenu: true, legacyJobs: true },
    registrantLoginId: registrantLoginHint = '',
    ensureOriginOwnerFields: ensureOriginOwnerFieldsFn,
  } = deps;
  const oid = String(originId || '').trim();
  if (!oid) throw new Error('ORIGIN_ID_REQUIRED');

  const client = await pool.connect();
  const t0 = Date.now();
  const logTag = `${menuSpec.logTag}ConfirmPg`;
  try {
    await client.query('BEGIN');

    const origin = await readJobById(oid, { client, menuKey: menuSpec.menuKey });
    if (!origin) {
      console.error(`[${logTag}] ORIGIN_NOT_FOUND: oid=${oid} menuKey=${menuSpec.menuKey}`);
      throw new Error('ORIGIN_NOT_FOUND');
    }
    try {
      assertRecruitMenuRow(origin, menuSpec, 'origin');
    } catch (assertErr) {
      console.error(`[${logTag}] ORIGIN_ASSERT_FAIL: oid=${oid} page=${origin.page} matchSourcePage=${origin.matchSourcePage} category=${origin.category} spec=${menuSpec.menuKey}`);
      throw assertErr;
    }

    const ownerFromStoredOrigin = pickOriginOwnerLoginIdForMhStamp(origin);
    let mergedOrigin = {
      ...origin,
      ...originPatch,
      id: origin.id ?? oid,
      isMatchHistory: false,
      matchSourcePage: menuSpec.sourcePage,
      updatedAt: new Date().toISOString(),
    };
    const nowIso = new Date().toISOString();
    const windowEnd =
      matchHistoryRow.matchWindowExpiresAt ||
      new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const matchedAtRaw = matchHistoryRow.matchedAt ?? Date.now();
    const matchedAtMs =
      typeof matchedAtRaw === 'number'
        ? matchedAtRaw > 1e12
          ? matchedAtRaw
          : matchedAtRaw * 1000
        : Date.parse(String(matchedAtRaw)) || Date.now();
    const matchedAt = new Date(matchedAtMs).toISOString();
    const windowEndResolved =
      windowEnd ||
      new Date(matchedAtMs + 30 * 60 * 1000).toISOString();
    mergedOrigin = {
      ...mergedOrigin,
      matchedAt,
      matchWindowExpiresAt: windowEndResolved,
    };
    if (typeof ensureOriginOwnerFieldsFn === 'function') {
      try {
        mergedOrigin = await ensureOriginOwnerFieldsFn(mergedOrigin);
      } catch (ownerErr) {
        console.warn(`[${logTag}] ensureOriginOwnerFields in tx failed`, ownerErr?.message || ownerErr);
      }
    }
    if (!pickOriginOwnerLoginIdForMhStamp(mergedOrigin) && ownerFromStoredOrigin) {
      mergedOrigin = {
        ...mergedOrigin,
        userId: String(mergedOrigin.userId || ownerFromStoredOrigin).trim() || ownerFromStoredOrigin,
        authorUserId:
          String(mergedOrigin.authorUserId || ownerFromStoredOrigin).trim() || ownerFromStoredOrigin,
        authorLoginId:
          String(mergedOrigin.authorLoginId || ownerFromStoredOrigin).trim() || ownerFromStoredOrigin,
        loginId: String(mergedOrigin.loginId || ownerFromStoredOrigin).trim() || ownerFromStoredOrigin,
      };
    }
    await tx.upsert(client, mergedOrigin, storageFlags);

    const mhId = String(matchHistoryRow.id || '').trim() || `mh_${oid}_${Date.now()}`;
    let priorMh = await readJobById(mhId, { client, menuKey: menuSpec.matchMenuKey });
    if (priorMh?.isMatchHistory === true) {
      try {
        assertRecruitMenuRow(priorMh, menuSpec, 'mh');
      } catch (scopeErr) {
        const scopeMsg = String(scopeErr?.message || scopeErr || '');
        if (scopeMsg === 'MENU_SCOPE_MISMATCH' || scopeMsg === 'MATCH_HISTORY_NOT_FOUND') {
          console.warn(`[${logTag}] purge orphan prior MH`, { mhId, menu: menuSpec.sourcePage });
          for (const pid of recruitMhPairRowIds(mhId)) {
            await tx.remove(client, pid, priorMh, storageFlags);
          }
          priorMh = null;
        } else {
          throw scopeErr;
        }
      }
      if (priorMh?.isMatchHistory === true) {
        const st = String(priorMh.status || '').trim();
        if (RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) && priorMh.matchLost !== true) {
          throw new Error('DUPLICATE_ACTIVE_MATCH');
        }
        if (isCancelledRecruitMhRow(priorMh)) {
          for (const pid of recruitMhPairRowIds(mhId)) {
            await tx.remove(client, pid, priorMh, storageFlags);
          }
        }
      }
    }

    const requesterUid = String(
      matchHistoryRow.matchRequesterUserId ||
      matchHistoryRow.userId ||
      ''
    ).trim();

    const mh = stampRecruitMhOriginAuthorFromOrigin(
      {
        ...matchHistoryRow,
        id: mhId,
        matchOriginId: oid,
        isMatchHistory: true,
        matchSourcePage: menuSpec.sourcePage,
        matchedAt,
        matchWindowExpiresAt: windowEndResolved,
        updatedAt: nowIso,
        ...(requesterUid ? { matchRequesterUserId: requesterUid } : {}),
      },
      mergedOrigin,
    );
    delete mh.errandDeadlineAt;
    delete mh.errandApplyPointHoldId;
    delete mh.errandApplyPointHoldAmount;
    if (mh.errandMatchRequestedAt == null && matchedAt != null) {
      mh.errandMatchRequestedAt = matchedAt;
    }

    const applicantLoginId = String(
      requesterUid || mh.matchRequesterUserId || '',
    )
      .trim()
      .toLowerCase();
    const registrantLoginId = String(
      registrantLoginHint ||
        pickOriginOwnerLoginIdForMhStamp(mergedOrigin) ||
        mh.matchOriginAuthorUserId ||
        '',
    )
      .trim()
      .toLowerCase();

    const applicantRow = stampApplicantViewerRow(mh, applicantLoginId);
    await tx.upsert(client, applicantRow, storageFlags);

    let ownerRow = null;
    if (registrantLoginId && registrantLoginId !== applicantLoginId) {
      ownerRow = buildOwnerMirrorRow(applicantRow, registrantLoginId);
      if (ownerRow) {
        await tx.upsert(client, ownerRow, storageFlags);
      } else {
        console.warn(`[${logTag}] owner mirror row skipped`, {
          menu: menuSpec.sourcePage,
          originId: oid,
          mhId,
          registrantLoginId,
          applicantLoginId,
        });
      }
    } else if (!registrantLoginId) {
      console.warn(`[${logTag}] registrant login missing — owner mirror not created`, {
        menu: menuSpec.sourcePage,
        originId: oid,
        mhId,
        originOwnerFields: pickOriginOwnerLoginIdForMhStamp(mergedOrigin) || null,
        mhAuthorSnap: mh.matchOriginAuthorUserId || null,
      });
    }
    if (!ownerRow) {
      const staleOwnerId = recruitMhOwnerRowId(mhId);
      if (staleOwnerId && staleOwnerId !== mhId) {
        await tx.remove(client, staleOwnerId, mh, storageFlags);
      }
    }

    await client.query('COMMIT');
    console.log(`[${logTag}] committed`, {
      menu: menuSpec.sourcePage,
      originId: oid,
      mhId,
      ownerRow: ownerRow ? ownerRow.id : null,
      applicant: applicantLoginId || null,
      registrant: registrantLoginId || null,
      ms: Date.now() - t0,
    });
    return {
      ok: true,
      origin: mergedOrigin,
      matchHistory: applicantRow,
      ownerMatchHistory: ownerRow,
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
