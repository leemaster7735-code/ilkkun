-- 024_errand_jobs_geo_columns.sql
-- mobile_jobs_errand: JSONB body 핵심 필드를 개별 컬럼 + PostGIS geography 로 이중화
--
-- 단계:
--   1) 컬럼 추가 (하위 호환 — body 유지)
--   2) 기존 body 백필 (잘못된 좌표는 NULL)
--   3) GiST / status 인덱스
--   4) 앱 이중 쓰기·반경 조회는 Node (jobsDbOps / errandDispatchDb)
--   5) NOT NULL 제약은 데이터 정합 확인 후 별도 적용 (본 파일에 포함하지 않음 — 무중단)
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/024_errand_jobs_geo_columns.sql
--
-- 사전: PostGIS (012_errand_dispatch_postgis.sql). geom 은 geography(Point,4326)
--       — 기존 errand_driver_locations / ST_DWithin 과 동일.

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE mobile_jobs_errand
  ADD COLUMN IF NOT EXISTS dep_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dep_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dest_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS dest_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS status_enum TEXT,
  ADD COLUMN IF NOT EXISTS errand_status TEXT,
  ADD COLUMN IF NOT EXISTS listing_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dep_geom geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS dest_geom geography(Point, 4326);

COMMENT ON COLUMN mobile_jobs_errand.dep_lat IS
  '출발 위도 — body.errandDepartureLat 이중화 (AI 반경·목록)';
COMMENT ON COLUMN mobile_jobs_errand.dep_lng IS
  '출발 경도 — body.errandDepartureLng 이중화';
COMMENT ON COLUMN mobile_jobs_errand.dest_lat IS
  '도착 위도 — body.errandDestinationLat 이중화';
COMMENT ON COLUMN mobile_jobs_errand.dest_lng IS
  '도착 경도 — body.errandDestinationLng 이중화';
COMMENT ON COLUMN mobile_jobs_errand.dep_geom IS
  '출발지 WGS84 geography — GiST + ST_DWithin (body JSON 파싱 우회)';
COMMENT ON COLUMN mobile_jobs_errand.status_enum IS
  '목록 status 스냅샷 — body.status (대기중·매칭중·미체결·매칭완료 …)';
COMMENT ON COLUMN mobile_jobs_errand.listing_deadline_at IS
  '목록 마감 — body.errandListingDeadlineAt(epoch ms) → timestamptz';

-- 좌표 CHECK (NULL 허용 — 구 데이터·지오코딩 실패 행 보존)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_dep_lat_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand
      ADD CONSTRAINT mobile_jobs_errand_dep_lat_chk
      CHECK (dep_lat IS NULL OR (dep_lat >= -90 AND dep_lat <= 90));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_dep_lng_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand
      ADD CONSTRAINT mobile_jobs_errand_dep_lng_chk
      CHECK (dep_lng IS NULL OR (dep_lng >= -180 AND dep_lng <= 180));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_dest_lat_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand
      ADD CONSTRAINT mobile_jobs_errand_dest_lat_chk
      CHECK (dest_lat IS NULL OR (dest_lat >= -90 AND dest_lat <= 90));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mobile_jobs_errand_dest_lng_chk'
  ) THEN
    ALTER TABLE mobile_jobs_errand
      ADD CONSTRAINT mobile_jobs_errand_dest_lng_chk
      CHECK (dest_lng IS NULL OR (dest_lng >= -180 AND dest_lng <= 180));
  END IF;
END $$;

-- ── 2) Backfill: JSONB → 컬럼 (안전 파싱) ───────────────────────────────
UPDATE mobile_jobs_errand e
SET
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
  status_enum = NULLIF(TRIM(COALESCE(e.body->>'status', '')), ''),
  errand_status = NULLIF(TRIM(COALESCE(e.body->>'errandStatus', '')), ''),
  listing_deadline_at = CASE
    WHEN (e.body->>'errandListingDeadlineAt') ~ '^[0-9]{13,}$'
      THEN to_timestamp((e.body->>'errandListingDeadlineAt')::bigint / 1000.0)
    WHEN (e.body->>'errandListingDeadlineAt') ~ '^[0-9]{10}$'
      THEN to_timestamp((e.body->>'errandListingDeadlineAt')::bigint)
    ELSE NULL
  END
WHERE e.dep_lat IS NULL
   OR e.dep_lng IS NULL
   OR e.dest_lat IS NULL
   OR e.dest_lng IS NULL
   OR e.status_enum IS NULL
   OR e.listing_deadline_at IS NULL;

-- 범위 밖 좌표는 NULL 로 정리 후 geom 생성
UPDATE mobile_jobs_errand
SET dep_lat = NULL, dep_lng = NULL
WHERE dep_lat IS NOT NULL
  AND (dep_lat < -90 OR dep_lat > 90 OR dep_lng IS NULL OR dep_lng < -180 OR dep_lng > 180);

UPDATE mobile_jobs_errand
SET dest_lat = NULL, dest_lng = NULL
WHERE dest_lat IS NOT NULL
  AND (dest_lat < -90 OR dest_lat > 90 OR dest_lng IS NULL OR dest_lng < -180 OR dest_lng > 180);

UPDATE mobile_jobs_errand
SET dep_geom = ST_SetSRID(ST_MakePoint(dep_lng, dep_lat), 4326)::geography
WHERE dep_lat IS NOT NULL
  AND dep_lng IS NOT NULL
  AND dep_geom IS NULL;

UPDATE mobile_jobs_errand
SET dest_geom = ST_SetSRID(ST_MakePoint(dest_lng, dest_lat), 4326)::geography
WHERE dest_lat IS NOT NULL
  AND dest_lng IS NOT NULL
  AND dest_geom IS NULL;

-- ── 3) Indexes ────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_dep_geom_gix
  ON mobile_jobs_errand USING GIST (dep_geom)
  WHERE dep_geom IS NOT NULL
    AND COALESCE(body->>'isDeleted', 'false') <> 'true'
    AND COALESCE(body->>'isMatchHistory', 'false') <> 'true';

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_dest_geom_gix
  ON mobile_jobs_errand USING GIST (dest_geom)
  WHERE dest_geom IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_status_enum_idx
  ON mobile_jobs_errand (status_enum)
  WHERE status_enum IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_jobs_errand_listing_deadline_idx
  ON mobile_jobs_errand (listing_deadline_at)
  WHERE listing_deadline_at IS NOT NULL;

COMMENT ON INDEX mobile_jobs_errand_dep_geom_gix IS
  'AI 재배차 listNearbyUnmatchedErrandOrigins — dep_geom ST_DWithin';

-- ── 5) NOT NULL 은 의도적으로 생략 — 지오코딩 실패·구 데이터 존재 시 다운타임/INSERT 실패
-- 데이터 정합 확인 후 별도 마이그레이션에서:
--   ALTER TABLE mobile_jobs_errand ALTER COLUMN dep_lat SET NOT NULL; … (선택)

COMMIT;
