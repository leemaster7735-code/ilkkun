/**
 * 현재 구인 페이지 등록 정보 확인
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
    // mobile_jobs_recruit 테이블 확인 (구인 원글)
    console.log('=== mobile_jobs_recruit 테이블 (구인 원글) ===');
    const recruitResult = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'title' as title, body->>'name' as name, body->>'storeName' as store_name, updated_at
      FROM mobile_jobs_recruit
      WHERE body->>'isMatchHistory' = 'false' OR body->>'isMatchHistory' IS NULL
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${recruitResult.rows.length} recruit postings`);
    for (const row of recruitResult.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Title: ${row.title}, Name: ${row.name}, Store: ${row.store_name}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_recruit_match 테이블 확인 (구인 매칭내역)
    console.log('\n=== mobile_jobs_recruit_match 테이블 (구인 매칭내역) ===');
    const recruitMatchResult = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'matchOriginId' as origin_id, body->>'matchOriginAuthorUserId' as author_uid, body->>'matchOriginAuthorName' as author_name, updated_at
      FROM mobile_jobs_recruit_match
      WHERE body->>'isMatchHistory' = 'true'
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${recruitMatchResult.rows.length} match histories`);
    for (const row of recruitMatchResult.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Origin: ${row.origin_id}, AuthorUID: ${row.author_uid}, AuthorName: ${row.author_name}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_by_menu 테이블 recruit 메뉴 확인
    console.log('\n=== mobile_jobs_by_menu recruit 메뉴 ===');
    const byMenuRecruit = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'title' as title, body->>'name' as name, body->>'isMatchHistory' as is_mh, updated_at
      FROM mobile_jobs_by_menu
      WHERE menu_key = 'recruit' AND (body->>'isMatchHistory' = 'false' OR body->>'isMatchHistory' IS NULL)
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${byMenuRecruit.rows.length} recruit items`);
    for (const row of byMenuRecruit.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Title: ${row.title}, Name: ${row.name}, MH: ${row.is_mh}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_by_menu 테이블 match 메뉴 확인
    console.log('\n=== mobile_jobs_by_menu match 메뉴 ===');
    const byMenuMatch = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'matchOriginId' as origin_id, body->>'matchOriginAuthorUserId' as author_uid, body->>'matchOriginAuthorName' as author_name, updated_at
      FROM mobile_jobs_by_menu
      WHERE menu_key = 'match' AND body->>'isMatchHistory' = 'true'
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${byMenuMatch.rows.length} match items`);
    for (const row of byMenuMatch.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, Origin: ${row.origin_id}, AuthorUID: ${row.author_uid}, AuthorName: ${row.author_name}, Updated: ${row.updated_at}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
