-- 034_trade_chat_rooms_columns.sql
-- trade_chat_rooms / mobile_trade_chat_rooms_by_domain: meta·집계 핫필드 정규화 + 인덱스
--
-- body 키 매핑:
--   meta.listingId → listing_id
--   meta.buyerUserId → buyer_user_id
--   meta.sellerSideId → seller_side_id
--   meta.categoryLabel|category → category_label
--   messages[] length → message_count
--   likes 객체 키 수 또는 배열 길이 → like_count
--   마지막 메시지 createdAt|at|ts → last_message_at
--
-- NOT NULL 보류.
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/034_trade_chat_rooms_columns.sql

BEGIN;

-- ══════════════════════════════════════════════════════════════════════
-- 1) mobile_trade_chat_rooms_by_domain (운영 주 테이블)
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE mobile_trade_chat_rooms_by_domain
  ADD COLUMN IF NOT EXISTS listing_id TEXT,
  ADD COLUMN IF NOT EXISTS buyer_user_id TEXT,
  ADD COLUMN IF NOT EXISTS seller_side_id TEXT,
  ADD COLUMN IF NOT EXISTS category_label TEXT,
  ADD COLUMN IF NOT EXISTS message_count INTEGER,
  ADD COLUMN IF NOT EXISTS like_count INTEGER,
  ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ;

COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.listing_id IS 'body.meta.listingId';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.buyer_user_id IS 'body.meta.buyerUserId';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.seller_side_id IS 'body.meta.sellerSideId';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.category_label IS 'body.meta.categoryLabel|category';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.message_count IS 'jsonb_array_length(body.messages)';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.like_count IS 'body.likes 집계';
COMMENT ON COLUMN mobile_trade_chat_rooms_by_domain.last_message_at IS 'messages 마지막 시각 또는 updated_at';

UPDATE mobile_trade_chat_rooms_by_domain e
SET
  listing_id = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,listingId}',
    e.body->>'listingId',
    ''
  )), ''),
  buyer_user_id = NULLIF(TRIM(LOWER(COALESCE(
    e.body#>>'{meta,buyerUserId}',
    e.body->>'buyerUserId',
    ''
  ))), ''),
  seller_side_id = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,sellerSideId}',
    e.body->>'sellerSideId',
    ''
  )), ''),
  category_label = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,categoryLabel}',
    e.body#>>'{meta,category}',
    e.body->>'categoryLabel',
    ''
  )), ''),
  message_count = CASE
    WHEN jsonb_typeof(e.body->'messages') = 'array' THEN jsonb_array_length(e.body->'messages')
    ELSE 0
  END,
  like_count = CASE
    WHEN jsonb_typeof(e.body->'likes') = 'array' THEN jsonb_array_length(e.body->'likes')
    WHEN jsonb_typeof(e.body->'likes') = 'object' THEN (
      SELECT COUNT(*)::integer FROM jsonb_object_keys(e.body->'likes') AS k(key)
    )
    WHEN (e.body->>'likes') ~ '^-?\d+$' THEN (e.body->>'likes')::integer
    ELSE 0
  END,
  last_message_at = COALESCE(
    CASE
      WHEN jsonb_typeof(e.body->'messages') = 'array'
        AND jsonb_array_length(e.body->'messages') > 0
        AND COALESCE(
          e.body->'messages'->-1->>'createdAt',
          e.body->'messages'->-1->>'at',
          e.body->'messages'->-1->>'ts',
          ''
        ) ~ '^\d{4}-\d{2}-\d{2}'
      THEN COALESCE(
        e.body->'messages'->-1->>'createdAt',
        e.body->'messages'->-1->>'at',
        e.body->'messages'->-1->>'ts'
      )::timestamptz
      ELSE NULL
    END,
    e.updated_at
  )
WHERE e.listing_id IS NULL
   OR e.buyer_user_id IS NULL
   OR e.seller_side_id IS NULL
   OR e.message_count IS NULL
   OR e.like_count IS NULL
   OR e.last_message_at IS NULL;

