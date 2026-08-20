-- 구인 Soft Delete + 매칭내역 (PostgreSQL)
-- 실행: psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/011_ilkkun_guin_soft_delete.sql
--
-- 기존 모바일 jobs 는 JSONB body(`jobs`, `mobile_jobs_recruit` 등)를 계속 사용합니다.
-- body.isDeleted = true 이면 목록·조회에서 제외됩니다(Node `jobFromPgRow` 필터).
-- 아래 정규화 테이블은 신규 구인 전용·관리/리포팅용(선택). payload 에 전체 job JSON 보관.

BEGIN;

-- 1. 구인 원글 (선택 — 신규 스토어)
CREATE TABLE IF NOT EXISTS ilkkun_jobs (
    id VARCHAR(50) PRIMARY KEY,
    author_user_id VARCHAR(50) NOT NULL,
    author_name VARCHAR(100),
    title VARCHAR(255) NOT NULL DEFAULT '',
    recruit_total INT DEFAULT 1,
    recruit_current INT DEFAULT 0,
    status VARCHAR(20) DEFAULT '구인중',
    match_window_expires_at TIMESTAMPTZ,
    match_requester_user_id VARCHAR(50),
    match_requester_name VARCHAR(100),
    listing_receipt_no VARCHAR(32),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. 매칭내역
CREATE TABLE IF NOT EXISTS ilkkun_match_history (
    id VARCHAR(50) PRIMARY KEY,
    match_origin_id VARCHAR(50) NOT NULL REFERENCES ilkkun_jobs(id) ON DELETE CASCADE,
    match_source_page VARCHAR(20) NOT NULL DEFAULT '구인',
    status VARCHAR(20) NOT NULL DEFAULT '구인매칭진행',
    matched_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    match_origin_author_user_id VARCHAR(50),
    match_origin_author_name VARCHAR(100),
    local_updated_at BIGINT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_ilkkun_jobs_is_deleted ON ilkkun_jobs(is_deleted);
CREATE INDEX IF NOT EXISTS idx_ilkkun_jobs_receipt ON ilkkun_jobs(listing_receipt_no);
CREATE INDEX IF NOT EXISTS idx_ilkkun_mh_origin_id ON ilkkun_match_history(match_origin_id);
CREATE INDEX IF NOT EXISTS idx_ilkkun_mh_deleted ON ilkkun_match_history(is_deleted);

-- 기존 JSONB jobs — isDeleted 필터 가속(선택)
CREATE INDEX IF NOT EXISTS jobs_body_not_deleted_idx
  ON jobs ((body->>'isDeleted'))
  WHERE (body->>'isDeleted') IS DISTINCT FROM 'true';

COMMENT ON TABLE ilkkun_jobs IS '구인 원글 정규화(선택). 운영 기본은 mobile_jobs_recruit JSONB + isDeleted 플래그.';

COMMIT;
