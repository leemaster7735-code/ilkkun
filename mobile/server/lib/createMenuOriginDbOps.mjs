import { getRemoteConfigPool, jobFromPgRow } from './dbUtils.mjs';
import { resolveListingTable } from './listingTableResolve.mjs';

const NOT_DELETED = `(body->>'isDeleted' IS NULL OR body->>'isDeleted' != 'true')`;

/**
 * 메뉴 원글(+해당 메뉴 MH) 테이블 CRUD — preferred 테이블이 없으면 레거시 테이블.
 * @param {{
 *   label: string,
 *   preferredTable: string,
 *   legacyTable?: string | null,
 *   matchPreferredTable?: string | null,
 *   matchLegacyTable?: string | null,
 * }} opts
 */
export function createMenuOriginDbOps(opts) {
  const {
    label,
    preferredTable,
    legacyTable,
    matchPreferredTable = null,
    matchLegacyTable = null,
  } = opts;

  function requirePool() {
    const pool = getRemoteConfigPool();
    if (!pool) throw new Error(`[${label}] PostgreSQL pool 없음`);
    return pool;
  }

  async function tableName() {
    return resolveListingTable(preferredTable, legacyTable);
  }

  async function readList() {
    const pool = requirePool();
    const tn = await tableName();
    const { rows } = await pool.query(
      `SELECT id, body, updated_at FROM ${tn}
       WHERE ${NOT_DELETED}
         AND (body->>'isMatchHistory' IS NULL OR body->>'isMatchHistory' != 'true')
       ORDER BY updated_at DESC
       LIMIT 500`,
    );
    return rows.map((r) => jobFromPgRow(r));
  }

  async function getById(id) {
    const pool = requirePool();
    const tn = await tableName();
    const sid = String(id ?? '').trim();
    if (!sid) return null;

    let { rows } = await pool.query(
      `SELECT id, body, updated_at FROM ${tn}
       WHERE id = $1 AND ${NOT_DELETED}
       LIMIT 1`,
      [sid],
    );
    if (!rows.length) {
      ({ rows } = await pool.query(
        `SELECT id, body, updated_at FROM ${tn}
         WHERE (body->>'id' = $1 OR body->>'id' = $2) AND ${NOT_DELETED}
         LIMIT 1`,
        [sid, String(Number(sid) || sid)],
      ));
    }
    if (!rows.length) {
      ({ rows } = await pool.query(
        `SELECT id, body, updated_at FROM ${tn}
         WHERE body->>'listingReceiptNo' = $1 AND ${NOT_DELETED}
         ORDER BY updated_at DESC
         LIMIT 1`,
        [sid],
      ));
    }
    return rows.length > 0 ? jobFromPgRow(rows[0]) : null;
  }

  async function insert(id, body) {
    const pool = requirePool();
    const tn = await tableName();
    const bodyJson = JSON.stringify(body);
    await pool.query(
      `INSERT INTO ${tn} (id, body, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET
         body = EXCLUDED.body,
         updated_at = GREATEST(${tn}.updated_at, EXCLUDED.updated_at)`,
      [id, bodyJson],
    );
  }

  async function update(id, body) {
    return insert(id, body);
  }

  async function remove(id) {
    const pool = requirePool();
    const tn = await tableName();
    await pool.query(`DELETE FROM ${tn} WHERE id = $1`, [id]);
  }

  async function matchTableName() {
    if (!matchPreferredTable) return null;
    return resolveListingTable(matchPreferredTable, matchLegacyTable);
  }

  async function lookupInTable(tn, id) {
    const pool = requirePool();
    const sid = String(id ?? '').trim();
    if (!tn || !sid) return null;
    let { rows } = await pool.query(
      `SELECT id, body, updated_at FROM ${tn}
       WHERE id = $1 AND ${NOT_DELETED}
       LIMIT 1`,
      [sid],
    );
    if (!rows.length) {
      ({ rows } = await pool.query(
        `SELECT id, body, updated_at FROM ${tn}
         WHERE (body->>'id' = $1 OR body->>'id' = $2) AND ${NOT_DELETED}
         LIMIT 1`,
        [sid, String(Number(sid) || sid)],
      ));
    }
    return rows.length > 0 ? jobFromPgRow(rows[0]) : null;
  }

  async function getMatchById(id) {
    const tn = await matchTableName();
    return lookupInTable(tn, id);
  }

  async function removeMatch(id) {
    const tn = await matchTableName();
    const sid = String(id ?? '').trim();
    if (!tn || !sid) return;
    const pool = requirePool();
    await pool.query(`DELETE FROM ${tn} WHERE id = $1`, [sid]);
  }

  async function removeMatchesForOrigin(originId) {
    const tn = await matchTableName();
    const oid = String(originId ?? '').trim();
    if (!tn || !oid) return;
    const pool = requirePool();
    await pool.query(
      `DELETE FROM ${tn}
       WHERE id = $1
          OR NULLIF(trim(body->>'matchOriginId'), '') = $1`,
      [oid],
    );
  }

  return {
    readList,
    getById,
    insert,
    update,
    remove,
    getMatchById,
    removeMatch,
    removeMatchesForOrigin,
  };
}
