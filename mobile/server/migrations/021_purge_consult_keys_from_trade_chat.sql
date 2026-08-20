-- trade_chat_* 테이블에 섞여 있던 운영자 상담·비회원 문의 레거시 키 제거
-- (신규 상담은 messages_v2_rooms 만 사용)
-- 실행: npm run deploy:db -- -AllMigrations

BEGIN;

DELETE FROM mobile_trade_chat_rooms_by_domain
 WHERE room_key LIKE 'pc-admin-member%'
    OR room_key LIKE 'mobile-site-inbox%'
    OR room_key LIKE 't2_admin-support_b_%';

DELETE FROM trade_chat_rooms
 WHERE room_key LIKE 'pc-admin-member%'
    OR room_key LIKE 'mobile-site-inbox%'
    OR room_key LIKE 't2_admin-support_b_%';

COMMIT;
