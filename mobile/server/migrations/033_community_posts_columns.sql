-- 033_community_posts_columns.sql
-- community_posts / mobile_community_posts_by_category: JSONB 핫필드 정규화 + 인덱스
--
-- body 키 매핑:
--   createdAt → created_at
--   deletedByAuthorAt → deleted_by_author_at
--   authorLoginId → author_login_id
--   category → category_key (flat 테이블; by_category 는 PK 컬럼 유지)
--   title → title
--   views → views
--   likes → likes
--   reportCount → report_count
--   comments[] length → comment_count
--
-- NOT NULL 보류.
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/033_community_posts_columns.sql

BEGIN;

-- ══════════════════════════════════════════════════════════════════════
-- 1) mobile_community_posts_by_category (운영 주 테이블)
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE mobile_community_posts_by_category
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by_author_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS author_login_id TEXT,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS views INTEGER,
  ADD COLUMN IF NOT EXISTS likes INTEGER,
  ADD COLUMN IF NOT EXISTS report_count INTEGER,
  ADD COLUMN IF NOT EXISTS comment_count INTEGER;

COMMENT ON COLUMN mobile_community_posts_by_category.created_at IS 'body.createdAt';
COMMENT ON COLUMN mobile_community_posts_by_category.deleted_by_author_at IS 'body.deletedByAuthorAt';
COMMENT ON COLUMN mobile_community_posts_by_category.author_login_id IS 'body.authorLoginId';
COMMENT ON COLUMN mobile_community_posts_by_category.title IS 'body.title';
COMMENT ON COLUMN mobile_community_posts_by_category.views IS 'body.views';
COMMENT ON COLUMN mobile_community_posts_by_category.likes IS 'body.likes (숫자)';
COMMENT ON COLUMN mobile_community_posts_by_category.report_count IS 'body.reportCount';
COMMENT ON COLUMN mobile_community_posts_by_category.comment_count IS 'jsonb_array_length(body.comments)';

