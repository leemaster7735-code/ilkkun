-- ④-1 구인/구직 등 jobs.json → PostgreSQL (본문은 JSONB 한 덩어리)
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 003_jobs_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS jobs (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS jobs_updated_at_idx ON jobs (updated_at DESC);
CREATE INDEX IF NOT EXISTS jobs_type_idx ON jobs ((body->>'type'));

COMMENT ON TABLE jobs IS '모바일 /api/jobs — 기존 jobs.json 배열 원소와 1:1 (body가 전체 job 객체)';

-- 원격설정 전용 역할이 있으면 jobs 도 동일 연결로 쓸 때를 대비
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE jobs TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
