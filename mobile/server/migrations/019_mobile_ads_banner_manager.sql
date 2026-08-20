-- mobile_ads 광고 담당자·연락처 컬럼 (bannerDbOps SELECT/INSERT 와 동기)
-- 선행: 007_mobile_ads_table.sql

BEGIN;

ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_name TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_landline_area_code TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_landline_number TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_mobile TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_address TEXT;
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_email TEXT;

COMMENT ON COLUMN mobile_ads.ad_manager_name IS '광고 담당자 이름';
COMMENT ON COLUMN mobile_ads.ad_landline_area_code IS '유선 지역번호(예 02, 031)';
COMMENT ON COLUMN mobile_ads.ad_landline_number IS '유선 나머지 번호(숫자만)';
COMMENT ON COLUMN mobile_ads.ad_manager_mobile IS '휴대폰(숫자만 저장)';
COMMENT ON COLUMN mobile_ads.ad_manager_address IS '담당자 주소(수기)';
COMMENT ON COLUMN mobile_ads.ad_manager_email IS '광고 담당자 이메일';

COMMIT;
