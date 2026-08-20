-- 012_errand_dispatch_postgis.sql
-- 심부름 AI 자동배차 엔진 — PostGIS 기반 4테이블
--
-- 도메인: errandDispatch (POST /api/errand/driver/location, errandDispatchEngine.mjs)
-- jobs 도메인(POST /api/errand)과 분리 — listing 데이터는 mobile_jobs_errand, 배차는 본 스키마
--
-- 실행 (운영):
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/012_errand_dispatch_postgis.sql
--
-- 사전 조건: PostgreSQL 14+ 권장, superuser 또는 CREATE EXTENSION 권한

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. errand_driver_locations
--    POST /api/errand/driver/location → 기사 실시간 위치 upsert
--    배차 1단계: ST_DWithin(geom, 출발지, 5000m) + is_online + updated_at 신선도
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS errand_driver_locations (
  driver_login_id   TEXT PRIMARY KEY,
  lat               DOUBLE PRECISION NOT NULL
                    CHECK (lat >= -90 AND lat <= 90),
  lng               DOUBLE PRECISION NOT NULL
                    CHECK (lng >= -180 AND lng <= 180),
  geom              geography(Point, 4326) NOT NULL,
  is_online         BOOLEAN NOT NULL DEFAULT true,
  heading_deg       REAL,
  speed_mps         REAL,
  accuracy_m        REAL,
  device_id         TEXT,
  app_version       TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE errand_driver_locations IS
  '심부름 기사 실시간 위치. 1단계 배차: 출발지 5km·온라인·최근 위치 ST_DWithin 조회';
COMMENT ON COLUMN errand_driver_locations.geom IS 'WGS84 geography — GIST 인덱스로 반경 검색';
COMMENT ON COLUMN errand_driver_locations.is_online IS 'false 면 1단계 후보에서 제외';

CREATE INDEX IF NOT EXISTS errand_driver_locations_geom_gix
  ON errand_driver_locations USING GIST (geom);

CREATE INDEX IF NOT EXISTS errand_driver_locations_online_updated_idx
  ON errand_driver_locations (updated_at DESC)
  WHERE is_online = true;

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. errand_driver_active_trips
--    운행 중 기사·목적지·OSRM 동선(2단계) · 목적지 연계(3단계) 입력
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS errand_driver_active_trips (
  id                BIGSERIAL PRIMARY KEY,
  driver_login_id   TEXT NOT NULL,
  errand_listing_id TEXT NOT NULL,
  dest_lat          DOUBLE PRECISION NOT NULL
                    CHECK (dest_lat >= -90 AND dest_lat <= 90),
  dest_lng          DOUBLE PRECISION NOT NULL
                    CHECK (dest_lng >= -180 AND dest_lng <= 180),
  dest_geom         geography(Point, 4326) NOT NULL,
  status            TEXT NOT NULL DEFAULT 'in_progress'
                    CHECK (status IN ('in_progress', 'completed', 'cancelled')),
  route_geom        geography(LineString, 4326),
  route_updated_at  TIMESTAMPTZ,
  started_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at      TIMESTAMPTZ,
  UNIQUE (driver_login_id, errand_listing_id)
);

COMMENT ON TABLE errand_driver_active_trips IS
  '운행 중 심부름. 2단계: route_geom↔신규 출발지 2km. 3단계: dest_geom↔신규 출발지 5km 연계';
COMMENT ON COLUMN errand_driver_active_trips.route_geom IS 'OSRM driving route — ST_DWithin 2km 판정용';

CREATE INDEX IF NOT EXISTS errand_driver_active_trips_driver_status_idx
  ON errand_driver_active_trips (driver_login_id, status)
  WHERE status = 'in_progress';

CREATE INDEX IF NOT EXISTS errand_driver_active_trips_dest_geom_gix
  ON errand_driver_active_trips USING GIST (dest_geom)
  WHERE status = 'in_progress';

CREATE INDEX IF NOT EXISTS errand_driver_active_trips_route_geom_gix
  ON errand_driver_active_trips USING GIST (route_geom)
  WHERE status = 'in_progress' AND route_geom IS NOT NULL;

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. errand_dispatch_runs
--    심부름 listing 1건당 1 run (UNIQUE) — SELECT FOR UPDATE 동시성 앵커
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS errand_dispatch_runs (
  id                BIGSERIAL PRIMARY KEY,
  errand_listing_id TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  dep_lat           DOUBLE PRECISION,
  dep_lng           DOUBLE PRECISION,
  dep_geom          geography(Point, 4326),
  dest_lat          DOUBLE PRECISION,
  dest_lng          DOUBLE PRECISION,
  dest_geom         geography(Point, 4326),
  candidate_count   INT NOT NULL DEFAULT 0 CHECK (candidate_count >= 0),
  error_message     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  CONSTRAINT errand_dispatch_runs_listing_id_unique UNIQUE (errand_listing_id)
);

COMMENT ON TABLE errand_dispatch_runs IS
  '배차 실행 단위. errand_listing_id UNIQUE + 트랜잭션 내 SELECT FOR UPDATE 로 중복 배차 방지';
COMMENT ON COLUMN errand_dispatch_runs.status IS 'running 중 재진입 시 엔진 skip';

CREATE INDEX IF NOT EXISTS errand_dispatch_runs_status_created_idx
  ON errand_dispatch_runs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS errand_dispatch_runs_dep_geom_gix
  ON errand_dispatch_runs USING GIST (dep_geom)
  WHERE dep_geom IS NOT NULL;

CREATE INDEX IF NOT EXISTS errand_dispatch_runs_dest_geom_gix
  ON errand_dispatch_runs USING GIST (dest_geom)
  WHERE dest_geom IS NOT NULL;

-- ═══════════════════════════════════════════════════════════════════════════
-- 4. errand_dispatch_candidates
--    3단계 후보 (stage 1|2|3, source 구분)
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS errand_dispatch_candidates (
  id                BIGSERIAL PRIMARY KEY,
  run_id            BIGINT NOT NULL REFERENCES errand_dispatch_runs(id) ON DELETE CASCADE,
  driver_login_id   TEXT NOT NULL,
  stage             SMALLINT NOT NULL CHECK (stage IN (1, 2, 3)),
  source            TEXT NOT NULL
                    CHECK (source IN (
                      'nearby_online',      -- 1단계: 출발지 5km 온라인
                      'route_proximity',    -- 2단계: OSRM 동선 2km
                      'destination_link'    -- 3단계: 운행 목적지 5km 연계
                    )),
  distance_m        DOUBLE PRECISION CHECK (distance_m IS NULL OR distance_m >= 0),
  score             DOUBLE PRECISION NOT NULL DEFAULT 0,
  meta              JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT errand_dispatch_candidates_run_driver_stage_source_unique
    UNIQUE (run_id, driver_login_id, stage, source)
);

COMMENT ON TABLE errand_dispatch_candidates IS '배차 후보군 — run_id 기준 score DESC 정렬로 기사 노출';

CREATE INDEX IF NOT EXISTS errand_dispatch_candidates_run_score_idx
  ON errand_dispatch_candidates (run_id, score DESC, distance_m ASC NULLS LAST);

CREATE INDEX IF NOT EXISTS errand_dispatch_candidates_driver_idx
  ON errand_dispatch_candidates (driver_login_id, created_at DESC);

-- ═══════════════════════════════════════════════════════════════════════════
-- 권한 (Node 풀 사용자 ilkkun_config)
-- ═══════════════════════════════════════════════════════════════════════════
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_driver_locations TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_driver_active_trips TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_dispatch_runs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE errand_dispatch_candidates TO ilkkun_config;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ilkkun_config;
  END IF;
END $$;

COMMIT;

-- ── 적용 확인 (실패 시 ON_ERROR_STOP 없이 수동 실행) ─────────────────────────
-- SELECT extname FROM pg_extension WHERE extname = 'postgis';
-- SELECT tablename FROM pg_tables
--   WHERE schemaname = 'public' AND tablename LIKE 'errand_%'
--   ORDER BY 1;
