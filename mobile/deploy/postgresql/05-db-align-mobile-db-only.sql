-- 모바일/PC 관리자 공통 DB 정합 패치 (idempotent)
-- 목적:
-- 1) 서버 코드가 기대하는 jobs(id text, body jsonb, updated_at) 보장
-- 2) mobile_banner_docs doc_key가 page:<slot> 허용되도록 제약 정리
-- 3) 누락 테이블(community_posts, trade_chat_rooms, registration_docs) 보장
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d <DB> -f deploy/postgresql/05-db-align-mobile-db-only.sql

BEGIN;

-- ---------------------------------------------------------------------------
-- jobs: body JSONB 중심 스키마 보장
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS jobs (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
  id_type text;
  has_body boolean;
  has_updated_at boolean;
BEGIN
  SELECT data_type INTO id_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'id';

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'body'
  ) INTO has_body;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'updated_at'
  ) INTO has_updated_at;

  IF COALESCE(id_type, '') <> 'text' THEN
    ALTER TABLE jobs ALTER COLUMN id TYPE text USING id::text;
  END IF;

  IF NOT has_body THEN
    ALTER TABLE jobs ADD COLUMN body JSONB;
    -- 기존 컬럼형 jobs 데이터를 JSON body로 보존
    UPDATE jobs
       SET body = to_jsonb(jobs.*) - 'body'
     WHERE body IS NULL;
  END IF;

  IF NOT has_updated_at THEN
    ALTER TABLE jobs ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;

  ALTER TABLE jobs ALTER COLUMN body SET NOT NULL;
  ALTER TABLE jobs ALTER COLUMN body SET DEFAULT '{}'::jsonb;
END
$$;

CREATE INDEX IF NOT EXISTS jobs_updated_at_idx ON jobs (updated_at DESC);
CREATE INDEX IF NOT EXISTS jobs_type_idx ON jobs ((body->>'type'));

-- ---------------------------------------------------------------------------
-- 커뮤니티 / 채팅 / 가입 문서 테이블 보장
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS community_posts (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_posts_updated_at_idx ON community_posts (updated_at DESC);
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON community_posts ((body->>'createdAt'));

CREATE TABLE IF NOT EXISTS trade_chat_rooms (
  room_key   TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trade_chat_rooms_updated_at_idx ON trade_chat_rooms (updated_at DESC);

CREATE TABLE IF NOT EXISTS registration_docs (
  doc_key    TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS registration_docs_updated_at_idx ON registration_docs (updated_at DESC);

-- ---------------------------------------------------------------------------
-- 배너 문서 테이블 보장 + doc_key 제약 정합화
-- top / bottom / page:<slotKey> 허용
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mobile_banner_docs (
  doc_key    TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mobile_banner_docs_updated_at_idx ON mobile_banner_docs (updated_at DESC);

DO $$
DECLARE
  r record;
BEGIN
  -- 기존 CHECK (doc_key IN (...)) 류 제약 제거
  FOR r IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'mobile_banner_docs'
       AND c.contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.mobile_banner_docs DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  -- 서버 구현과 맞는 허용 패턴
  ALTER TABLE public.mobile_banner_docs
    ADD CONSTRAINT mobile_banner_docs_doc_key_chk
    CHECK (
      doc_key = 'top'
      OR doc_key = 'bottom'
      OR doc_key = 'page'
      OR doc_key ~ '^page:[a-zA-Z0-9._-]+$'
    );
END
$$;

-- ---------------------------------------------------------------------------
-- 원격 설정 테이블(없으면 생성)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_config_docs (
  title_key  TEXT NOT NULL,
  doc_key    TEXT NOT NULL DEFAULT 'main',
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (title_key, doc_key)
);

CREATE TABLE IF NOT EXISTS mobile_config_docs (
  title_key  TEXT NOT NULL,
  doc_key    TEXT NOT NULL DEFAULT 'main',
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (title_key, doc_key)
);

-- ---------------------------------------------------------------------------
-- 권한(역할 존재 시)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE jobs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE community_posts TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE trade_chat_rooms TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_banner_docs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE registration_docs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_config_docs TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_config_docs TO ilkkun_config;
  END IF;
END
$$;

COMMIT;

