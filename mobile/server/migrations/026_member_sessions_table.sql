-- 026_member_sessions_table.sql
-- 회원 로그인 세션(ilkkun-* 토큰) — server/data/member-sessions.json → PostgreSQL
--
-- 실제 파일 스키마: { "<token>": { "loginId": "...", "exp": <epoch_ms> }, ... }
--
-- 실행:
--   psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/026_member_sessions_table.sql
--   또는: run-remote-sql-migrations.ps1 -AllMigrations

BEGIN;

CREATE TABLE IF NOT EXISTS member_sessions (
  session_token TEXT PRIMARY KEY,
  login_id      TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  session_data  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS member_sessions_login_id_idx
  ON member_sessions (login_id);

CREATE INDEX IF NOT EXISTS member_sessions_expires_at_idx
  ON member_sessions (expires_at);

COMMENT ON TABLE member_sessions IS
  '모바일 회원 Bearer(ilkkun-*) 세션 — 구 member-sessions.json 대체';
COMMENT ON COLUMN member_sessions.session_token IS 'Bearer 토큰 전체 (ilkkun-…)';
COMMENT ON COLUMN member_sessions.expires_at IS '만료 시각 — body.exp(epoch ms) 대응';
COMMENT ON COLUMN member_sessions.session_data IS '확장 메타(선택) — { loginId, exp } 스냅샷';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE member_sessions TO ilkkun_config;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE member_sessions TO ilkkun;
  END IF;
END
$$;

COMMIT;