UPDATE mobile_community_posts_by_category e
SET
  created_at = CASE
    WHEN COALESCE(e.body->>'createdAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'createdAt')::timestamptz
    ELSE NULL
  END,
  deleted_by_author_at = CASE
    WHEN COALESCE(e.body->>'deletedByAuthorAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'deletedByAuthorAt')::timestamptz
    ELSE NULL
  END,
  author_login_id = NULLIF(TRIM(LOWER(COALESCE(e.body->>'authorLoginId', ''))), ''),
  title = NULLIF(TRIM(COALESCE(e.body->>'title', '')), ''),
  views = CASE
    WHEN (e.body->>'views') ~ '^-?\d+$' THEN (e.body->>'views')::integer
    ELSE 0
  END,
  likes = CASE
    WHEN jsonb_typeof(e.body->'likes') = 'number' THEN (e.body->>'likes')::integer
    WHEN (e.body->>'likes') ~ '^-?\d+$' THEN (e.body->>'likes')::integer
    ELSE 0
  END,
  report_count = CASE
    WHEN (e.body->>'reportCount') ~ '^-?\d+$' THEN (e.body->>'reportCount')::integer
    ELSE 0
  END,
  comment_count = CASE
    WHEN jsonb_typeof(e.body->'comments') = 'array' THEN jsonb_array_length(e.body->'comments')
    ELSE 0
  END
WHERE e.created_at IS NULL
   OR e.author_login_id IS NULL
   OR e.title IS NULL
   OR e.views IS NULL
   OR e.likes IS NULL
   OR e.report_count IS NULL
   OR e.comment_count IS NULL
   OR (e.deleted_by_author_at IS NULL AND COALESCE(e.body->>'deletedByAuthorAt', '') ~ '^\d{4}-\d{2}-\d{2}');

CREATE INDEX IF NOT EXISTS mobile_community_by_cat_created_idx
  ON mobile_community_posts_by_category (category_key, created_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS mobile_community_by_cat_visible_idx
  ON mobile_community_posts_by_category (category_key, created_at DESC NULLS LAST)
  WHERE deleted_by_author_at IS NULL;

CREATE INDEX IF NOT EXISTS mobile_community_by_cat_author_idx
  ON mobile_community_posts_by_category (author_login_id)
  WHERE author_login_id IS NOT NULL;

-- ══════════════════════════════════════════════════════════════════════
-- 2) community_posts (레거시 flat — 동일 컬럼 + category_key)
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE community_posts
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by_author_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS author_login_id TEXT,
  ADD COLUMN IF NOT EXISTS category_key TEXT,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS views INTEGER,
  ADD COLUMN IF NOT EXISTS likes INTEGER,
  ADD COLUMN IF NOT EXISTS report_count INTEGER,
  ADD COLUMN IF NOT EXISTS comment_count INTEGER;

COMMENT ON COLUMN community_posts.created_at IS 'body.createdAt';
COMMENT ON COLUMN community_posts.deleted_by_author_at IS 'body.deletedByAuthorAt';
COMMENT ON COLUMN community_posts.author_login_id IS 'body.authorLoginId';
COMMENT ON COLUMN community_posts.category_key IS 'body.category 정규화 키';
COMMENT ON COLUMN community_posts.title IS 'body.title';

UPDATE community_posts e
SET
  created_at = CASE
    WHEN COALESCE(e.body->>'createdAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'createdAt')::timestamptz
    ELSE NULL
  END,
  deleted_by_author_at = CASE
    WHEN COALESCE(e.body->>'deletedByAuthorAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'deletedByAuthorAt')::timestamptz
    ELSE NULL
  END,
  author_login_id = NULLIF(TRIM(LOWER(COALESCE(e.body->>'authorLoginId', ''))), ''),
  category_key = NULLIF(TRIM(COALESCE(e.body->>'category', '')), ''),
  title = NULLIF(TRIM(COALESCE(e.body->>'title', '')), ''),
  views = CASE
    WHEN (e.body->>'views') ~ '^-?\d+$' THEN (e.body->>'views')::integer
    ELSE 0
  END,
  likes = CASE
    WHEN jsonb_typeof(e.body->'likes') = 'number' THEN (e.body->>'likes')::integer
    WHEN (e.body->>'likes') ~ '^-?\d+$' THEN (e.body->>'likes')::integer
    ELSE 0
  END,
  report_count = CASE
    WHEN (e.body->>'reportCount') ~ '^-?\d+$' THEN (e.body->>'reportCount')::integer
    ELSE 0
  END,
  comment_count = CASE
    WHEN jsonb_typeof(e.body->'comments') = 'array' THEN jsonb_array_length(e.body->'comments')
    ELSE 0
  END
WHERE e.created_at IS NULL
   OR e.author_login_id IS NULL
   OR e.category_key IS NULL
   OR e.title IS NULL
   OR e.views IS NULL
   OR e.likes IS NULL
   OR e.report_count IS NULL
   OR e.comment_count IS NULL
   OR (e.deleted_by_author_at IS NULL AND COALESCE(e.body->>'deletedByAuthorAt', '') ~ '^\d{4}-\d{2}-\d{2}');

CREATE INDEX IF NOT EXISTS community_posts_created_idx
  ON community_posts (created_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS community_posts_visible_idx
  ON community_posts (created_at DESC NULLS LAST)
  WHERE deleted_by_author_at IS NULL;

CREATE INDEX IF NOT EXISTS community_posts_author_idx
  ON community_posts (author_login_id)
  WHERE author_login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS community_posts_category_idx
  ON community_posts (category_key, created_at DESC NULLS LAST)
  WHERE category_key IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE community_posts TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_community_posts_by_category TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE community_posts TO ilkkun;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_community_posts_by_category TO ilkkun;
  END IF;
END
$$;

COMMIT;
