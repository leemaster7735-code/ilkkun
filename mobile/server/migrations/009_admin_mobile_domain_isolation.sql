-- 009_admin_mobile_domain_isolation.sql
-- 목적:
-- 1) PC 관리자(admin) / 모바일(mobile) 설정 도메인을 명확히 분리
-- 2) 모바일 jobs를 메뉴별 물리 테이블로 독립
-- 3) 기존 API와 호환을 위해 통합 조회 VIEW 제공
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/009_admin_mobile_domain_isolation.sql

BEGIN;

-- 관리자 전용 메뉴 문서/감사 로그
CREATE TABLE IF NOT EXISTS admin_menu_docs (
  menu_key   TEXT NOT NULL CHECK (menu_key ~ '^[a-z][a-z0-9_-]{0,100}$'),
  doc_key    TEXT NOT NULL DEFAULT 'main' CHECK (doc_key ~ '^[a-z0-9][a-z0-9_.-]{0,120}$'),
  body       JSONB NOT NULL,
  version    BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT,
  PRIMARY KEY (menu_key, doc_key)
);

CREATE INDEX IF NOT EXISTS admin_menu_docs_updated_at_idx
  ON admin_menu_docs (updated_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    TEXT,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT,
  payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx
  ON admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_idx
  ON admin_audit_logs (actor_id, created_at DESC);

-- 모바일 jobs 메뉴별 물리 분리
CREATE TABLE IF NOT EXISTS mobile_jobs_recruit (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_search (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_daily (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_alba (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_store_transfer (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_closeout (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_lease (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_errand (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mobile_jobs_recruit_updated_idx ON mobile_jobs_recruit (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_search_updated_idx ON mobile_jobs_search (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_daily_updated_idx ON mobile_jobs_daily (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_alba_updated_idx ON mobile_jobs_alba (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_match_updated_idx ON mobile_jobs_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_updated_idx ON mobile_jobs_store_transfer (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_closeout_updated_idx ON mobile_jobs_closeout (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_lease_updated_idx ON mobile_jobs_lease (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_updated_idx ON mobile_jobs_errand (updated_at DESC);

-- 기존 mobile_jobs_by_menu에서 백필 (idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'mobile_jobs_by_menu'
  ) THEN
    INSERT INTO mobile_jobs_recruit (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'recruit'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_search (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'search'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_daily (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'daily'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_alba (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'alba'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'match'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_store_transfer (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'storeTransfer'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_closeout (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'closeout'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_lease (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'lease'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
    INSERT INTO mobile_jobs_errand (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_by_menu WHERE menu_key = 'errand'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;
  END IF;
END
$$;

-- 통합 조회 호환 VIEW
CREATE OR REPLACE VIEW mobile_jobs_unified_v AS
  SELECT 'recruit'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_recruit
  UNION ALL
  SELECT 'search'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_search
  UNION ALL
  SELECT 'daily'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_daily
  UNION ALL
  SELECT 'alba'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_alba
  UNION ALL
  SELECT 'match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_match
  UNION ALL
  SELECT 'storeTransfer'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_store_transfer
  UNION ALL
  SELECT 'closeout'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_closeout
  UNION ALL
  SELECT 'lease'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_lease
  UNION ALL
  SELECT 'errand'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_errand;

-- 권한
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_menu_docs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_audit_logs TO ilkkun_config;
    GRANT USAGE, SELECT ON SEQUENCE admin_audit_logs_id_seq TO ilkkun_config;

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_recruit TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_search TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_daily TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_alba TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_store_transfer TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_closeout TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_lease TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_errand TO ilkkun_config;
    GRANT SELECT ON mobile_jobs_unified_v TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
