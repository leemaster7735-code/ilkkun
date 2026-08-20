-- registration-pending / registration-accounts / member-notifications JSON → PostgreSQL
-- doc_key: pending (배열), accounts ({ users }), notifications ({ version, byLoginId })
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 007_registration_docs_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS registration_docs (
  doc_key    TEXT PRIMARY KEY CHECK (doc_key IN ('pending', 'accounts', 'notifications')),
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS registration_docs_updated_at_idx ON registration_docs (updated_at DESC);

COMMENT ON TABLE registration_docs IS '파일 기반 가입·계정·알림 — body 형식은 기존 JSON 파일과 동일';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE registration_docs TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
