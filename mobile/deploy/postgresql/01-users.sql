-- Spring AuthService / ilkkun.sql.users-login 과 맞춤
-- 적용: psql -U postgres -d ilkkun_db -f 01-users.sql

CREATE TABLE IF NOT EXISTS users (
    id          BIGSERIAL PRIMARY KEY,
    username    VARCHAR(191) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    name        VARCHAR(255),
    role        VARCHAR(50) DEFAULT 'WORKER'
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);

COMMENT ON TABLE users IS '모바일 로그인(DB 경로). 평문 비밀번호는 ilkkun.auth.bcrypt=false 일 때만.';
