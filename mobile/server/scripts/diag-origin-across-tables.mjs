import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

const oid = process.argv[2] || '1782459477179';

async function main() {
  const p = getRemoteConfigPool();
  const tables = [
    ['mobile_jobs_recruit_match', `SELECT id, body->>'status' st, body->>'isDeleted' del, body->>'mhViewerUserId' vuid FROM mobile_jobs_recruit_match WHERE body->>'matchOriginId'=$1`],
    ['mobile_jobs_by_menu', `SELECT id, menu_key, body->>'status' st, body->>'isDeleted' del, body->>'mhViewerUserId' vuid FROM mobile_jobs_by_menu WHERE body->>'matchOriginId'=$1`],
    ['jobs', `SELECT id, body->>'status' st FROM jobs WHERE body->>'matchOriginId'=$1 LIMIT 5`],
  ];
  for (const [name, sql] of tables) {
    const r = await p.query(sql, [oid]);
    console.log(`\n=== ${name} origin=${oid} (${r.rows.length}) ===`);
    for (const row of r.rows) console.log(JSON.stringify(row));
  }
  await p.end();
}
main();
