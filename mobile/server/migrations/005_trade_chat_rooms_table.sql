-- trade-chat-rooms.json → PostgreSQL (방 단위 JSON)
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 005_trade_chat_rooms_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS trade_chat_rooms (
  room_key   TEXT PRIMARY KEY,
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trade_chat_rooms_updated_at_idx ON trade_chat_rooms (updated_at DESC);

COMMENT ON TABLE trade_chat_rooms IS '거래/상담 1:1 채팅 — body = { meta, messages, likes }';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE trade_chat_rooms TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
