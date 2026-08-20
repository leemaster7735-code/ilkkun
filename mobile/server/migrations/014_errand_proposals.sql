-- 014_errand_proposals.sql
-- 심부름 기사 금액 제시 · 매칭 확정 (errandDispatch 도메인)
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/014_errand_proposals.sql

BEGIN;

CREATE TABLE IF NOT EXISTS errand_proposals (
  id                  BIGSERIAL PRIMARY KEY,
  errand_listing_id   TEXT NOT NULL,
  driver_login_id     TEXT NOT NULL,
  price_krw           INTEGER NOT NULL CHECK (price_krw > 0),
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn', 'expired')),
  meta                JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT errand_proposals_listing_driver_unique
    UNIQUE (errand_listing_id, driver_login_id)
);

COMMENT ON TABLE errand_proposals IS
  'POST /api/errand/propose — 기사별 금액 제시. listing당 accepted 1명(UNIQUE partial index)';

CREATE INDEX IF NOT EXISTS errand_proposals_listing_status_idx
  ON errand_proposals (errand_listing_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS errand_proposals_driver_idx
  ON errand_proposals (driver_login_id, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS errand_proposals_one_accepted_per_listing
  ON errand_proposals (errand_listing_id)
  WHERE status = 'accepted';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_proposals TO ilkkun_config;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ilkkun_config;
  END IF;
END $$;

COMMIT;
