-- 010 GET /api/jobs 회원번호 join 성능 + registration_docs 접근 가속
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 010_jobs_member_join_indexes.sql

BEGIN;

-- jobs.body 안의 userId 로 빈번히 조회되므로 표현식 인덱스 추가
-- (예: 작성자별 잡 목록, GET /api/jobs join 시 회원번호 매핑)
CREATE INDEX IF NOT EXISTS jobs_user_id_idx ON jobs ((body->>'userId'));
CREATE INDEX IF NOT EXISTS jobs_author_user_id_idx ON jobs ((body->>'authorUserId'));

-- mobile_jobs_* (도메인 격리 테이블) 가 있는 환경에서도 동일 인덱스 보장
-- 테이블이 없으면 SKIP (DO 블록으로 안전 처리)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'mobile_jobs_isolation') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS mobile_jobs_isolation_user_id_idx ON mobile_jobs_isolation ((body->>''userId''))';
    EXECUTE 'CREATE INDEX IF NOT EXISTS mobile_jobs_isolation_author_user_id_idx ON mobile_jobs_isolation ((body->>''authorUserId''))';
  END IF;
END
$$;

-- registration_docs.body 안 accounts 자체에는 추가 인덱스 불필요(단일 row 조회)
-- 다만 자주 읽는 행이라 ANALYZE 한 번 (옵션)
ANALYZE jobs;
ANALYZE registration_docs;

COMMIT;
