-- 036_messages_v2_rooms_columns.sql
-- messages_v2_rooms: 운영자 상담 JSONB 핫필드 정규화 + 인덱스
-- (owner_kind / owner_id 는 020 에서 이미 컬럼화)
--
-- body 키 매핑:
--   status → status_enum
--   createdAt → created_at
--   closedAt → closed_at
--   messages[] length → message_count
--   openerKind → opener_kind
--   ownerName → owner_name
--
-- NOT NULL 보류.
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/036_messages_v2_rooms_columns.sql

BEGIN;

ALTER TABLE messages_v2_rooms
  ADD COLUMN IF NOT EXISTS status_enum TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS message_count INTEGER,
  ADD COLUMN IF NOT EXISTS opener_kind TEXT,
  ADD COLUMN IF NOT EXISTS owner_name TEXT;

COMMENT ON COLUMN messages_v2_rooms.status_enum IS 'body.status';
COMMENT ON COLUMN messages_v2_rooms.created_at IS 'body.createdAt';
COMMENT ON COLUMN messages_v2_rooms.closed_at IS 'body.closedAt';
COMMENT ON COLUMN messages_v2_rooms.message_count IS 'jsonb_array_length(body.messages)';
COMMENT ON COLUMN messages_v2_rooms.opener_kind IS 'body.openerKind';
COMMENT ON COLUMN messages_v2_rooms.owner_name IS 'body.ownerName';

UPDATE messages_v2_rooms e
SET
  status_enum = NULLIF(TRIM(COALESCE(e.body->>'status', '')), ''),
  created_at = CASE
    WHEN COALESCE(e.body->>'createdAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'createdAt')::timestamptz
    ELSE NULL
  END,
  closed_at = CASE
    WHEN COALESCE(e.body->>'closedAt', '') ~ '^\d{4}-\d{2}-\d{2}'
      THEN (e.body->>'closedAt')::timestamptz
    ELSE NULL
  END,
  message_count = CASE
    WHEN jsonb_typeof(e.body->'messages') = 'array' THEN jsonb_array_length(e.body->'messages')
    ELSE 0
  END,
  opener_kind = NULLIF(TRIM(COALESCE(e.body->>'openerKind', '')), ''),
  owner_name = NULLIF(TRIM(COALESCE(e.body->>'ownerName', '')), '')
WHERE e.status_enum IS NULL
   OR e.created_at IS NULL
   OR e.message_count IS NULL
   OR e.opener_kind IS NULL
   OR e.owner_name IS NULL
   OR (e.closed_at IS NULL AND COALESCE(e.body->>'closedAt', '') ~ '^\d{4}-\d{2}-\d{2}');

CREATE INDEX IF NOT EXISTS messages_v2_rooms_status_idx
  ON messages_v2_rooms (status_enum)
  WHERE status_enum IS NOT NULL;

CREATE INDEX IF NOT EXISTS messages_v2_rooms_created_idx
  ON messages_v2_rooms (created_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS messages_v2_rooms_open_idx
  ON messages_v2_rooms (updated_at DESC)
  WHERE closed_at IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE messages_v2_rooms TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE messages_v2_rooms TO ilkkun;
  END IF;
END
$$;

COMMIT;
