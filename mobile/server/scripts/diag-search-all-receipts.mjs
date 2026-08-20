/**
 * 모든 접수번호 검색 (날짜 범위 확장)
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
    // 20260707로 시작하는 모든 접수번호 검색
    console.log('=== 20260707로 시작하는 접수번호 검색 ===');
    const july7 = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'isMatchHistory' as is_mh, updated_at
      FROM jobs
      WHERE body->>'listingReceiptNo' LIKE '20260707%'
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${july7.rows.length} rows`);
    for (const row of july7.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, MH: ${row.is_mh}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_by_menu에서도 검색
    console.log('\n=== mobile_jobs_by_menu에서 20260707 검색 ===');
    const july7ByMenu = await pool.query(`
      SELECT menu_key, id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'isMatchHistory' as is_mh, updated_at
      FROM mobile_jobs_by_menu
      WHERE body->>'listingReceiptNo' LIKE '20260707%'
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${july7ByMenu.rows.length} rows`);
    for (const row of july7ByMenu.rows) {
      console.log(`Menu: ${row.menu_key}, ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, MH: ${row.is_mh}, Updated: ${row.updated_at}`);
    }

    // 3KUT42로 끝나는 접수번호 검색
    console.log('\n=== 3KUT42로 끝나는 접수번호 검색 ===');
    const kut42 = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'isMatchHistory' as is_mh, updated_at
      FROM jobs
      WHERE body->>'listingReceiptNo' LIKE '%3KUT42'
      ORDER BY updated_at DESC
    `);
    
    console.log(`Found ${kut42.rows.length} rows`);
    for (const row of kut42.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, MH: ${row.is_mh}, Updated: ${row.updated_at}`);
    }

    // 전체 접수번호 목록 (최근 100개)
    console.log('\n=== 최근 100개 접수번호 목록 ===');
    const allReceipts = await pool.query(`
      SELECT body->>'listingReceiptNo' as receipt_no, updated_at
      FROM jobs
      WHERE body->>'listingReceiptNo' IS NOT NULL AND body->>'listingReceiptNo' != ''
      ORDER BY updated_at DESC
      LIMIT 100
    `);
    
    console.log(`Found ${allReceipts.rows.length} receipts`);
    for (const row of allReceipts.rows) {
      console.log(`Receipt: ${row.receipt_no}, Updated: ${row.updated_at}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
