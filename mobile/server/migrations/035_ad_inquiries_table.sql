-- 035_ad_inquiries_table.sql
-- 광고 문의 — server/data/ad-inquiries.json → PostgreSQL mobile_ad_inquiries
--
-- 파일 아이템 스키마:
--   { id, bannerId, bannerTitle, name, contact, title, content,
--     status, readByAdmin, replies[], createdAt, updatedAt }
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/035_ad_inquiries_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS mobile_ad_inquiries (
  id              TEXT PRIMARY KEY,
  banner_id       TEXT,
  banner_title    TEXT,
  name            TEXT NOT NULL DEFAULT '',
  contact         TEXT NOT NULL DEFAULT '',
  title           TEXT NOT NULL DEFAULT '',
  content         TEXT NOT NULL DEFAULT '',
  status_enum     TEXT,
  read_by_admin   BOOLEAN NOT NULL DEFAULT FALSE,
  reply_count     INTEGER NOT NULL DEFAULT 0,
  body            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mobile_ad_inquiries_created_idx
  ON mobile_ad_inquiries (created_at DESC);

CREATE INDEX IF NOT EXISTS mobile_ad_inquiries_unread_idx
  ON mobile_ad_inquiries (created_at DESC)
  WHERE read_by_admin = FALSE;

CREATE INDEX IF NOT EXISTS mobile_ad_inquiries_status_idx
  ON mobile_ad_inquiries (status_enum)
  WHERE status_enum IS NOT NULL;

COMMENT ON TABLE mobile_ad_inquiries IS
  '광고 문의 — 구 ad-inquiries.json 대체 (body에 replies 등 전체 스냅샷)';
COMMENT ON COLUMN mobile_ad_inquiries.status_enum IS 'body.status (new|read|…)';
COMMENT ON COLUMN mobile_ad_inquiries.read_by_admin IS 'body.readByAdmin';
COMMENT ON COLUMN mobile_ad_inquiries.reply_count IS 'jsonb_array_length(body.replies)';
COMMENT ON COLUMN mobile_ad_inquiries.body IS '전체 아이템 JSON 스냅샷';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_ad_inquiries TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_ad_inquiries TO ilkkun;
  END IF;
END
$$;

COMMIT;
