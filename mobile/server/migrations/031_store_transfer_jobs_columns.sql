-- 031_store_transfer_jobs_columns.sql
-- mobile_jobs_store_transfer / mobile_jobs_store_transfer_match: JSONB 핫필드 정규화 + 인덱스 (구인 027 패턴)
--
-- body 키 매핑 (027과 동일):
--   status → status_enum
--   authorLoginId|loginId → author_login_id
--   isDeleted → is_deleted
--   recruitWorkZonecode|regionCode → region_code (부동산 운영 데이터는 현재 거의 없음)
--   category → job_type
--   latitude|lat / longitude|lng → lat/lng/geom (현재 0건 — 예약)
--   adEndDate → listing_deadline_at
-- MH: matchOriginId, matchRequester*, authorLoginId, status, hideFromMatchList
--
-- NOT NULL 보류.
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/031_store_transfer_jobs_columns.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

-- ══════════════════════════════════════════════════════════════════════
-- 1) mobile_jobs_store_transfer
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE mobile_jobs_store_transfer
  ADD COLUMN IF NOT EXISTS status_enum TEXT,
  ADD COLUMN IF NOT EXISTS author_login_id TEXT,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN,
  ADD COLUMN IF NOT EXISTS region_code TEXT,
  ADD COLUMN IF NOT EXISTS job_type TEXT,
  ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS geom geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS listing_deadline_at TIMESTAMPTZ;

COMMENT ON COLUMN mobile_jobs_store_transfer.status_enum IS 'body.status (부동산·대기중·매칭중 …)';
COMMENT ON COLUMN mobile_jobs_store_transfer.author_login_id IS 'body.authorLoginId|loginId';
COMMENT ON COLUMN mobile_jobs_store_transfer.is_deleted IS 'body.isDeleted';
COMMENT ON COLUMN mobile_jobs_store_transfer.region_code IS 'body.recruitWorkZonecode|regionCode';
COMMENT ON COLUMN mobile_jobs_store_transfer.job_type IS 'body.category';
COMMENT ON COLUMN mobile_jobs_store_transfer.listing_deadline_at IS 'body.adEndDate → 일자 종료 시각';
COMMENT ON COLUMN mobile_jobs_store_transfer.geom IS 'WGS84 — body.latitude/longitude|lat/lng';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_store_transfer_lat_chk'
  ) THEN
    ALTER TABLE mobile_jobs_store_transfer
      ADD CONSTRAINT mobile_jobs_store_transfer_lat_chk
      CHECK (lat IS NULL OR (lat >= -90 AND lat <= 90));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_store_transfer_lng_chk'
  ) THEN
    ALTER TABLE mobile_jobs_store_transfer
      ADD CONSTRAINT mobile_jobs_store_transfer_lng_chk
      CHECK (lng IS NULL OR (lng >= -180 AND lng <= 180));
  END IF;
END $$;

UPDATE mobile_jobs_store_transfer e
SET
  status_enum = NULLIF(TRIM(COALESCE(e.body->>'status', '')), ''),
  author_login_id = NULLIF(TRIM(LOWER(COALESCE(
    NULLIF(e.body->>'authorLoginId', ''),
    NULLIF(e.body->>'loginId', '')
  ))), ''),
  is_deleted = CASE
    WHEN LOWER(COALESCE(e.body->>'isDeleted', '')) IN ('true', '1', 't') THEN TRUE
    ELSE FALSE
  END,
  region_code = NULLIF(TRIM(COALESCE(
    NULLIF(e.body->>'recruitWorkZonecode', ''),
    NULLIF(e.body->>'regionCode', ''),
    substring(COALESCE(e.body->>'address', '') from '\[([0-9]{5})\]')
  )), ''),
  job_type = NULLIF(TRIM(COALESCE(e.body->>'category', e.body->>'jobType', '')), ''),
  lat = CASE
    WHEN (COALESCE(e.body->>'latitude', e.body->>'lat')) ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (COALESCE(e.body->>'latitude', e.body->>'lat'))::double precision
    ELSE NULL
  END,
  lng = CASE
    WHEN (COALESCE(e.body->>'longitude', e.body->>'lng')) ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (COALESCE(e.body->>'longitude', e.body->>'lng'))::double precision
    ELSE NULL
  END,
  listing_deadline_at = CASE
    WHEN (e.body->>'adEndDate') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
      THEN ((e.body->>'adEndDate')::date + INTERVAL '1 day' - INTERVAL '1 second')
           AT TIME ZONE 'Asia/Seoul'
    WHEN (e.body->>'listingDeadlineAt') ~ '^[0-9]{13,}$'
      THEN to_timestamp((e.body->>'listingDeadlineAt')::bigint / 1000.0)
    ELSE NULL
  END
