/**
 * 로그인 사용자 본인 매칭내역(MH) — 메뉴별 `mobile_jobs_*_match` 테이블.
 * 레거시 `mobile_jobs_match` 는 폴백 조회만.
 */
import { originOwnerLoginMatches } from '../recruitOriginOwner.mjs';
import {
  buildRecruitMhVisibilityClause,
  preferRecruitMhViewerPairRows,
} from './recruitMhViewerRows.mjs';
import { errandMatchGeoColumnsReady } from '../errand/errandMatchGeoColumns.mjs';
import {
  menuTableName,
  matchMenuKeyForSourcePage,
  allMatchIsolationTables,
  LEGACY_MATCH_MENU_KEY,
  MOBILE_JOB_MATCH_MENU_KEYS,
} from '../jobToMenuKey.mjs';
import { resolvePhysicalJobsTable } from '../listingTableResolve.mjs';

/** 빠른 경로가 한 번이라도 실패하면 프로세스 재시작까지 사용하지 않는다 */
let errandFastPathDisabled = false;

/**
 * 심부름 MH 조회 — 브랜치별로 인덱스를 타도록 UNION ALL 로 쪼갠 SQL.
 * (037_errand_match_read_perf_indexes.sql 의 인덱스와 1:1 대응)
 *   1) 신청자 컬럼  2) 등록자 컬럼  3) 정규화 컬럼 없는 레거시 행
 *   4) 등록자 스냅샷 id  5) 원글 소유자 → origin_id 조인
 * 중복 행은 호출측에서 id 기준으로 제거한다(jsonb DISTINCT 비용 회피).
 *
 * @param {{ table: string, originTable: string, baseWhere: string, legacyClause: string, limit: number }} input
 */
export function buildErrandMatchHistoryFastSql(input) {
  const { table, originTable, baseWhere, legacyClause } = input;
  const limit = Math.max(1, Math.trunc(Number(input.limit) || 1));
  const branch = (extraWhere) =>
    `(SELECT m.id, m.body, m.updated_at
        FROM ${table} m
       WHERE ${baseWhere}
         AND ${extraWhere}
       ORDER BY m.updated_at DESC, m.id DESC
       LIMIT ${limit})`;
  const originOwnerJoinBranch = originTable
    ? `UNION ALL
       (SELECT m.id, m.body, m.updated_at
          FROM ${originTable} o
          JOIN ${table} m ON m.origin_id = o.id
         WHERE ${baseWhere}
           AND (
             lower(trim(coalesce(o.body->>'authorUserId', ''))) = $1
             OR lower(trim(coalesce(o.body->>'authorLoginId', ''))) = $1
             OR lower(trim(coalesce(o.body->>'userId', ''))) = $1
             OR lower(trim(coalesce(o.body->>'createdBy', ''))) = $1
             OR lower(trim(coalesce(o.body->>'loginId', ''))) = $1
           )
         ORDER BY m.updated_at DESC, m.id DESC
         LIMIT ${limit})`
    : '';
  return `${branch('m.requester_login_id = $1')}
     UNION ALL
     ${branch('m.poster_login_id = $1')}
     UNION ALL
     ${branch(
       `(m.requester_login_id IS NULL OR m.poster_login_id IS NULL OR m.origin_id IS NULL) AND ${legacyClause}`,
     )}
     UNION ALL
     ${branch(`lower(trim(coalesce(m.body->>'matchOriginAuthorUserId', ''))) = $1`)}
     ${originOwnerJoinBranch}
     ORDER BY updated_at DESC, id DESC
     LIMIT ${limit}`;
}

/**
 * @param {import('pg').Pool} pool
 * @param {string} loginId — normalizeLoginId 적용된 값
 * @param {(row: unknown) => Record<string, unknown>|null} jobFromPgRow
 * @param {{ sourcePage?: string; matchMenuKey?: string; originMenuKey?: string; limit?: number }} [opts]
 * @returns {Promise<Record<string, unknown>[]>}
 */
