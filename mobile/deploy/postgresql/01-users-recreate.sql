-- 기존 users 가 다른 프로그램용 스키마일 때만 사용 (데이터 삭제됨)
-- 적용: sudo -u postgres psql -d ilkkun_db -f 01-users-recreate.sql

DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
    id          BIGSERIAL PRIMARY KEY,
    username    VARCHAR(191) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    name        VARCHAR(255),
    role        VARCHAR(50) DEFAULT 'WORKER'
);

CREATE INDEX idx_users_username ON users (username);

COMMENT ON TABLE users IS '모바일 로그인(DB 경로). 평문 비밀번호는 ilkkun.auth.bcrypt=false 일 때만.';
