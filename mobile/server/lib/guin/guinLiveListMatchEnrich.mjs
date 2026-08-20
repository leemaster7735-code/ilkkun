/**
 * 구인 GET 목록 — mobile_jobs_recruit_match 활성 MH 로 원글 status/recruitCurrent 보강.
 * (신청자·등록자 scoped 2행 — pair base id 기준 dedupe)
 */
import { resolvePhysicalJobsTable } from '../listingTableResolve.mjs';
import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  recruitOriginIdleStatusForJobType,
} from '../recruitUiCanonical.mjs';
import { recruitMhPairBaseId } from '../match/recruitMhViewerRows.mjs';

const TERMINAL = new Set([
  RECRUIT_DB_STATUS.FAILED,
  RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
  RECRUIT_DB_STATUS.CANCELLED,
  RECRUIT_DB_STATUS.CANCELLED_SHORT,
]);

function isActiveGuinMhBody(body) {
  if (!body || body.isMatchHistory !== true) return false;
  if (body.matchLost === true) return false;
  const st = String(body.status || '').trim();
  if (TERMINAL.has(st)) return false;
  return (
    RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) ||
    st === '' ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCHING
  );
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {import('pg').Pool} pool
 * @param {(row: unknown) => Record<string, unknown>|null} [jobFromPgRow]
 */
export async function enrichGuinOriginsWithActiveMatchState(rows, pool, jobFromPgRow = (r) => r?.body || r) {
  if (!pool || !Array.isArray(rows) || !rows.length) return rows;
  const originIds = [
    ...new Set(
      rows
        .filter((r) => r && r.isMatchHistory !== true && r.id)
        .map((r) => String(r.id).trim())
        .filter(Boolean),
    ),
  ];
  if (!originIds.length) return rows;

  const table = await resolvePhysicalJobsTable('guin_match');
  let mhRows = [];
  try {
    const q = await pool.query(
      `SELECT id, body, updated_at FROM ${table}
       WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'
         AND coalesce(body->>'isDeleted', 'false') != 'true'
         AND NULLIF(trim(body->>'matchOriginId'), '') = ANY($1::text[])`,
      [originIds],
    );
    mhRows = q.rows || [];
  } catch (e) {
    if (e?.code !== '42P01') console.warn('[guinLiveListMatchEnrich]', e?.message || e);
    return rows;
  }

  /** @type {Map<string, { pairs: Set<string>, count: number, latest: Record<string, unknown>|null }>} */
  const byOrigin = new Map();
  for (const row of mhRows) {
    const body = jobFromPgRow(row);
    if (!body || !isActiveGuinMhBody(body)) continue;
    const oid = String(body.matchOriginId || '').trim();
    if (!oid) continue;
    const pairBase = recruitMhPairBaseId(String(row.id || body.id || ''));
    const entry = byOrigin.get(oid) || { pairs: new Set(), count: 0, latest: null };
    if (pairBase && entry.pairs.has(pairBase)) {
      byOrigin.set(oid, entry);
      continue;
    }
    if (pairBase) entry.pairs.add(pairBase);
    entry.count += 1;
    const curTs = body.matchedAt != null ? Number(body.matchedAt) : 0;
    const prevTs = entry.latest?.matchedAt != null ? Number(entry.latest.matchedAt) : 0;
    const rowIsOwner = String(row.id || body.id || '').endsWith('__own');
    const prevIsOwner = entry.latest
      ? String(entry.latest.id || '').endsWith('__own')
      : false;
    if (!entry.latest) entry.latest = body;
    else if (prevIsOwner && !rowIsOwner) entry.latest = body;
    else if (!prevIsOwner && rowIsOwner) {
      /* keep applicant base row for countdown SSOT */
    } else if (curTs >= prevTs) entry.latest = body;
    byOrigin.set(oid, entry);
  }

  return rows.map((row) => {
    if (!row || row.isMatchHistory === true) return row;
    const oid = String(row.id || '').trim();
    const entry = byOrigin.get(oid);
    const count = entry?.count ?? 0;
    const total = Math.max(1, Number(row.recruitTotal ?? 1));
    const nextCurrent = Math.min(total, count);
    const mh = entry?.latest;
    const windowEnd = mh?.matchWindowExpiresAt || row.matchWindowExpiresAt;
    const idle = recruitOriginIdleStatusForJobType(row.type);
    const prevSt = String(row.status || '').trim();
    let status = row.status;
    if (nextCurrent > 0) status = RECRUIT_DB_STATUS.ORIGIN_MATCHING;
    else if (prevSt === RECRUIT_DB_STATUS.ORIGIN_MATCHING) status = idle;
    return {
      ...row,
      recruitCurrent: nextCurrent,
      isMatching: nextCurrent > 0,
      status,
      ...(windowEnd ? { matchWindowExpiresAt: windowEnd } : {}),
      ...(mh?.matchedAt != null ? { matchedAt: mh.matchedAt } : {}),
    };
  });
}
