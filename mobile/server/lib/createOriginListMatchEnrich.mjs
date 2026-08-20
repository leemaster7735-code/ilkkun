/**
 * 공개 목록 원글 — 해당 메뉴 MH 테이블에서 진행 건수를 DB로 붙여 내려준다.
 * 모바일은 recruitCurrent / isMatching / applyCountField 만 표시.
 */
import { resolvePhysicalJobsTable } from './listingTableResolve.mjs';
import { recruitMhPairBaseId } from './match/recruitMhViewerRows.mjs';

const TERMINAL = new Set([
  '매칭완료',
  '완료',
  '거래완료',
  '낙찰완료',
  '진행완료',
  '최종완료',
  '타완료',
  '매칭취소',
  '취소',
  '매칭실패',
  '실패',
  '취소됨',
  '매칭확정',
]);

function isActiveMhBody(body) {
  if (!body || body.isMatchHistory !== true) return false;
  if (body.matchLost === true) return false;
  const st = String(body.status || '').trim();
  if (TERMINAL.has(st)) return false;
  const es = String(body.errandStatus || '').trim().toLowerCase();
  if (es === 'matched' || es === 'completed' || es === 'cancelled') return false;
  return true;
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {import('pg').Pool | null} pool
 * @param {{
 *   matchMenuKey: string,
 *   logTag: string,
 *   applyCountField?: string,
 *   jobFromPgRow?: (row: unknown) => Record<string, unknown>|null,
 * }} opts
 */
export async function enrichOriginsWithActiveMatchCounts(rows, pool, opts) {
  const {
    matchMenuKey,
    logTag,
    applyCountField,
    jobFromPgRow = (r) => r?.body || r,
  } = opts;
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

  let table;
  try {
    table = await resolvePhysicalJobsTable(matchMenuKey);
  } catch (e) {
    console.warn(`[${logTag}] resolve match table`, e?.message || e);
    return rows;
  }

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
    if (e?.code !== '42P01') console.warn(`[${logTag}]`, e?.message || e);
    return rows;
  }

  /** @type {Map<string, { pairs: Set<string>, count: number }>} */
  const byOrigin = new Map();
  for (const row of mhRows) {
    const body = jobFromPgRow(row);
    if (!body || !isActiveMhBody(body)) continue;
    const oid = String(body.matchOriginId || '').trim();
    if (!oid) continue;
    const pairBase = recruitMhPairBaseId(String(row.id || body.id || ''));
    const entry = byOrigin.get(oid) || { pairs: new Set(), count: 0 };
    if (pairBase && entry.pairs.has(pairBase)) {
      byOrigin.set(oid, entry);
      continue;
    }
    if (pairBase) entry.pairs.add(pairBase);
    entry.count += 1;
    byOrigin.set(oid, entry);
  }

  return rows.map((row) => {
    if (!row || row.isMatchHistory === true) return row;
    const oid = String(row.id || '').trim();
    const count = byOrigin.get(oid)?.count ?? 0;
    const next = {
      ...row,
      recruitCurrent: count,
      isMatching: count > 0,
    };
    if (applyCountField) next[applyCountField] = count;
    return next;
  });
}
