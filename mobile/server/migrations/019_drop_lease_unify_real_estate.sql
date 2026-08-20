-- 점포임대(lease) 메뉴 완전 제거 — 부동산(storeTransfer) 단일 메뉴로 통합
-- 기존 lease 데이터는 삭제됩니다(요청: 점포임대 완전 삭제).

-- unified_v 가 lease 테이블에 의존하므로 DROP 전에 뷰에서 lease 분기 제거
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

-- legacy by_menu 테이블에서 lease 행 제거 + CHECK 에서 lease 키 제외 (018 보정)
DELETE FROM mobile_jobs_by_menu WHERE menu_key IN ('lease', 'lease_match');

ALTER TABLE mobile_jobs_by_menu DROP CONSTRAINT IF EXISTS mobile_jobs_by_menu_menu_key_check;

ALTER TABLE mobile_jobs_by_menu ADD CONSTRAINT mobile_jobs_by_menu_menu_key_check
  CHECK (menu_key IN (
    'recruit', 'search', 'daily', 'alba', 'match',
    'recruit_match', 'search_match', 'daily_match', 'alba_match',
    'errand_match', 'closeout_match', 'storeTransfer_match',
    'storeTransfer', 'closeout', 'errand'
  ));

DROP TABLE IF EXISTS mobile_jobs_lease_match;
DROP TABLE IF EXISTS mobile_jobs_lease;

-- body.category / page 라벨 마이그레이션 (상점승계 → 부동산)
UPDATE mobile_jobs_store_transfer
SET body = jsonb_set(
  jsonb_set(body, '{category}', '"부동산"', true),
  '{page}', '"부동산"', true
)
WHERE body->>'category' IN ('상점승계', '부동산')
   OR body->>'page' IN ('상점승계', '부동산', '매장 양도양수');

UPDATE mobile_jobs_store_transfer_match
SET body = jsonb_set(body, '{matchSourcePage}', '"부동산"', true)
WHERE body->>'matchSourcePage' IN ('상점승계', '부동산');

-- MH 통합 조회 뷰 (lease 제외) — mobile_jobs_by_menu 는 물리 테이블 유지
CREATE OR REPLACE VIEW mobile_jobs_by_menu_match AS
  SELECT 'storeTransfer_match'::TEXT AS menu_key, id, body, updated_at FROM mobile_jobs_store_transfer_match
  UNION ALL
  SELECT 'recruit_match'::TEXT, id, body, updated_at FROM mobile_jobs_recruit_match
  UNION ALL
  SELECT 'search_match'::TEXT, id, body, updated_at FROM mobile_jobs_search_match
  UNION ALL
  SELECT 'daily_match'::TEXT, id, body, updated_at FROM mobile_jobs_daily_match
  UNION ALL
  SELECT 'alba_match'::TEXT, id, body, updated_at FROM mobile_jobs_alba_match
  UNION ALL
  SELECT 'closeout_match'::TEXT, id, body, updated_at FROM mobile_jobs_closeout_match
  UNION ALL
  SELECT 'errand_match'::TEXT, id, body, updated_at FROM mobile_jobs_errand_match;

GRANT SELECT ON mobile_jobs_by_menu_match TO ilkkun_config;
