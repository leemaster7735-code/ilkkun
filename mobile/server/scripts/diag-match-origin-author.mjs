/**
 * 접수번호로 구인매칭 상태 진단
 * node server/scripts/diag-match-origin-author.mjs <접수번호>
 */
import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

const receiptNo = process.argv[2];
if (!receiptNo) {
  console.error('Usage: node server/scripts/diag-match-origin-author.mjs <접수번호>');
  process.exit(1);
}

async function main() {
  const pool = getRemoteConfigPool();
  if (!pool) {
    console.error('DB pool not available');
    process.exit(1);
  }

  try {
    // jobs 테이블에서 접수번호 검색 (listingReceiptNo 필드)
    const jobsResult = await pool.query(
      `SELECT id, body FROM jobs WHERE body->>'listingReceiptNo' = $1 OR body->>'id' = $1 OR id = $1 LIMIT 10`,
      [receiptNo]
    );
    
    console.log(`=== jobs 테이블 검색 결과 (${receiptNo}) ===`);
    console.log(`Found ${jobsResult.rows.length} rows`);
    
    for (const row of jobsResult.rows) {
      const body = row.body;
      console.log(`\n--- ID: ${row.id} ---`);
      console.log(`isMatchHistory: ${body.isMatchHistory}`);
      console.log(`status: ${body.status}`);
      console.log(`matchOriginId: ${body.matchOriginId}`);
      console.log(`matchOriginAuthorUserId: ${body.matchOriginAuthorUserId}`);
      console.log(`matchOriginAuthorName: ${body.matchOriginAuthorName}`);
      console.log(`authorUserId: ${body.authorUserId}`);
      console.log(`userId: ${body.userId}`);
      console.log(`createdBy: ${body.createdBy}`);
      console.log(`authorLoginId: ${body.authorLoginId}`);
      console.log(`loginId: ${body.loginId}`);
      console.log(`memberNo: ${body.memberNo}`);
      console.log(`authorMemberNo: ${body.authorMemberNo}`);
    }

    // mobile_jobs_by_menu 테이블 검색
    const byMenuResult = await pool.query(
      `SELECT menu_key, id, body FROM mobile_jobs_by_menu WHERE body->>'listingReceiptNo' = $1 OR body->>'id' = $1 OR id = $1 LIMIT 10`,
      [receiptNo]
    );
    
    console.log(`\n=== mobile_jobs_by_menu 테이블 검색 결과 (${receiptNo}) ===`);
    console.log(`Found ${byMenuResult.rows.length} rows`);
    
    for (const row of byMenuResult.rows) {
      const body = row.body;
      console.log(`\n--- Menu: ${row.menu_key}, ID: ${row.id} ---`);
      console.log(`isMatchHistory: ${body.isMatchHistory}`);
      console.log(`status: ${body.status}`);
      console.log(`matchOriginId: ${body.matchOriginId}`);
      console.log(`matchOriginAuthorUserId: ${body.matchOriginAuthorUserId}`);
      console.log(`matchOriginAuthorName: ${body.matchOriginAuthorName}`);
      console.log(`authorUserId: ${body.authorUserId}`);
      console.log(`userId: ${body.userId}`);
      console.log(`createdBy: ${body.createdBy}`);
      console.log(`authorLoginId: ${body.authorLoginId}`);
      console.log(`loginId: ${body.loginId}`);
      console.log(`memberNo: ${body.memberNo}`);
      console.log(`authorMemberNo: ${body.authorMemberNo}`);
    }

    // mobile_jobs_guin 테이블 검색
    try {
      const guinResult = await pool.query(
        `SELECT id, body FROM mobile_jobs_guin WHERE body->>'listingReceiptNo' = $1 OR body->>'id' = $1 OR id = $1 LIMIT 10`,
        [receiptNo]
      );
      
      console.log(`\n=== mobile_jobs_guin 테이블 검색 결과 (${receiptNo}) ===`);
      console.log(`Found ${guinResult.rows.length} rows`);
      
      for (const row of guinResult.rows) {
        const body = row.body;
        console.log(`\n--- ID: ${row.id} ---`);
        console.log(`isMatchHistory: ${body.isMatchHistory}`);
        console.log(`status: ${body.status}`);
        console.log(`matchOriginId: ${body.matchOriginId}`);
        console.log(`matchOriginAuthorUserId: ${body.matchOriginAuthorUserId}`);
        console.log(`matchOriginAuthorName: ${body.matchOriginAuthorName}`);
        console.log(`authorUserId: ${body.authorUserId}`);
        console.log(`userId: ${body.userId}`);
        console.log(`createdBy: ${body.createdBy}`);
        console.log(`authorLoginId: ${body.authorLoginId}`);
        console.log(`loginId: ${body.loginId}`);
        console.log(`memberNo: ${body.memberNo}`);
        console.log(`authorMemberNo: ${body.authorMemberNo}`);
      }
    } catch (e) {
      console.log(`\n=== mobile_jobs_guin 테이블 없음 또는 오류 ===`);
      console.log(e.message);
    }

    // mobile_jobs_guin_match 테이블 검색
    try {
      const guinMatchResult = await pool.query(
        `SELECT id, body FROM mobile_jobs_guin_match WHERE body->>'listingReceiptNo' = $1 OR body->>'id' = $1 OR id = $1 LIMIT 10`,
        [receiptNo]
      );
      
      console.log(`\n=== mobile_jobs_guin_match 테이블 검색 결과 (${receiptNo}) ===`);
      console.log(`Found ${guinMatchResult.rows.length} rows`);
      
      for (const row of guinMatchResult.rows) {
        const body = row.body;
        console.log(`\n--- ID: ${row.id} ---`);
        console.log(`isMatchHistory: ${body.isMatchHistory}`);
        console.log(`status: ${body.status}`);
        console.log(`matchOriginId: ${body.matchOriginId}`);
        console.log(`matchOriginAuthorUserId: ${body.matchOriginAuthorUserId}`);
        console.log(`matchOriginAuthorName: ${body.matchOriginAuthorName}`);
        console.log(`authorUserId: ${body.authorUserId}`);
        console.log(`userId: ${body.userId}`);
        console.log(`createdBy: ${body.createdBy}`);
        console.log(`authorLoginId: ${body.authorLoginId}`);
        console.log(`loginId: ${body.loginId}`);
        console.log(`memberNo: ${body.memberNo}`);
        console.log(`authorMemberNo: ${body.authorMemberNo}`);
      }
    } catch (e) {
      console.log(`\n=== mobile_jobs_guin_match 테이블 없음 또는 오류 ===`);
      console.log(e.message);
    }

  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
