-- 모바일 상·하단·페이지별 배너 JSON → PostgreSQL (doc_key별 JSON 한 덩어리)
-- 실행: sudo -u postgres psql -v ON_ERROR_STOP=1 -d ilkkun -f 006_mobile_banner_docs_table.sql

BEGIN;

CREATE TABLE IF NOT EXISTS mobile_banner_docs (
  doc_key    TEXT PRIMARY KEY CHECK (doc_key IN ('top', 'bottom', 'page')),
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mobile_banner_docs_updated_at_idx ON mobile_banner_docs (updated_at DESC);

COMMENT ON TABLE mobile_banner_docs IS 'top/bottom: 배너 배열 JSON, page: 슬롯키→배너배열 맵 JSON';

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_banner_docs TO ilkkun_config;
  END IF;
END
$$;

COMMIT;