CREATE INDEX IF NOT EXISTS mobile_trade_by_domain_listing_idx
  ON mobile_trade_chat_rooms_by_domain (listing_id)
  WHERE listing_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_trade_by_domain_buyer_idx
  ON mobile_trade_chat_rooms_by_domain (buyer_user_id)
  WHERE buyer_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_trade_by_domain_seller_idx
  ON mobile_trade_chat_rooms_by_domain (seller_side_id)
  WHERE seller_side_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS mobile_trade_by_domain_last_msg_idx
  ON mobile_trade_chat_rooms_by_domain (domain_key, last_message_at DESC NULLS LAST);

-- ══════════════════════════════════════════════════════════════════════
-- 2) trade_chat_rooms (레거시 flat + domain_key)
-- ══════════════════════════════════════════════════════════════════════
ALTER TABLE trade_chat_rooms
  ADD COLUMN IF NOT EXISTS domain_key TEXT,
  ADD COLUMN IF NOT EXISTS listing_id TEXT,
  ADD COLUMN IF NOT EXISTS buyer_user_id TEXT,
  ADD COLUMN IF NOT EXISTS seller_side_id TEXT,
  ADD COLUMN IF NOT EXISTS category_label TEXT,
  ADD COLUMN IF NOT EXISTS message_count INTEGER,
  ADD COLUMN IF NOT EXISTS like_count INTEGER,
  ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ;

COMMENT ON COLUMN trade_chat_rooms.domain_key IS '메뉴 도메인 키 (by_domain 과 동일 의미)';
COMMENT ON COLUMN trade_chat_rooms.listing_id IS 'body.meta.listingId';

UPDATE trade_chat_rooms e
SET
  listing_id = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,listingId}',
    e.body->>'listingId',
    ''
  )), ''),
  buyer_user_id = NULLIF(TRIM(LOWER(COALESCE(
    e.body#>>'{meta,buyerUserId}',
    e.body->>'buyerUserId',
    ''
  ))), ''),
  seller_side_id = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,sellerSideId}',
    e.body->>'sellerSideId',
    ''
  )), ''),
  category_label = NULLIF(TRIM(COALESCE(
    e.body#>>'{meta,categoryLabel}',
    e.body#>>'{meta,category}',
    e.body->>'categoryLabel',
    ''
  )), ''),
  message_count = CASE
    WHEN jsonb_typeof(e.body->'messages') = 'array' THEN jsonb_array_length(e.body->'messages')
    ELSE 0
  END,
  like_count = CASE
    WHEN jsonb_typeof(e.body->'likes') = 'array' THEN jsonb_array_length(e.body->'likes')
    WHEN jsonb_typeof(e.body->'likes') = 'object' THEN (
      SELECT COUNT(*)::integer FROM jsonb_object_keys(e.body->'likes') AS k(key)
    )
    WHEN (e.body->>'likes') ~ '^-?\d+$' THEN (e.body->>'likes')::integer
    ELSE 0
  END,
  last_message_at = COALESCE(
    CASE
      WHEN jsonb_typeof(e.body->'messages') = 'array'
        AND jsonb_array_length(e.body->'messages') > 0
        AND COALESCE(
          e.body->'messages'->-1->>'createdAt',
          e.body->'messages'->-1->>'at',
          e.body->'messages'->-1->>'ts',
          ''
        ) ~ '^\d{4}-\d{2}-\d{2}'
      THEN COALESCE(
        e.body->'messages'->-1->>'createdAt',
        e.body->'messages'->-1->>'at',
        e.body->'messages'->-1->>'ts'
      )::timestamptz
      ELSE NULL
    END,
    e.updated_at
  )
WHERE e.listing_id IS NULL
   OR e.buyer_user_id IS NULL
   OR e.seller_side_id IS NULL
   OR e.message_count IS NULL
   OR e.like_count IS NULL
   OR e.last_message_at IS NULL;

CREATE INDEX IF NOT EXISTS trade_chat_rooms_listing_idx
  ON trade_chat_rooms (listing_id)
  WHERE listing_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS trade_chat_rooms_buyer_idx
  ON trade_chat_rooms (buyer_user_id)
  WHERE buyer_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS trade_chat_rooms_last_msg_idx
  ON trade_chat_rooms (last_message_at DESC NULLS LAST);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE trade_chat_rooms TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_trade_chat_rooms_by_domain TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE trade_chat_rooms TO ilkkun;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_trade_chat_rooms_by_domain TO ilkkun;
  END IF;
END
$$;

COMMIT;
