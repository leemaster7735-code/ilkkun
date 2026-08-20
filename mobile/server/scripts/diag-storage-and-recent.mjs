import 'dotenv/config';
import { getRemoteConfigPool, useMobileJobsIsolationStorage, useMobileJobsByMenuStorage, useLegacyJobsTableStorage } from '../lib/dbUtils.mjs';

async function main() {
  const deps = { getRemoteConfigPool };
  console.log('storage flags:', {
    isolation: await useMobileJobsIsolationStorage(deps),
    byMenu: await useMobileJobsByMenuStorage(deps),
    legacyJobs: await useLegacyJobsTableStorage(deps),
  });

  const p = getRemoteConfigPool();
  const recent = await p.query(`
    SELECT menu_key, id, body->>'matchOriginId' oid, body->>'status' st, updated_at
    FROM mobile_jobs_by_menu
    WHERE coalesce(body->>'isMatchHistory','false')='true'
    ORDER BY updated_at DESC LIMIT 5
  `);
  console.log('\nrecent MH by_menu (any menu_key):');
  for (const r of recent.rows) console.log(JSON.stringify(r));

  const newestOrigin = await p.query(`
    SELECT id, body->>'status' st, updated_at FROM mobile_jobs_recruit
    WHERE coalesce(body->>'isMatchHistory','false')!='true'
    ORDER BY updated_at DESC LIMIT 3
  `);
  console.log('\nnewest guin origins:');
  for (const r of newestOrigin.rows) console.log(JSON.stringify(r));

  await p.end();
}
main();
