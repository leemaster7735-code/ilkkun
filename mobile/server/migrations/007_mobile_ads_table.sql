-- 모바일 광고: 상단·하단·메뉴별 페이지 — 행 단위 저장 (이미지는 URL/경로 문자열)
-- 실행: psql -v ON_ERROR_STOP=1 -d ilkkun -f 007_mobile_ads_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS mobile_ads (
  id BIGSERIAL PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('main_top', 'main_bottom', 'page')),
  page_key TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '',
  link_url TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL DEFAULT '1970-01-01',
  end_date DATE NOT NULL DEFAULT '2099-12-31',
  cost TEXT NOT NULL DEFAULT '',
  image_object_position TEXT,
  ad_period_days INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mobile_ads_page_key_chk CHECK (
    (scope = 'page' AND page_key IS NOT NULL AND length(trim(page_key)) > 0)
    OR (scope IN ('main_top', 'main_bottom') AND page_key IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS mobile_ads_scope_page_sort_idx
  ON mobile_ads (scope, page_key, sort_order ASC, id ASC);

COMMENT ON TABLE mobile_ads IS '모바일 광고(메인 상단/하단/페이지별). 바이너리는 저장하지 않고 image 문자열만.';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_ads TO ilkkun_config;
    GRANT USAGE, SELECT ON SEQUENCE mobile_ads_id_seq TO ilkkun_config;
  END IF;
END
$$;

COMMIT;

BEGIN;

CREATE TABLE IF NOT EXISTS mobile_jobs_by_menu (
  menu_key   TEXT NOT NULL CHECK (menu_key IN ('recruit','search','daily','alba','match','storeTransfer','closeout','errand')),
  id         TEXT NOT NULL,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (menu_key, id)
);

CREATE INDEX IF NOT EXISTS mobile_jobs_by_menu_updated_at_idx
  ON mobile_jobs_by_menu (updated_at DESC);

CREATE INDEX IF NOT EXISTS mobile_jobs_by_menu_menu_updated_idx
  ON mobile_jobs_by_menu (menu_key, updated_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_by_menu TO ilkkun_config;
  END IF;
END
$$;

COMMIT;

BEGIN;

CREATE TABLE IF NOT EXISTS mobile_community_posts_by_category (
  category_key TEXT NOT NULL,
  id           TEXT NOT NULL,
  body         JSONB NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (category_key, id)
);

CREATE INDEX IF NOT EXISTS mobile_community_posts_by_category_updated_idx
  ON mobile_community_posts_by_category (updated_at DESC);

CREATE TABLE IF NOT EXISTS mobile_trade_chat_rooms_by_domain (
  domain_key TEXT NOT NULL CHECK (domain_key IN ('recruit','search','daily','alba','match','storeTransfer','closeout','errand','community','chat','general')),
  room_key   TEXT NOT NULL,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (domain_key, room_key)
);

CREATE INDEX IF NOT EXISTS mobile_trade_chat_rooms_by_domain_updated_idx
  ON mobile_trade_chat_rooms_by_domain (updated_at DESC);

CREATE INDEX IF NOT EXISTS mobile_trade_chat_rooms_by_domain_room_idx
  ON mobile_trade_chat_rooms_by_domain (room_key);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_community_posts_by_category TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_trade_chat_rooms_by_domain TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
