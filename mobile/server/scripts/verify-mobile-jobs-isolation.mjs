#!/usr/bin/env node
import 'dotenv/config';
import pg from 'pg';

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function countTable(pool, tableName) {
  const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${tableName}`);
  return Number(rows[0]?.n || 0);
}

async function main() {
  const url = dsn();
  if (!url) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const pairs = [
      ['recruit', 'mobile_jobs_recruit'],
      ['search', 'mobile_jobs_search'],
      ['daily', 'mobile_jobs_daily'],
      ['alba', 'mobile_jobs_alba'],
      ['recruit_match', 'mobile_jobs_recruit_match'],
      ['search_match', 'mobile_jobs_search_match'],
      ['daily_match', 'mobile_jobs_daily_match'],
      ['alba_match', 'mobile_jobs_alba_match'],
      ['errand_match', 'mobile_jobs_errand_match'],
      ['closeout_match', 'mobile_jobs_closeout_match'],
      ['storeTransfer_match', 'mobile_jobs_store_transfer_match'],

      ['match', 'mobile_jobs_match'],
      ['storeTransfer', 'mobile_jobs_store_transfer'],
      ['closeout', 'mobile_jobs_closeout'],

      ['errand', 'mobile_jobs_errand'],
    ];
    let hasMismatch = false;
    for (const [menuKey, tableName] of pairs) {
      const { rows } = await pool.query(
        'SELECT COUNT(*)::int AS n FROM mobile_jobs_by_menu WHERE menu_key = $1',
        [menuKey],
      );
      const legacyCount = Number(rows[0]?.n || 0);
      const isolatedCount = await countTable(pool, tableName);
      const ok = legacyCount === isolatedCount;
      if (!ok) hasMismatch = true;
      console.log(
        JSON.stringify({ menuKey, tableName, legacyCount, isolatedCount, ok }),
      );
    }
    if (hasMismatch) {
      process.exitCode = 2;
      console.error('[verify-mobile-jobs-isolation] mismatch detected');
    } else {
      console.log('[verify-mobile-jobs-isolation] all counts matched');
    }
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
