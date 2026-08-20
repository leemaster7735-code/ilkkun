-- 025_errand_match_geo_columns.sql
-- mobile_jobs_errand_match: JSONB body 핵심 필드를 개별 컬럼 + PostGIS geography 이중화
--
-- 실제 MH body 키 (가이드의 errandId/driverId/lat 와 다름):
--   matchOriginId → origin_id
--   matchRequesterLoginId | loginId | matchRequesterUserId → requester_login_id
--   authorLoginId → poster_login_id
--   status / errandStatus → status_enum / errand_status
--   errandDeparture* / errandDestination* → dep_* / dest_* + geom
--
-- 5) NOT NULL 은 보류 (구 데이터·빈 테이블 무중단)
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/025_errand_match_geo_columns.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE mobile_jobs_errand_match
  ADD COLUMN IF NOT EXISTS origin_id TEXT,
  ADD COLUMN IF NOT EXISTS requester_login_id TEXT,
  ADD COLUMN IF NOT EXISTS poster_login_id TEXT,
  ADD COLUMN IF NOT EXISTS status_enum TEXT,
  ADD COLUMN IF NOT EXISTS errand_status TEXT,
  ADD COLUMN IF NOT EXISTS dep_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dep_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dest_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dest_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS listing_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dep_geom geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS dest_geom geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS hide_from_match_list BOOLEAN;

COMMENT ON COLUMN mobile_jobs_errand_match.origin_id IS
  '원글 id — body.matchOriginId 이중화';
COMMENT ON COLUMN mobile_jobs_errand_match.requester_login_id IS
  '신청자(러너) loginId — body.matchRequesterLoginId|loginId';
COMMENT ON COLUMN mobile_jobs_errand_match.poster_login_id IS
  '등록자 loginId — body.authorLoginId';
COMMENT ON COLUMN mobile_jobs_errand_match.status_enum IS
  'MH status — body.status (대기중·매칭중·매칭완료·매칭확정 …)';
COMMENT ON COLUMN mobile_jobs_errand_match.dep_geom IS
  '출발지 geography — body.errandDepartureLat/Lng';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_match_dep_lat_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand_match
      ADD CONSTRAINT mobile_jobs_errand_match_dep_lat_chk
      CHECK (dep_lat IS NULL OR (dep_lat >= -90 AND dep_lat <= 90));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_match_dep_lng_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand_match
      ADD CONSTRAINT mobile_jobs_errand_match_dep_lng_chk
      CHECK (dep_lng IS NULL OR (dep_lng >= -180 AND dep_lng <= 180));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_match_dest_lat_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand_match
      ADD CONSTRAINT mobile_jobs_errand_match_dest_lat_chk
      CHECK (dest_lat IS NULL OR (dest_lat >= -90 AND dest_lat <= 90));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_match_dest_lng_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand_match
      ADD CONSTRAINT mobile_jobs_errand_match_dest_lng_chk
      CHECK (dest_lng IS NULL OR (dest_lng >= -180 AND dest_lng <= 180));
  END IF;
END $$;

-- ── Backfill ──────────────────────────────────────────────────────────
UPDATE mobile_jobs_errand_match e
SET
  origin_id = NULLIF(TRIM(COALESCE(e.body->>'matchOriginId', '')), ''),
  requester_login_id = NULLIF(TRIM(LOWER(COALESCE(
    NULLIF(e.body->>'matchRequesterLoginId', ''),
    NULLIF(e.body->>'loginId', ''),
    NULLIF(e.body->>'matchRequesterUserId', '')
  ))), ''),
  poster_login_id = NULLIF(TRIM(LOWER(COALESCE(e.body->>'authorLoginId', ''))), ''),
  status_enum = NULLIF(TRIM(COALESCE(e.body->>'status', '')), ''),
  errand_status = NULLIF(TRIM(COALESCE(e.body->>'errandStatus', '')), ''),
  dep_lat = CASE
    WHEN (e.body->>'errandDepartureLat') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (e.body->>'errandDepartureLat')::double precision
    ELSE NULL
  END,
  dep_lng = CASE
    WHEN (e.body->>'errandDepartureLng') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (e.body->>'errandDepartureLng')::double precision
    ELSE NULL
  END,
  dest_lat = CASE
    WHEN (e.body->>'errandDestinationLat') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (e.body->>'errandDestinationLat')::double precision
    ELSE NULL
  END,
  dest_lng = CASE
    WHEN (e.body->>'errandDestinationLng') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN (e.body->>'errandDestinationLng')::double precision
    ELSE NULL
  END,
  listing_deadline_at = CASE
    WHEN (e.body->>'errandListingDeadlineAt') ~ '^[0-9]{13,}$'
      THEN to_timestamp((e.body->>'errandListingDeadlineAt')::bigint / 1000.0)
    WHEN (e.body->>'errandListingDeadlineAt') ~ '^[0-9]{10}$'
      THEN to_timestamp((e.body->>'errandListingDeadlineAt')::bigint)
    ELSE NULL
  END,
  hide_from_match_list = CASE
    WHEN LOWER(COALESCE(e.body->>'hideFromMatchList', '')) IN ('true', '1', 't') THEN TRUE
    WHEN LOWER(COALESCE(e.body->>'hideFromMatchList', '')) IN ('false', '0', 'f') THEN FALSE
    ELSE NULL
  END
WHERE e.origin_id IS NULL
   OR e.requester_login_id IS NULL
   OR e.status_enum IS NULL
   OR e.dep_lat IS NULL
   OR e.dep_lng IS NULL;

UPDATE mobile_jobs_errand_match
SET dep_lat = NULL, dep_lng = NULL
WHERE dep_lat IS NOT NULL
  AND (dep_lat < -90 OR dep_lat > 90 OR dep_lng IS NULL OR dep_lng < -180 OR dep_lng > 180);

UPDATE mobile_jobs_errand_match
SET dest_lat = NULL, dest_lng = NULL
WHERE dest_lat IS NOT NULL
  AND (dest_lat < -90 OR dest_lat > 90 OR dest_lng IS NULL OR dest_lng < -180 OR dest_lng > 180);

UPDATE mobile_jobs_errand_match
SET dep_geom = ST_SetSRID(ST_MakePoint(dep_lng, dep_lat), 4326)::geography
WHERE dep_lat IS NOT NULL AND dep_lng IS NOT NULL AND dep_geom IS NULL;

UPDATE mobile_jobs_errand_match
SET dest_geom = ST_SetSRID(ST_MakePoint(dest_lng, dest_lat), 4326)::geography
WHERE dest_lat IS NOT NULL AND dest_lng IS NOT NULL AND dest_geom IS NULL;

-- ── Indexes ───────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_origin_id_idx
  ON mobile_jobs_errand_match (origin_id)
  WHERE origin_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_requester_idx
  ON mobile_jobs_errand_match (requester_login_id)
  WHERE requester_login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_status_enum_idx
  ON mobile_jobs_errand_match (status_enum)
  WHERE status_enum IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_dep_geom_gix
  ON mobile_jobs_errand_match USING GIST (dep_geom)
  WHERE dep_geom IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_active_updated_idx
  ON mobile_jobs_errand_match (updated_at DESC, id DESC)
  WHERE COALESCE(hide_from_match_list, false) IS NOT TRUE
    AND COALESCE(body->>'isDeleted', 'false') <> 'true';

COMMENT ON INDEX mobile_jobs_errand_match_origin_id_idx IS
  '원글별 MH 조회 — body->>matchOriginId 대체';

COMMIT;
