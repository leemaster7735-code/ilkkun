/**
 * 심부름 MH 조회 빠른 경로 SQL 형태 회귀 테스트.
 * 037 인덱스와 1:1 로 매칭되는 브랜치가 유지되는지 확인한다.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildErrandMatchHistoryFastSql } from './readUserMatchHistoryFromPostgres.mjs';

const baseWhere = `coalesce(m.body->>'isMatchHistory', 'false') = 'true' `;
const legacyClause = `(lower(trim(coalesce(m.body->>'matchRequesterUserId', ''))) = $1)`;

function build(originTable = 'mobile_jobs_errand', limit = 500) {
  return buildErrandMatchHistoryFastSql({
    table: 'mobile_jobs_errand_match',
    originTable,
    baseWhere,
    legacyClause,
    limit,
  });
}

test('정규화 컬럼 브랜치(신청자·등록자)가 들어간다', () => {
  const sql = build();
  assert.match(sql, /m\.requester_login_id = \$1/);
  assert.match(sql, /m\.poster_login_id = \$1/);
});

test('레거시 폴백·등록자 스냅샷·원글 조인 브랜치가 모두 있다', () => {
  const sql = build();
  assert.match(sql, /m\.origin_id IS NULL/);
  assert.match(sql, /matchOriginAuthorUserId/);
  assert.match(sql, /JOIN mobile_jobs_errand_match m ON m\.origin_id = o\.id/);
  assert.equal((sql.match(/UNION ALL/g) || []).length, 4);
});

test('원글 테이블이 없으면 조인 브랜치를 만들지 않는다', () => {
  const sql = build('');
  assert.equal((sql.match(/UNION ALL/g) || []).length, 3);
  assert.ok(!sql.includes('JOIN'));
});

test('LIMIT 는 정수로 강제된다(SQL 조립 안전)', () => {
  const sql = buildErrandMatchHistoryFastSql({
    table: 'mobile_jobs_errand_match',
    originTable: 'mobile_jobs_errand',
    baseWhere,
    legacyClause,
    limit: '12; DROP TABLE mobile_jobs_errand_match',
  });
  assert.ok(!sql.includes('DROP TABLE'));
  assert.match(sql, /LIMIT 1\b/);
});

test('UNION 결과 정렬은 출력 컬럼명으로 한다', () => {
  const sql = build();
  assert.match(sql, /ORDER BY updated_at DESC, id DESC\s+LIMIT 500\s*$/);
});
