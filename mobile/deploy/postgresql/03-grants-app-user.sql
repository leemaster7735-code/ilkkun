-- Spring datasource 사용자(기본 예: ilkkun)에게 권한 — PostgreSQL 슈퍼유저로 실행
-- 롤명이 다르면 아래 ilkkun 을 바꾸세요.

GRANT USAGE ON SCHEMA public TO ilkkun;
GRANT ALL PRIVILEGES ON TABLE users TO ilkkun;
GRANT ALL PRIVILEGES ON TABLE jobs TO ilkkun;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ilkkun;
