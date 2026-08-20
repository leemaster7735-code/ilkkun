-- 회원 FCM 디바이스 토큰 — 앱 완전 종료 후에도 채팅 푸시 발송용
-- 실행: npm run deploy:db -- -AllMigrations

BEGIN;

CREATE TABLE IF NOT EXISTS member_push_tokens (
  id           BIGSERIAL PRIMARY KEY,
  login_id     TEXT NOT NULL,
  fcm_token    TEXT NOT NULL,
  platform     TEXT NOT NULL DEFAULT 'android',
  device_label TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (login_id, fcm_token)
);

CREATE INDEX IF NOT EXISTS member_push_tokens_login_idx
  ON member_push_tokens (login_id);

COMMENT ON TABLE member_push_tokens IS '회원 단말 FCM 토큰 — 채팅 푸시(앱 종료 포함)';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE member_push_tokens TO ilkkun_config;
    GRANT USAGE, SELECT ON SEQUENCE member_push_tokens_id_seq TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