export async function readUserMatchHistoryFromPostgres(pool, loginId, jobFromPgRow, opts = {}) {
  const uid = String(loginId || '').trim().toLowerCase();
  if (!pool || !uid) return [];
  const limit = Math.min(Math.max(Number(opts.limit) || 500, 1), 1000);
  const sourcePage = String(opts.sourcePage || '').trim();
  const matchMenuKey =
    String(opts.matchMenuKey || '').trim() ||
    (sourcePage ? matchMenuKeyForSourcePage(sourcePage) : '');
  const originMenuKey = String(opts.originMenuKey || '').trim();
  const originTable = originMenuKey ? await resolvePhysicalJobsTable(originMenuKey) : '';

  /**
   * 등록자(원글 작성자) 노출 — MH 행의 matchOriginId 로 원글을 찾아 소유자 판정.
   * 상관 서브쿼리: 바깥 매칭 테이블을 반드시 `m` 별칭으로 참조해야 한다.
   * (`o` 에도 body 컬럼이 있어 별칭을 생략하면 `o.body` 로 바인딩되어 항상 false 가 된다.)
   */
  const ownerOriginClause = originTable
    ? `OR EXISTS (
        SELECT 1 FROM ${originTable} o
        WHERE o.id = NULLIF(trim(m.body->>'matchOriginId'), '')
          AND (
            lower(trim(coalesce(o.body->>'authorUserId', ''))) = $1
            OR lower(trim(coalesce(o.body->>'userId', ''))) = $1
            OR lower(trim(coalesce(o.body->>'createdBy', ''))) = $1
            OR lower(trim(coalesce(o.body->>'authorLoginId', ''))) = $1
            OR lower(trim(coalesce(o.body->>'loginId', ''))) = $1
          )
      )`
    : '';

  /**
   * 레거시(scoped 아님) 행 — 기존 넓은 소유자/신청자 매칭 + 원글 조인.
   * scoped 행(등록자·신청자 독립 2행)은 mhViewerUserId 로만 조회한다.
   */
  const legacyClause = `(
    lower(trim(coalesce(m.body->>'matchRequesterUserId', ''))) = $1
    OR lower(trim(coalesce(m.body->>'matchOriginAuthorUserId', ''))) = $1
    OR lower(trim(coalesce(m.body->>'userId', ''))) = $1
    OR lower(trim(coalesce(m.body->>'authorUserId', ''))) = $1
    OR lower(trim(coalesce(m.body->>'createdBy', ''))) = $1
    OR lower(trim(coalesce(m.body->>'authorLoginId', ''))) = $1
    OR lower(trim(coalesce(m.body->>'loginId', ''))) = $1
    ${ownerOriginClause}
  )`;
  const memberClause = buildRecruitMhVisibilityClause(legacyClause);

  /** 메뉴 전용 테이블 + 레거시 match (마이그레이션 잔여) */
  const tables = matchMenuKey
    ? [await resolvePhysicalJobsTable(matchMenuKey), menuTableName(LEGACY_MATCH_MENU_KEY)]
    : allMatchIsolationTables();

  const seen = new Set();
  const out = [];
  const errandMatchTable = menuTableName('errand_match');
  /**
   * 심부름 MH 는 `mhViewerScoped` 를 쓰지 않으므로 025 정규화 컬럼
   * (`requester_login_id`·`poster_login_id`)로 **인덱스 seek** 가 가능하다.
   * 동시 접속자가 많을 때 body JSONB 표현식 스캔이 DB 를 잡아먹지 않도록 분기한다.
   */
  const errandFastPath =
    tables.includes(errandMatchTable) ? await errandMatchGeoColumnsReady(pool) : false;

  for (const table of tables) {
    if (out.length >= limit) break;
    const params = [uid];
    let sourceClause = '';
    if (sourcePage) {
      params.push(sourcePage);
      sourceClause = `AND (
        coalesce(m.body->>'matchSourcePage', '') = $2
        OR coalesce(m.body->>'page', '') = $2
        OR coalesce(m.body->>'category', '') = $2
      )`;
    }
    const remain = limit - out.length;
    const useErrandFast = errandFastPath && table === errandMatchTable;
    const baseWhere = `coalesce(m.body->>'isMatchHistory', 'false') = 'true' ${sourceClause}`;
    const genericSql = `SELECT m.id, m.body, m.updated_at
         FROM ${table} m
         WHERE ${baseWhere}
           AND ${memberClause}
         ORDER BY m.updated_at DESC, m.id DESC
         LIMIT ${remain}`;
    const errandFastSql = buildErrandMatchHistoryFastSql({
      table,
      originTable,
      baseWhere,
      legacyClause,
      limit: remain,
    });
    try {
      let q;
      if (useErrandFast && !errandFastPathDisabled) {
        try {
          q = await pool.query(errandFastSql, params);
        } catch (fastErr) {
          /**
           * 컬럼 미적용·계획 실패 등 — 기존 쿼리로 폴백(가시성 규칙 동일).
           * 매 요청마다 두 번 조회하지 않도록 프로세스 단위로 빠른 경로를 끈다.
           */
          errandFastPathDisabled = true;
          console.warn(
            '[matchHistory] errand fast path disabled — fallback to JSONB query',
            fastErr?.code || fastErr?.message || fastErr,
          );
          q = await pool.query(genericSql, params);
        }
      } else {
        q = await pool.query(genericSql, params);
      }
      const menuKeyHint =
        matchMenuKey ||
        MOBILE_JOB_MATCH_MENU_KEYS.find((k) => menuTableName(k) === table) ||
        LEGACY_MATCH_MENU_KEY;
      for (const row of q.rows) {
        const id = String(row.id || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const j = jobFromPgRow({ ...row, menu_key: menuKeyHint });
        if (j) out.push(j);
      }
    } catch (e) {
      /** 테이블 미생성(마이그레이션 전) — 스킵 */
      if (e?.code === '42P01') continue;
      throw e;
    }
  }

  return preferRecruitMhViewerPairRows(out, uid);
}

/** narrow·legacy fallback 목록 — 로그인 사용자 본인 MH 만 */
export function memberCanSeeMatchHistoryRow(job, loginId, opts = {}) {
  const uid = String(loginId || '').trim().toLowerCase();
  if (!uid || !job || typeof job !== 'object') return false;

  const directIds = [
    job.matchRequesterUserId,
    job.matchOriginAuthorUserId,
    job.userId,
    job.authorUserId,
    job.createdBy,
    job.authorLoginId,
    job.loginId,
  ];
  if (directIds.some((f) => String(f || '').trim().toLowerCase() === uid)) {
    return true;
  }

  /** 등록자 — MH 스냅샷에 id 가 없을 때 같은 응답 배열의 원글로 판정 */
  if (job.isMatchHistory === true) {
    const oid = String(job.matchOriginId || '').trim();
    const originsById = opts.originsById;
    if (oid && originsById && typeof originsById.get === 'function') {
      const origin = originsById.get(oid);
      if (originOwnerLoginMatches(origin, uid)) return true;
    }
    if (opts.origin && originOwnerLoginMatches(opts.origin, uid)) return true;
  }

  return false;
}
