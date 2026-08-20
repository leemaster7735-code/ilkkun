-- 운영자 상담·비회원 문의 — messages V2 전용 (trade_chat_rooms 와 분리)
-- 실행: npm run deploy:db -- -AllMigrations

BEGIN;

CREATE TABLE IF NOT EXISTS messages_v2_rooms (
  id            text PRIMARY KEY,
  owner_kind    text NOT NULL CHECK (owner_kind IN ('guest', 'member')),
  owner_id      text NOT NULL,
  body          jsonb NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_v2_rooms_owner_idx
  ON messages_v2_rooms (owner_kind, owner_id);

CREATE INDEX IF NOT EXISTS messages_v2_rooms_updated_idx
  ON messages_v2_rooms (updated_at DESC);

COMMENT ON TABLE messages_v2_rooms IS '운영관리자 상담·비회원 문의 — 회원↔회원 trade_chat 과 별도 저장';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE messages_v2_rooms TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
