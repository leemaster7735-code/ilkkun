/**
 * 최근 구인매칭 데이터 확인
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
    // 최근 jobs 테이블 데이터 확인
    console.log('=== 최근 jobs 테이블 데이터 (구인매칭 관련) ===');
    const recentJobs = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'isMatchHistory' as is_mh, body->>'matchOriginId' as origin_id, updated_at
      FROM jobs
      WHERE body->>'isMatchHistory' = 'true' OR body->>'status' LIKE '%매칭%'
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${recentJobs.rows.length} rows`);
    for (const row of recentJobs.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, MH: ${row.is_mh}, Origin: ${row.origin_id}, Updated: ${row.updated_at}`);
    }

    // mobile_jobs_by_menu 테이블 확인
    console.log('\n=== 최근 mobile_jobs_by_menu 데이터 (구인매칭 관련) ===');
    const recentByMenu = await pool.query(`
      SELECT menu_key, id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, body->>'isMatchHistory' as is_mh, body->>'matchOriginId' as origin_id, updated_at
      FROM mobile_jobs_by_menu
      WHERE body->>'isMatchHistory' = 'true' OR body->>'status' LIKE '%매칭%'
      ORDER BY updated_at DESC
      LIMIT 20
    `);
    
    console.log(`Found ${recentByMenu.rows.length} rows`);
    for (const row of recentByMenu.rows) {
      console.log(`Menu: ${row.menu_key}, ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, MH: ${row.is_mh}, Origin: ${row.origin_id}, Updated: ${row.updated_at}`);
    }

    // 테이블 목록 확인
    console.log('\n=== 모든 테이블 목록 (mobile_jobs_*) ===');
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name LIKE 'mobile_jobs_%'
      ORDER BY table_name
    `);
    
    console.log(`Found ${tables.rows.length} tables`);
    for (const row of tables.rows) {
      console.log(`  - ${row.table_name}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
