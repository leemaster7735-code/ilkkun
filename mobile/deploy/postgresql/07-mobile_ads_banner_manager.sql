-- 광고 담당자·연락처 컬럼 (mobile_ads 행 단위 저장)
-- 선행: deploy/postgresql/06-mobile_ads.sql 적용됨
--
-- 운영 적용 예:
--   psql -v ON_ERROR_STOP=1 -d "$ILKKUN_DB_NAME" -f deploy/postgresql/07-mobile_ads_banner_manager.sql
--   sudo systemctl restart ilkkun-node
--
-- 관리자 SPA 배포(정적):
--   cd /path/to/ilkkun/admin && npm run build && npm run deploy   (또는 build:deploy)

BEGIN;

ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_name TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_landline_area_code TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_landline_number TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_mobile TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_address TEXT;

COMMENT ON COLUMN mobile_ads.ad_manager_name IS '광고 담당자 이름';
COMMENT ON COLUMN mobile_ads.ad_landline_area_code IS '유선 지역번호(예 02, 031)';
COMMENT ON COLUMN mobile_ads.ad_landline_number IS '유선 나머지 번호(숫자만)';
COMMENT ON COLUMN mobile_ads.ad_manager_mobile IS '휴대폰(숫자만 저장)';
COMMENT ON COLUMN mobile_ads.ad_manager_address IS '담당자 주소(수기)';

COMMIT;
