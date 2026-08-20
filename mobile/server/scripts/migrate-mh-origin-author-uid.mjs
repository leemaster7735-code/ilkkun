/**
 * 기존 MH 행의 matchOriginAuthorUserId 복구 마이그레이션
 * 원글에서 authorUserId를 가져와 MH 행에 주입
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
    console.log('=== MH 행 matchOriginAuthorUserId 복구 시작 ===');

    // matchOriginAuthorUserId가 null인 MH 행 찾기
    const nullAuthorUidMatches = await pool.query(`
      SELECT id, body->>'matchOriginId' as origin_id, body->>'matchOriginAuthorUserId' as author_uid
      FROM mobile_jobs_recruit_match
      WHERE body->>'isMatchHistory' = 'true'
        AND (body->>'matchOriginAuthorUserId' IS NULL OR body->>'matchOriginAuthorUserId' = '')
        AND body->>'matchOriginId' IS NOT NULL
        AND body->>'matchOriginId' != ''
      LIMIT 1000
    `);

    console.log(`Found ${nullAuthorUidMatches.rows.length} MH rows with null matchOriginAuthorUserId`);

    let updatedCount = 0;
    let skippedCount = 0;

    for (const row of nullAuthorUidMatches.rows) {
      const mhId = row.id;
      const originId = row.origin_id;

      if (!originId) {
        console.log(`Skipping ${mhId}: no origin_id`);
        skippedCount++;
        continue;
      }

      // 원글에서 authorUserId 가져오기
      const originResult = await pool.query(`
        SELECT id, body
        FROM mobile_jobs_recruit
        WHERE id = $1
      `, [originId]);

      if (originResult.rows.length === 0) {
        console.log(`Skipping ${mhId}: origin not found`);
        skippedCount++;
        continue;
      }

      const originBody = originResult.rows[0].body;
      const authorUid = String(
        originBody.authorUserId || originBody.userId || originBody.createdBy || ''
      ).trim();

      if (!authorUid) {
        console.log(`Skipping ${mhId}: origin has no authorUserId`);
        skippedCount++;
        continue;
      }

      // MH 행 업데이트
      await pool.query(`
        UPDATE mobile_jobs_recruit_match
        SET body = jsonb_set(
          body,
          '{matchOriginAuthorUserId}',
          $1::jsonb
        ),
        updated_at = NOW()
        WHERE id = $2
      `, [`"${authorUid}"`, mhId]);

      console.log(`Updated ${mhId}: matchOriginAuthorUserId = ${authorUid}`);
      updatedCount++;
    }

    console.log(`\n=== 복구 완료 ===`);
    console.log(`업데이트된 행: ${updatedCount}`);
    console.log(`건너뛴 행: ${skippedCount}`);

    // 검증
    console.log('\n=== 검증: 여전히 null인 MH 행 ===');
    const stillNull = await pool.query(`
      SELECT COUNT(*) as count
      FROM mobile_jobs_recruit_match
      WHERE body->>'isMatchHistory' = 'true'
        AND (body->>'matchOriginAuthorUserId' IS NULL OR body->>'matchOriginAuthorUserId' = '')
        AND body->>'matchOriginId' IS NOT NULL
        AND body->>'matchOriginId' != ''
    `);

    console.log(`여전히 null인 MH 행: ${stillNull.rows[0].count}`);

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('에러:', err);
  process.exit(1);
});
