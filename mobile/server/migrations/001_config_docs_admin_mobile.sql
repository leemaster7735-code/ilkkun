-- 원격 설정 — 모바일 / PC 관리자 저장소 분리 + 제목(title)별 행 분리
-- 실행: psql -U … -d … -v ON_ERROR_STOP=1 -f 001_config_docs_admin_mobile.sql
--
-- docId 규칙(앱 envelope.id 와 동일하게 맞출 것):
--   admin.<title_key>                    → admin 테이블, doc_key = main
--   admin.<title_key>.<doc_key>          → admin 테이블, 제목별·하위문서별 독립 행
--   mobile.<title_key>
--   mobile.<title_key>.<doc_key>
--
-- title_key : 메뉴/화면 제목에 대응하는 슬러그 (예: sidebar, dashboard, sidemenu)
-- doc_key   : 같은 제목 아래 여러 조각이 필요할 때만 점으로 구분 (없으면 DB에는 main)
--
-- 이전에 본 마이그레이션(doc_id 단일 PK)을 이미 적용했다면, 아래 두 줄 주석 해제 후 한 번 실행:
-- DROP TABLE IF EXISTS admin_config_docs CASCADE;
-- DROP TABLE IF EXISTS mobile_config_docs CASCADE;

BEGIN;

CREATE TABLE IF NOT EXISTS admin_config_docs (
  title_key  TEXT NOT NULL
             CHECK (title_key ~ '^[a-z][a-z0-9_-]{0,100}$'),
  doc_key    TEXT NOT NULL DEFAULT 'main'
             CHECK (doc_key ~ '^[a-z0-9][a-z0-9_.-]{0,120}$'),
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (title_key, doc_key)
);

CREATE TABLE IF NOT EXISTS mobile_config_docs (
  title_key  TEXT NOT NULL
             CHECK (title_key ~ '^[a-z][a-z0-9_-]{0,100}$'),
  doc_key    TEXT NOT NULL DEFAULT 'main'
             CHECK (doc_key ~ '^[a-z0-9][a-z0-9_.-]{0,120}$'),
  body       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (title_key, doc_key)
);

CREATE INDEX IF NOT EXISTS admin_config_docs_updated_at_idx
  ON admin_config_docs (updated_at DESC);

CREATE INDEX IF NOT EXISTS mobile_config_docs_updated_at_idx
  ON mobile_config_docs (updated_at DESC);

COMMENT ON TABLE admin_config_docs IS 'PC 관리자 — 제목(title_key)별·doc_key별 독립 행';
COMMENT ON TABLE mobile_config_docs IS '모바일 — 제목(title_key)별·doc_key별 독립 행';

COMMIT;
