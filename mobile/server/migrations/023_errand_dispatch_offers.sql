-- 023_errand_dispatch_offers.sql
-- 배민식 AI 배차 — 서버 주도 제안(웨이브) 상태
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/023_errand_dispatch_offers.sql

BEGIN;

CREATE TABLE IF NOT EXISTS errand_dispatch_offers (
  id                  BIGSERIAL PRIMARY KEY,
  run_id              BIGINT NOT NULL REFERENCES errand_dispatch_runs(id) ON DELETE CASCADE,
  errand_listing_id   TEXT NOT NULL,
  driver_login_id     TEXT NOT NULL,
  wave                INT NOT NULL DEFAULT 1 CHECK (wave >= 1),
  status              TEXT NOT NULL DEFAULT 'offered'
                      CHECK (status IN ('offered', 'accepted', 'rejected', 'expired', 'superseded')),
  score               DOUBLE PRECISION NOT NULL DEFAULT 0,
  offered_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at          TIMESTAMPTZ NOT NULL,
  responded_at        TIMESTAMPTZ,
  meta                JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS errand_dispatch_offers_listing_status_idx
  ON errand_dispatch_offers (errand_listing_id, status, expires_at);

CREATE INDEX IF NOT EXISTS errand_dispatch_offers_driver_active_idx
  ON errand_dispatch_offers (driver_login_id, status, expires_at DESC)
  WHERE status = 'offered';

CREATE INDEX IF NOT EXISTS errand_dispatch_offers_run_wave_idx
  ON errand_dispatch_offers (run_id, wave);

COMMENT ON TABLE errand_dispatch_offers IS
  'AI 자동배차 서버 제안 — wave 단위 offered → accept/reject/expire → 다음 웨이브';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_dispatch_offers TO ilkkun_config;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ilkkun_config;
  END IF;
END $$;

COMMIT;
