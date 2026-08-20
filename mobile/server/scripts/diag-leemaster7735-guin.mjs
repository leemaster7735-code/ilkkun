/**
 * 일꾼시스템 기업회원(leemaster7735) 구인등록 정보 확인
 */
import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

async function main() {
  const pool = getRemoteConfigPool();
  if (!pool) {
    console.error('DB pool not available');
    process.exit(1);
  }

  try {
    // 일꾼시스템 기업회원(leemaster7735)의 구인 원글 확인
    console.log('=== 일꾼시스템 기업회원(leemaster7735) 구인 원글 ===');
    const recruitResult = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'title' as title, body->>'name' as name, body->>'storeName' as store_name, body->>'authorUserId' as author_uid, body->>'userId' as user_id, body->>'createdBy' as created_by, updated_at
      FROM mobile_jobs_recruit
      WHERE (body->>'authorUserId' = 'leemaster7735' OR body->>'userId' = 'leemaster7735' OR body->>'createdBy' = 'leemaster7735')
        AND (body->>'isMatchHistory' = 'false' OR body->>'isMatchHistory' IS NULL)
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${recruitResult.rows.length} recruit postings`);
    for (const row of recruitResult.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Title: ${row.title}, Name: ${row.name}, Store: ${row.store_name}, AuthorUID: ${row.author_uid}, UserID: ${row.user_id}, CreatedBy: ${row.created_by}, Updated: ${row.updated_at}`);
    }

    // 일꾼시스템 기업회원의 매칭내역 확인
    console.log('\n=== 일꾼시스템 기업회원(leemaster7735) 매칭내역 ===');
    const matchResult = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'matchOriginId' as origin_id, body->>'matchOriginAuthorUserId' as author_uid, body->>'matchOriginAuthorName' as author_name, body->>'matchRequesterUserId' as requester_uid, updated_at
      FROM mobile_jobs_recruit_match
      WHERE body->>'matchOriginAuthorUserId' = 'leemaster7735'
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${matchResult.rows.length} match histories`);
    for (const row of matchResult.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Origin: ${row.origin_id}, AuthorUID: ${row.author_uid}, AuthorName: ${row.author_name}, RequesterUID: ${row.requester_uid}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_by_menu에서도 확인
    console.log('\n=== mobile_jobs_by_menu recruit 메뉴 (leemaster7735) ===');
    const byMenuResult = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'title' as title, body->>'authorUserId' as author_uid, updated_at
      FROM mobile_jobs_by_menu
      WHERE menu_key = 'recruit' 
        AND (body->>'authorUserId' = 'leemaster7735' OR body->>'userId' = 'leemaster7735' OR body->>'createdBy' = 'leemaster7735')
        AND (body->>'isMatchHistory' = 'false' OR body->>'isMatchHistory' IS NULL)
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${byMenuResult.rows.length} recruit items`);
    for (const row of byMenuResult.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Title: ${row.title}, AuthorUID: ${row.author_uid}, Updated: ${row.updated_at}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