WHERE e.status_enum IS NULL
   OR e.author_login_id IS NULL
   OR e.is_deleted IS NULL
   OR e.region_code IS NULL
   OR e.job_type IS NULL
   OR e.listing_deadline_at IS NULL;

UPDATE mobile_jobs_store_transfer
SET lat = NULL, lng = NULL
WHERE lat IS NOT NULL
  AND (lat < -90 OR lat > 90 OR lng IS NULL OR lng < -180 OR lng > 180);

UPDATE mobile_jobs_store_transfer
SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
WHERE lat IS NOT NULL AND lng IS NOT NULL AND geom IS NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_status_enum_idx
  ON mobile_jobs_store_transfer (status_enum)
  WHERE COALESCE(is_deleted, false) IS NOT TRUE;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_author_login_idx
  ON mobile_jobs_store_transfer (author_login_id)
  WHERE author_login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_region_code_idx
  ON mobile_jobs_store_transfer (region_code)
  WHERE region_code IS NOT NULL AND COALESCE(is_deleted, false) IS NOT TRUE;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_job_type_idx
  ON mobile_jobs_store_transfer (job_type)
  WHERE job_type IS NOT NULL AND COALESCE(is_deleted, false) IS NOT TRUE;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_listing_deadline_idx
  ON mobile_jobs_store_transfer (listing_deadline_at)
  WHERE listing_deadline_at IS NOT NULL AND COALESCE(is_deleted, false) IS NOT TRUE;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_active_updated_idx
  ON mobile_jobs_store_transfer (updated_at DESC, id DESC)
  WHERE COALESCE(is_deleted, false) IS NOT TRUE;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_geom_gix
  ON mobile_jobs_store_transfer USING GIST (geom)
  WHERE geom IS NOT NULL AND COALESCE(is_deleted, false) IS NOT TRUE;

-- ══════════════════════════════════════════════════════════════════════
-- 2) mobile_jobs_store_transfer_match
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE mobile_jobs_store_transfer_match
  ADD COLUMN IF NOT EXISTS origin_id TEXT,
  ADD COLUMN IF NOT EXISTS requester_login_id TEXT,
  ADD COLUMN IF NOT EXISTS poster_login_id TEXT,
  ADD COLUMN IF NOT EXISTS status_enum TEXT,
  ADD COLUMN IF NOT EXISTS hide_from_match_list BOOLEAN;

COMMENT ON COLUMN mobile_jobs_store_transfer_match.origin_id IS 'body.matchOriginId';
COMMENT ON COLUMN mobile_jobs_store_transfer_match.requester_login_id IS
  'body.matchRequesterUserId|matchRequesterLoginId|loginId';
COMMENT ON COLUMN mobile_jobs_store_transfer_match.status_enum IS 'body.status';

UPDATE mobile_jobs_store_transfer_match e
SET
  origin_id = NULLIF(TRIM(COALESCE(e.body->>'matchOriginId', '')), ''),
  requester_login_id = NULLIF(TRIM(LOWER(COALESCE(
    NULLIF(e.body->>'matchRequesterLoginId', ''),
    NULLIF(e.body->>'matchRequesterUserId', ''),
    NULLIF(e.body->>'loginId', '')
  ))), ''),
  poster_login_id = NULLIF(TRIM(LOWER(COALESCE(e.body->>'authorLoginId', ''))), ''),
  status_enum = NULLIF(TRIM(COALESCE(e.body->>'status', '')), ''),
  hide_from_match_list = CASE
    WHEN LOWER(COALESCE(e.body->>'hideFromMatchList', '')) IN ('true', '1', 't') THEN TRUE
    WHEN LOWER(COALESCE(e.body->>'hideFromMatchList', '')) IN ('false', '0', 'f') THEN FALSE
    ELSE NULL
  END
WHERE e.origin_id IS NULL
   OR e.requester_login_id IS NULL
   OR e.status_enum IS NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_match_origin_id_idx
  ON mobile_jobs_store_transfer_match (origin_id)
  WHERE origin_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_match_requester_idx
  ON mobile_jobs_store_transfer_match (requester_login_id)
  WHERE requester_login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_match_status_enum_idx
  ON mobile_jobs_store_transfer_match (status_enum)
  WHERE status_enum IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_match_active_updated_idx
  ON mobile_jobs_store_transfer_match (updated_at DESC, id DESC)
  WHERE COALESCE(hide_from_match_list, false) IS NOT TRUE
    AND COALESCE(body->>'isDeleted', 'false') <> 'true';

COMMIT;
