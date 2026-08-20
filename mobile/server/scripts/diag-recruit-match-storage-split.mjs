import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

async function main() {
  const p = getRemoteConfigPool();

  const legacy = await p.query(`
    SELECT count(*)::int c FROM mobile_jobs_by_menu
    WHERE menu_key = 'match'
      AND coalesce(body->>'isMatchHistory','false') = 'true'
      AND coalesce(body->>'isDeleted','false') != 'true'
  `);
  const modern = await p.query(`
    SELECT count(*)::int c FROM mobile_jobs_recruit_match
    WHERE coalesce(body->>'isMatchHistory','false') = 'true'
      AND coalesce(body->>'isDeleted','false') != 'true'
  `);
  const modernByMenu = await p.query(`
    SELECT count(*)::int c FROM mobile_jobs_by_menu
    WHERE menu_key = 'recruit_match'
      AND coalesce(body->>'isMatchHistory','false') = 'true'
      AND coalesce(body->>'isDeleted','false') != 'true'
  `);

  console.log('활성 MH — legacy by_menu(match):', legacy.rows[0].c);
  console.log('활성 MH — recruit_match 테이블:', modern.rows[0].c);
  console.log('활성 MH — by_menu(recruit_match):', modernByMenu.rows[0].c);

  const sample = await p.query(`
    SELECT 'legacy' AS src, id, body->>'matchOriginId' oid, body->>'status' st
    FROM mobile_jobs_by_menu
    WHERE menu_key='match' AND coalesce(body->>'isMatchHistory','false')='true'
      AND coalesce(body->>'isDeleted','false')!='true'
    ORDER BY updated_at DESC LIMIT 5
  `);
  console.log('\nlegacy active sample:');
  for (const r of sample.rows) console.log(JSON.stringify(r));

  await p.end();
}
main();
