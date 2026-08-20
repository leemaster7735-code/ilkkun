import 'dotenv/config';
import { getRemoteConfigPool } from '../lib/dbUtils.mjs';

async function main() {
  const pool = getRemoteConfigPool();
  if (!pool) {
    console.error('NO_POOL');
    process.exit(1);
  }
  try {
    const tables = await pool.query(`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename LIKE '%recruit%match%'
      ORDER BY tablename
    `);
    console.log('tables:', tables.rows.map((r) => r.tablename).join(', '));

    const total = await pool.query(`SELECT count(*)::int AS c FROM mobile_jobs_recruit_match`);
    console.log('total rows (all):', total.rows[0].c);

    const sample = await pool.query(`
      SELECT id,
        body->>'isMatchHistory' AS is_mh,
        body->>'matchOriginId' AS origin_id,
        body->>'status' AS status,
        updated_at
      FROM mobile_jobs_recruit_match
      ORDER BY updated_at DESC NULLS LAST
      LIMIT 20
    `);
    console.log('\n=== sample rows ===');
    for (const r of sample.rows) {
      console.log(JSON.stringify(r));
    }

    const mhAny = await pool.query(`
      SELECT count(*)::int AS c FROM mobile_jobs_recruit_match
      WHERE body->>'isMatchHistory' = 'true'
    `);
    console.log('\nisMatchHistory=true:', mhAny.rows[0].c);

    const withOrigin = await pool.query(`
      SELECT count(*)::int AS c FROM mobile_jobs_recruit_match
      WHERE coalesce(body->>'matchOriginId','') <> ''
    `);
    console.log('with matchOriginId:', withOrigin.rows[0].c);

    const pairs = await pool.query(`
      SELECT
        body->>'matchOriginId' AS origin_id,
        count(*)::int AS cnt,
        string_agg(id, ', ' ORDER BY id) AS ids
      FROM mobile_jobs_recruit_match
      WHERE coalesce(body->>'matchOriginId','') <> ''
      GROUP BY body->>'matchOriginId'
      ORDER BY max(updated_at) DESC NULLS LAST
      LIMIT 20
    `);
    console.log('\n=== by matchOriginId (any row) ===');
    for (const r of pairs.rows) {
      const ids = String(r.ids || '').split(', ');
      const hasOwn = ids.some((id) => id.endsWith('__own'));
      const hasBase = ids.some((id) => !id.endsWith('__own'));
      console.log(JSON.stringify({ ...r, hasBase, hasOwn, pairOk: hasBase && hasOwn }));
    }
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
