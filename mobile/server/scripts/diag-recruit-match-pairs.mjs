/**
 * mobile_jobs_recruit_match — matchOriginId 별 base / __own 2행 존재 여부
 * 사용: cd mobile && node server/scripts/diag-recruit-match-pairs.mjs
 */
import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

function printSummary(label, rows) {
  console.log(`\n=== ${label} ===\n`);
  if (!rows.length) {
    console.log('(없음)');
    return { ok: 0, bad: 0 };
  }
  let ok = 0;
  let bad = 0;
  for (const r of rows) {
    const pairOk = r.base_rows >= 1 && r.own_rows >= 1;
    if (pairOk) ok += 1;
    else bad += 1;
    console.log(
      [
        pairOk ? 'OK  ' : 'MISS',
        `origin=${r.origin_id}`,
        `base=${r.base_rows}`,
        `own=${r.own_rows}`,
        `ids=[${r.ids}]`,
        `at=${r.latest}`,
      ].join(' | '),
    );
  }
  console.log(`\n집계: pair OK ${ok}건 / pair 누락 ${bad}건 (${rows.length} origins)`);
  return { ok, bad };
}

async function fetchOriginSummary(pool, { includeDeleted }) {
  const deletedClause = includeDeleted
    ? ''
    : `AND coalesce(body->>'isDeleted', 'false') != 'true'`;
  const result = await pool.query(`
    WITH mh AS (
      SELECT
        id,
        body->>'matchOriginId' AS origin_id,
        body->>'status' AS status,
        body->>'isDeleted' AS is_deleted,
        updated_at
      FROM mobile_jobs_recruit_match
      WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'
        ${deletedClause}
    )
    SELECT
      origin_id,
      count(*)::int AS row_count,
      count(*) FILTER (WHERE id LIKE '%__own')::int AS own_rows,
      count(*) FILTER (WHERE id NOT LIKE '%__own')::int AS base_rows,
      string_agg(id, ', ' ORDER BY id) AS ids,
      max(updated_at) AS latest
    FROM mh
    WHERE coalesce(origin_id, '') <> ''
    GROUP BY origin_id
    ORDER BY latest DESC
    LIMIT 40
  `);
  return result.rows;
}

async function fetchTotals(pool, { includeDeleted }) {
  const deletedClause = includeDeleted
    ? ''
    : `AND coalesce(body->>'isDeleted', 'false') != 'true'`;
  const result = await pool.query(`
    SELECT
      count(*)::int AS total_rows,
      count(*) FILTER (WHERE id LIKE '%__own')::int AS own_total,
      count(*) FILTER (WHERE id NOT LIKE '%__own')::int AS base_total,
      count(*) FILTER (WHERE coalesce(body->>'isDeleted', 'false') = 'true')::int AS deleted_total
    FROM mobile_jobs_recruit_match
    WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'
      ${deletedClause}
  `);
  return result.rows[0];
}

async function main() {
  const pool = getRemoteConfigPool();
  if (!pool) {
    console.error('DB pool not available (ILKKUN_DATABASE_URL 확인)');
    process.exit(1);
  }

  try {
    const activeTotals = await fetchTotals(pool, { includeDeleted: false });
    const allTotals = await fetchTotals(pool, { includeDeleted: true });

    console.log('=== mobile_jobs_recruit_match — base / __own pair 점검 ===');
    console.log(
      `활성(isDeleted!=true): total=${activeTotals.total_rows} base=${activeTotals.base_total} own=${activeTotals.own_total}`,
    );
    console.log(
      `전체(삭제 포함): total=${allTotals.total_rows} base=${allTotals.base_total} own=${allTotals.own_total} deleted=${allTotals.deleted_total}`,
    );

    if (activeTotals.total_rows === 0 && allTotals.total_rows > 0) {
      console.log(
        '\n※ 활성 MH가 0건입니다. 아래 "삭제 포함" 집계만 legacy 행이 보입니다 (전부 isDeleted=true 가능).',
      );
    }

    const activeSummary = await fetchOriginSummary(pool, { includeDeleted: false });
    printSummary('활성 MH — origin별 base/__own (최근 40)', activeSummary);

    const allSummary = await fetchOriginSummary(pool, { includeDeleted: true });
    printSummary('전체 MH(삭제 포함) — origin별 base/__own (최근 40)', allSummary);

    const detail = await pool.query(`
      SELECT
        id,
        body->>'matchOriginId' AS origin_id,
        body->>'mhViewerScoped' AS scoped,
        body->>'mhViewerUserId' AS viewer_uid,
        body->>'mhViewerRole' AS viewer_role,
        body->>'matchRequesterUserId' AS req_uid,
        body->>'matchOriginAuthorUserId' AS author_uid,
        body->>'status' AS status,
        body->>'isDeleted' AS is_deleted,
        updated_at
      FROM mobile_jobs_recruit_match
      WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'
      ORDER BY updated_at DESC
      LIMIT 25
    `);

    console.log('\n=== 최근 MH 행 25건 (삭제 포함, 상세) ===\n');
    if (!detail.rows.length) {
      console.log('(없음)');
    } else {
      for (const r of detail.rows) {
        const kind = String(r.id).endsWith('__own') ? 'OWN ' : 'BASE';
        console.log(
          [
            kind,
            `id=${r.id}`,
            `origin=${r.origin_id}`,
            `del=${r.is_deleted}`,
            `scoped=${r.scoped}`,
            `viewer=${r.viewer_uid}`,
            `role=${r.viewer_role}`,
            `req=${r.req_uid}`,
            `author=${r.author_uid}`,
            `st=${r.status}`,
          ].join(' | '),
        );
      }
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
