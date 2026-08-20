-- mobile_jobs_by_menu.menu_key — *_match 메뉴 키 허용 (isolation+byMenu 이중 쓰기·뷰 백필 대비)
-- lease/lease_match 제외 (019 와 동일)
ALTER TABLE mobile_jobs_by_menu DROP CONSTRAINT IF EXISTS mobile_jobs_by_menu_menu_key_check;

ALTER TABLE mobile_jobs_by_menu ADD CONSTRAINT mobile_jobs_by_menu_menu_key_check
  CHECK (menu_key IN (
    'recruit', 'search', 'daily', 'alba', 'match',
    'recruit_match', 'search_match', 'daily_match', 'alba_match',
    'errand_match', 'closeout_match', 'storeTransfer_match',
    'storeTransfer', 'closeout', 'errand'
  ));
