-- 광고 담당자 이메일 (관리자 광고배너·광고관리메인)
ALTER TABLE mobile_ads ADD COLUMN IF NOT EXISTS ad_manager_email TEXT;

COMMENT ON COLUMN mobile_ads.ad_manager_email IS '광고 담당자 이메일';
