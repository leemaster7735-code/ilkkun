-- 메뉴 id · 테이블명을 캐노니컬 키로 통일 (구인=guin, 구직=gujik, 부동산=store, 상품판매=auction)
-- 이미 새 이름이면 건너뜀.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_recruit')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_guin') THEN
    ALTER TABLE mobile_jobs_recruit RENAME TO mobile_jobs_guin;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_recruit_match')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_guin_match') THEN
    ALTER TABLE mobile_jobs_recruit_match RENAME TO mobile_jobs_guin_match;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_search')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_gujik') THEN
    ALTER TABLE mobile_jobs_search RENAME TO mobile_jobs_gujik;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_search_match')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_gujik_match') THEN
    ALTER TABLE mobile_jobs_search_match RENAME TO mobile_jobs_gujik_match;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_closeout')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_auction') THEN
    ALTER TABLE mobile_jobs_closeout RENAME TO mobile_jobs_auction;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_closeout_match')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_auction_match') THEN
    ALTER TABLE mobile_jobs_closeout_match RENAME TO mobile_jobs_auction_match;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_store_transfer')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_store') THEN
    ALTER TABLE mobile_jobs_store_transfer RENAME TO mobile_jobs_store;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_store_transfer_match')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='mobile_jobs_store_match') THEN
    ALTER TABLE mobile_jobs_store_transfer_match RENAME TO mobile_jobs_store_match;
  END IF;
END $$;
