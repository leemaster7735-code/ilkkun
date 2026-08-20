-- 커뮤니티 게시글 community-posts.json → PostgreSQL
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 004_community_posts_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS community_posts (
  id         TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_posts_updated_at_idx ON community_posts (updated_at DESC);
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON community_posts ((body->>'createdAt'));

COMMENT ON TABLE community_posts IS '모바일 /api/community/posts — body 가 게시글 전체(JSON)';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE community_posts TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
