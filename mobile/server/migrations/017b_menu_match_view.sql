-- View ownership fix (run as postgres superuser if needed)
-- lease(점포임대) 제거 — mobile_jobs_lease* 테이블 없어도 적용 가능 (019 와 동일 unified_v)
CREATE OR REPLACE VIEW mobile_jobs_unified_v AS
  SELECT 'recruit'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_recruit
  UNION ALL
  SELECT 'search'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_search
  UNION ALL
  SELECT 'daily'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_daily
  UNION ALL
  SELECT 'alba'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_alba
  UNION ALL
  SELECT 'recruit_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_recruit_match
  UNION ALL
  SELECT 'search_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_search_match
  UNION ALL
  SELECT 'daily_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_daily_match
  UNION ALL
  SELECT 'alba_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_alba_match
  UNION ALL
  SELECT 'errand_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_errand_match
  UNION ALL
  SELECT 'closeout_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_closeout_match
  UNION ALL
  SELECT 'storeTransfer_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_store_transfer_match
  UNION ALL
  SELECT 'match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_match
  UNION ALL
  SELECT 'storeTransfer'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_store_transfer
  UNION ALL
  SELECT 'closeout'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_closeout
  UNION ALL
  SELECT 'errand'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_errand;

GRANT SELECT ON mobile_jobs_unified_v TO ilkkun_config;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ilkkun_config') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_recruit_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_search_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_daily_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_alba_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_errand_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_closeout_match TO ilkkun_config;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mobile_jobs_store_transfer_match TO ilkkun_config;
  END IF;
END
$$;
