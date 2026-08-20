-- 017_menu_match_tables.sql
-- 매칭내역(MH)을 메뉴별 물리 테이블로 분리.
-- VIEW 갱신은 017b_menu_match_view.sql (postgres 소유자) 로 별도 적용.
--
-- 실행:
--   psql "$ILKKUN_DATABASE_URL" -v ON_ERROR_STOP=1 -f server/migrations/017_menu_match_tables.sql
--   sudo -u postgres psql -d ilkkun -f server/migrations/017b_menu_match_view.sql

CREATE TABLE IF NOT EXISTS mobile_jobs_recruit_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_search_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_daily_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_alba_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_errand_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_closeout_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mobile_jobs_store_transfer_match (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mobile_jobs_recruit_match_updated_idx ON mobile_jobs_recruit_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_search_match_updated_idx ON mobile_jobs_search_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_daily_match_updated_idx ON mobile_jobs_daily_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_alba_match_updated_idx ON mobile_jobs_alba_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_errand_match_updated_idx ON mobile_jobs_errand_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_closeout_match_updated_idx ON mobile_jobs_closeout_match (updated_at DESC);
CREATE INDEX IF NOT EXISTS mobile_jobs_store_transfer_match_updated_idx ON mobile_jobs_store_transfer_match (updated_at DESC);

-- 레거시 mobile_jobs_match → 메뉴별 테이블 이관
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'mobile_jobs_match'
  ) THEN
    INSERT INTO mobile_jobs_recruit_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN ('구인')
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_search_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN ('구직')
       OR coalesce(body->>'type', '') = 'seeker'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_daily_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN ('일당')
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_alba_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN ('아르바이트')
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_errand_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') LIKE '%심부름%'
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_closeout_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN ('폐업제품', '상품경매')
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    INSERT INTO mobile_jobs_store_transfer_match (id, body, updated_at)
    SELECT id, body, updated_at FROM mobile_jobs_match
    WHERE coalesce(body->>'matchSourcePage', body->>'page', body->>'category', '') IN (
      '부동산', '매장 양도양수', '상점승계', '상점임대', '점포임대', '상가임대'
    )
    ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = EXCLUDED.updated_at;

    DELETE FROM mobile_jobs_match m
    WHERE EXISTS (SELECT 1 FROM mobile_jobs_recruit_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_search_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_daily_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_alba_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_errand_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_closeout_match t WHERE t.id = m.id)
       OR EXISTS (SELECT 1 FROM mobile_jobs_store_transfer_match t WHERE t.id = m.id);
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_recruit_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_search_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_daily_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_alba_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_errand_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_closeout_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_store_transfer_match TO ilkkun_config;
  END IF;
END
$$;
