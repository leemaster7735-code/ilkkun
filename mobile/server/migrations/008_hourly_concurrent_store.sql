-- hourly-concurrent-peaks.json → PostgreSQL (단일 행 id=1)
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 008_hourly_concurrent_store.sql

BEGIN;

CREATE TABLE IF NOT EXISTS hourly_concurrent_store (
  id         SMALLINT PRIMARY KEY CHECK (id = 1),
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE hourly_concurrent_store IS '모바일 동시 세션 시간대별 피크 — body = { version, tz, todayKey, bucketsToday, bucketsYesterday, savedAt }';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE hourly_concurrent_store TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
