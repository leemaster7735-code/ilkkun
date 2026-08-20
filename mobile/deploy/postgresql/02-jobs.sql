-- JobsController: SELECT * FROM jobs — 프론트 jobsRepo 매핑과 맞는 기본 컬럼
-- 적용: psql -U postgres -d ilkkun_db -f 02-jobs.sql

CREATE TABLE IF NOT EXISTS jobs (
    id               BIGSERIAL PRIMARY KEY,
    type             VARCHAR(32),
    user_id          VARCHAR(128),
    title            TEXT,
    category         VARCHAR(128),
    address          TEXT,
    pay_type         VARCHAR(64),
    pay_amount       VARCHAR(64),
    employment_type  VARCHAR(64) DEFAULT '정규',
    status           VARCHAR(64) DEFAULT '대기중',
    recruit_total    INT DEFAULT 1,
    recruit_current  INT DEFAULT 0,
    latitude         DOUBLE PRECISION,
    longitude        DOUBLE PRECISION,
    image            TEXT,
    period           TEXT,
    work_time        TEXT,
    holiday          TEXT,
    message          TEXT,
    created_at       TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jobs_type ON jobs (type);
CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs (created_at DESC);

COMMENT ON TABLE jobs IS '공고 목록 API(/jobs). 컬럼은 필요 시 ALTER 로 확장.';
