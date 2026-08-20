import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

async function main() {
  const pool = getRemoteConfigPool();
  const r = await pool.query(`
    SELECT
      id,
      body->>'matchOriginId' AS oid,
      body->>'status' AS st,
      body->>'mhViewerUserId' AS vuid,
      body->>'mhViewerRole' AS vrole,
      body->>'mhViewerScoped' AS scoped,
      body->>'matchOriginAuthorUserId' AS author,
      body->>'matchRequesterUserId' AS req,
      body->>'isDeleted' AS del
    FROM mobile_jobs_recruit_match
    ORDER BY updated_at DESC
  `);
  console.log('=== all rows ===');
  for (const x of r.rows) console.log(JSON.stringify(x));

  const own = await pool.query(
    `SELECT count(*)::int AS c FROM mobile_jobs_recruit_match WHERE id LIKE '%__own'`,
  );
  console.log('\n__own row count:', own.rows[0].c);

  const matching = await pool.query(`
    SELECT count(*)::int AS c FROM mobile_jobs_recruit_match
    WHERE body->>'status' IN ('매칭중', 'matching', '구인매칭중')
  `);
  console.log('active matching count:', matching.rows[0].c);

  await pool.end();
}

main();
