-- 013_errand_dispatch_acceptances.sql
-- 기사 배차 수락 — 낙관적 잠금 (listing당 accepted 1명)
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/013_errand_dispatch_acceptances.sql

BEGIN;

CREATE TABLE IF NOT EXISTS errand_dispatch_acceptances (
  id                  BIGSERIAL PRIMARY KEY,
  errand_listing_id   TEXT NOT NULL,
  run_id              BIGINT REFERENCES errand_dispatch_runs(id) ON DELETE SET NULL,
  driver_login_id     TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'accepted'
                      CHECK (status IN ('accepted', 'cancelled', 'expired')),
  accepted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  meta                JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT errand_dispatch_acceptances_listing_unique UNIQUE (errand_listing_id)
);

CREATE INDEX IF NOT EXISTS errand_dispatch_acceptances_driver_idx
  ON errand_dispatch_acceptances (driver_login_id, accepted_at DESC);

COMMENT ON TABLE errand_dispatch_acceptances IS
  'POST /api/errand/dispatch/accept — listing당 1명만 accepted (UNIQUE + 낙관적 UPDATE)';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_dispatch_acceptances TO ilkkun_config;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ilkkun_config;
  END IF;
END $$;

COMMIT;
