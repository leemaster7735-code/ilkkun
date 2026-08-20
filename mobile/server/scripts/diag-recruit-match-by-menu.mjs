import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

async function main() {
  const pool = getRemoteConfigPool();
  const r = await pool.query(`
    SELECT id, menu_key,
      body->>'status' AS st,
      body->>'matchOriginId' AS oid,
      body->>'isMatchHistory' AS mh,
      body->>'isDeleted' AS del,
      body->>'mhViewerUserId' AS vuid,
      updated_at
    FROM mobile_jobs_by_menu
    WHERE menu_key IN ('recruit_match', 'match')
      AND coalesce(body->>'isMatchHistory','false') = 'true'
    ORDER BY updated_at DESC
    LIMIT 20
  `);
  console.log('by_menu recruit_match rows:', r.rows.length);
  for (const x of r.rows) console.log(JSON.stringify(x));

  const active = await pool.query(`
    SELECT count(*)::int c FROM mobile_jobs_by_menu
    WHERE menu_key = 'recruit_match'
      AND coalesce(body->>'isMatchHistory','false') = 'true'
      AND coalesce(body->>'isDeleted','false') != 'true'
      AND body->>'status' IN ('매칭중','matching')
  `);
  console.log('active matching in by_menu:', active.rows[0].c);
  await pool.end();
}
main();
