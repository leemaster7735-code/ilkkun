-- ② 원격 설정 전용 DB 역할 (postgres 슈퍼유저로 실행 권장)
-- 실행: psql -U postgres -d ilkkun -v ON_ERROR_STOP=1 -f 002_ilkkun_config_app_role.sql
--
-- 운영 DB에 ilkkun_config 가 이미 있으면 app 사용자로 실행해도 NOTICE 후 통과합니다.
-- 비밀번호가 이 파일에 평문으로 들어 있습니다. 운영에서는 변경 후 git에 올리지 마세요.

BEGIN;

DO $$
DECLARE
  dbname text := current_database();
  is_super boolean := COALESCE(
    (SELECT rolsuper FROM pg_roles WHERE rolname = current_user),
    false
  );
BEGIN
  IF NOT is_super THEN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
      RAISE NOTICE '002: ilkkun_config already exists — skip role/grants (need postgres superuser to rotate)';
      RETURN;
    END IF;
    RAISE EXCEPTION
      '002: ilkkun_config role missing; run this file as postgres superuser (sudo -u postgres psql -d %)',
      dbname;
  END IF;

  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    CREATE ROLE ilkkun_config LOGIN PASSWORD 'Jung!@226899';
  ELSE
    ALTER ROLE ilkkun_config WITH LOGIN PASSWORD 'Jung!@226899';
  END IF;

  EXECUTE format('GRANT CONNECT ON DATABASE %I TO ilkkun_config', dbname);
  GRANT USAGE ON SCHEMA public TO ilkkun_config;

  IF to_regclass('public.admin_config_docs') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_config_docs TO ilkkun_config;
  END IF;
  IF to_regclass('public.mobile_config_docs') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_config_docs TO ilkkun_config;
  END IF;
END
$$;

COMMIT;

-- Node .env (URL — ! → %21, @ → %40):
-- ILKKUN_DATABASE_URL=postgresql://ilkkun_config:Jung%21%40226899@127.0.0.1:5432/ilkkun

-- ③ 백업 예시 (서버 cron 등):
-- pg_dump -h 127.0.0.1 -U postgres -d ilkkun -Fc -f /backup/ilkkun-$(date +%F).dump

-- ④ 이후 JSON → DB 이전 후보(우선순위 참고): registration-*, jobs.json, trade-chat-rooms.json, community-posts.json
