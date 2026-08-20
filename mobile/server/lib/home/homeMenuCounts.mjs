/**
 * 홈 타일 배지 — 로그인 사용자 진행 중 매칭 건수. 메뉴별 *_match 테이블만 센다.
 */
import { getRemoteConfigPool } from '../dbUtils.mjs';
import { MENU_CANONICAL } from '../menuCanonical.mjs';
import { resolvePhysicalJobsTable } from '../listingTableResolve.mjs';
import { normalizeLoginId } from '../auth.mjs';

const TERMINAL_SQL = `(
  coalesce(body->>'matchLost', 'false') = 'true'
  OR trim(coalesce(body->>'status', '')) IN (
    '매칭완료','완료','거래완료','낙찰완료','진행완료','최종완료','타완료',
    '매칭취소','취소','매칭실패','실패','취소됨','매칭확정'
  )
  OR lower(trim(coalesce(body->>'errandStatus', ''))) IN ('matched','completed','cancelled')
)`;

/**
 * @param {string} loginId
 * @returns {Promise<Record<string, number>>}
 */
export async function readHomeMenuCountsForLogin(loginId) {
  const uid = normalizeLoginId(loginId);
  /** @type {Record<string, number>} */
  const out = {};
  if (!uid) return out;
  const pool = getRemoteConfigPool();
  if (!pool) return out;

  for (const spec of Object.values(MENU_CANONICAL)) {
    try {
      const tn = await resolvePhysicalJobsTable(`${spec.id}_match`);
      const { rows } = await pool.query(
        `SELECT count(*)::int AS c
         FROM ${tn}
         WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'
           AND coalesce(body->>'isDeleted', 'false') != 'true'
           AND NOT ${TERMINAL_SQL}
           AND (
             lower(trim(coalesce(body->>'mhViewerUserId', ''))) = $1
             OR lower(trim(coalesce(body->>'matchRequesterUserId', ''))) = $1
             OR lower(trim(coalesce(body->>'authorUserId', ''))) = $1
             OR lower(trim(coalesce(body->>'authorLoginId', ''))) = $1
             OR lower(trim(coalesce(body->>'loginId', ''))) = $1
             OR lower(trim(coalesce(body->>'userId', ''))) = $1
           )`,
        [uid],
      );
      const n = Number(rows[0]?.c || 0);
      if (Number.isFinite(n) && n > 0) out[spec.ui] = n;
    } catch (e) {
      if (e?.code !== '42P01') {
        console.warn('[homeMenuCounts]', spec.id, e?.message || e);
      }
    }
  }
  return out;
}
