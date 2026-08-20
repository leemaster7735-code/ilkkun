-- 016_address_cache.sql
-- Naver Geocoding REST result cache. Same address -> skip API call.
--
-- Run (production):
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/016_address_cache.sql

BEGIN;

CREATE TABLE IF NOT EXISTS address_cache (
  cache_key   TEXT PRIMARY KEY,
  query_text  TEXT NOT NULL,
  lat         DOUBLE PRECISION NOT NULL
              CHECK (lat >= -90 AND lat <= 90),
  lng         DOUBLE PRECISION NOT NULL
              CHECK (lng >= -180 AND lng <= 180),
  provider    TEXT NOT NULL DEFAULT 'naver',
  hit_count   INTEGER NOT NULL DEFAULT 0
              CHECK (hit_count >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_hit_at TIMESTAMPTZ
);

COMMENT ON TABLE address_cache IS
  'Address-to-coordinate geocoding cache. cache_key = normalized lowercase query. GET /api/geocode';
COMMENT ON COLUMN address_cache.cache_key IS 'normalizeAddressForGeocode(query).toLowerCase()';
COMMENT ON COLUMN address_cache.query_text IS 'Search string used at cache time (after normalization)';

CREATE INDEX IF NOT EXISTS idx_address_cache_updated_at
  ON address_cache (updated_at DESC);

COMMIT;
