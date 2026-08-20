/**
 * 심부름 매칭내역(MH) — (원글, 신청자) 단위 조회.
 *
 * 용도 두 가지:
 *  1) 신청자가 남의 원글에 「매칭중」 표시를 남기는 PATCH 권한 증명
 *     (본인 MH 가 실제로 있어야 허용 — 아무 로그인 사용자의 상태 변경 차단)
 *  2) MH 생성 멱등성 — 더블탭·재시도로 같은 신청이 두 행이 되는 것 방지
 *
 * 025 정규화 컬럼(origin_id / requester_login_id)이 있으면 그 컬럼을 우선 사용해
 * 인덱스를 타고, 없으면 body JSONB 로 폴백한다.
 */

import { errandMatchGeoColumnsReady } from './errandMatchGeoColumns.mjs';

const ERRAND_MATCH_TABLE = 'mobile_jobs_errand_match';

/** 종결된 신청 — 재신청을 막지 않도록 멱등성/권한 판정에서 제외 */
const TERMINAL_STATUSES = new Set(['매칭완료', '미체결', '취소', '완료', '거절']);

function normalizeLogin(value) {
  return String(value || '').trim().toLowerCase();
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 * @param {{ originId: string, requesterLoginId: string }} input
 * @returns {Promise<{ id: string, body: Record<string, unknown> } | null>}
 */
export async function findActiveErrandApplicantMatchRow(pool, input) {
  if (!pool) return null;
  const originId = String(input?.originId || '').trim();
  const requester = normalizeLogin(input?.requesterLoginId);
  if (!originId || !requester) return null;

  const columnsReady = await errandMatchGeoColumnsReady(pool);
  const originExpr = columnsReady
    ? `COALESCE(m.origin_id, m.body->>'matchOriginId')`
    : `m.body->>'matchOriginId'`;
  const requesterExpr = columnsReady
    ? `lower(trim(COALESCE(m.requester_login_id, m.body->>'matchRequesterLoginId', m.body->>'matchRequesterUserId', '')))`
    : `lower(trim(COALESCE(m.body->>'matchRequesterLoginId', m.body->>'matchRequesterUserId', '')))`;

  try {
    const { rows } = await pool.query(
      `SELECT m.id, m.body
         FROM ${ERRAND_MATCH_TABLE} m
        WHERE ${originExpr} = $1
          AND ${requesterExpr} = $2
          AND COALESCE(m.body->>'isDeleted', 'false') <> 'true'
        ORDER BY m.updated_at DESC
        LIMIT 5`,
      [originId, requester],
    );
    for (const row of rows) {
      const body = row?.body && typeof row.body === 'object' ? row.body : {};
      const status = String(body.status || '').trim();
      if (TERMINAL_STATUSES.has(status)) continue;
      return { id: String(row.id || ''), body };
    }
    return null;
  } catch (e) {
    /** 테이블 미생성(마이그레이션 전) 등 — 판정 불가로 처리 */
    if (e?.code === '42P01') return null;
    console.warn('[errandApplicantMatchLookup] query failed', e?.message || e);
    return null;
  }
}
