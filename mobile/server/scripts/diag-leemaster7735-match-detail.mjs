/**
 * 일꾼시스템 기업회원(leemaster7735) 최신 매칭 상세 확인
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
    // 최신 매칭내역 상세 확인
    console.log('=== 최신 매칭내역 상세 확인 ===');
    const latestMatch = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, 
             body->>'matchOriginId' as origin_id, 
             body->>'matchOriginAuthorUserId' as author_uid, 
             body->>'matchOriginAuthorName' as author_name,
             body->>'matchRequesterUserId' as requester_uid,
             body->>'matchRequesterName' as requester_name,
             updated_at
      FROM mobile_jobs_recruit_match
      WHERE body->>'isMatchHistory' = 'true'
      ORDER BY updated_at DESC
      LIMIT 5
    `);
    
    console.log(`Found ${latestMatch.rows.length} latest matches`);
    for (const row of latestMatch.rows) {
      console.log(`\n--- ID: ${row.id} ---`);
      console.log(`Receipt: ${row.receipt_no}`);
      console.log(`Status: ${row.status}`);
      console.log(`Origin ID: ${row.origin_id}`);
      console.log(`Author UID: ${row.author_uid}`);
      console.log(`Author Name: ${row.author_name}`);
      console.log(`Requester UID: ${row.requester_uid}`);
      console.log(`Requester Name: ${row.requester_name}`);
      console.log(`Updated: ${row.updated_at}`);
      
      // 원글 확인
      if (row.origin_id) {
        const origin = await pool.query(`
          SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status,
                 body->>'authorUserId' as author_uid, body->>'userId' as user_id,
                 body->>'createdBy' as created_by, body->>'name' as name,
                 body->>'storeName' as store_name
          FROM mobile_jobs_recruit
          WHERE id = $1
        `, [row.origin_id]);
        
        if (origin.rows.length > 0) {
          const o = origin.rows[0];
          console.log(`\n  [Origin] ID: ${o.id}, Receipt: ${o.receipt_no}, Status: ${o.status}`);
          console.log(`  [Origin] AuthorUID: ${o.author_uid}, UserID: ${o.user_id}, CreatedBy: ${o.created_by}`);
          console.log(`  [Origin] Name: ${o.name}, Store: ${o.store_name}`);
        }
      }
    }

    // leemaster7735가 등록자인 매칭 확인
    console.log('\n\n=== leemaster7735가 등록자인 매칭 확인 ===');
    const registrantMatches = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, 
             body->>'matchOriginId' as origin_id, 
             body->>'matchOriginAuthorUserId' as author_uid, 
             body->>'matchOriginAuthorName' as author_name,
             updated_at
      FROM mobile_jobs_recruit_match
      WHERE body->>'matchOriginAuthorUserId' = 'leemaster7735'
      ORDER BY updated_at DESC
      LIMIT 5
    `);
    
    console.log(`Found ${registrantMatches.rows.length} registrant matches`);
    for (const row of registrantMatches.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, AuthorUID: ${row.author_uid}, AuthorName: ${row.author_name}, Updated: ${row.updated_at}`);
    }

    // leemaster7735가 신청자인 매칭 확인
    console.log('\n=== leemaster7735가 신청자인 매칭 확인 ===');
    const applicantMatches = await pool.query(`
      SELECT id, body->>'listingReceiptNo' as receipt_no, body->>'status' as status, 
             body->>'matchRequesterUserId' as requester_uid,
             updated_at
      FROM mobile_jobs_recruit_match
      WHERE body->>'matchRequesterUserId' = 'leemaster7735'
      ORDER BY updated_at DESC
      LIMIT 5
    `);
    
    console.log(`Found ${applicantMatches.rows.length} applicant matches`);
    for (const row of applicantMatches.rows) {
      console.log(`ID: ${row.id}, Receipt: ${row.receipt_no}, Status: ${row.status}, RequesterUID: ${row.requester_uid}, Updated: ${row.updated_at}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
