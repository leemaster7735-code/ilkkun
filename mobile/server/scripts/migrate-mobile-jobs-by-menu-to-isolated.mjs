#!/usr/bin/env node
import 'dotenv/config';
import pg from 'pg';

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

const TABLE_BY_MENU_KEY = new Map([
  ['recruit', 'mobile_jobs_recruit'],
  ['search', 'mobile_jobs_search'],
  ['daily', 'mobile_jobs_daily'],
  ['alba', 'mobile_jobs_alba'],
  ['match', 'mobile_jobs_match'],
  ['storeTransfer', 'mobile_jobs_store_transfer'],
  ['closeout', 'mobile_jobs_closeout'],
  ['errand', 'mobile_jobs_errand'],
]);

async function main() {
  const url = dsn();
  if (!url) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const dryRun = String(process.env.DRY_RUN || '1') !== '0';
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const { rows } = await pool.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_by_menu
       ORDER BY updated_at DESC, id DESC`,
    );

    const grouped = new Map();
    for (const key of TABLE_BY_MENU_KEY.keys()) grouped.set(key, []);
    for (const row of rows) {
      const k = String(row.menu_key || '').trim();
      if (!grouped.has(k)) continue;
      grouped.get(k).push(row);
    }

    const summary = [];
    for (const [k, table] of TABLE_BY_MENU_KEY.entries()) {
      summary.push({ menuKey: k, table, count: grouped.get(k).length });
    }
    console.log('[migrate-isolated] summary', JSON.stringify(summary));
    if (dryRun) {
      console.log('[migrate-isolated] DRY_RUN=1 (no writes)');
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const table of TABLE_BY_MENU_KEY.values()) {
        await client.query(`DELETE FROM ${table}`);
      }
      for (const [menuKey, table] of TABLE_BY_MENU_KEY.entries()) {
        const arr = grouped.get(menuKey) || [];
        for (const row of arr) {
          await client.query(
            `INSERT INTO ${table} (id, body, updated_at)
             VALUES ($1, $2::jsonb, $3)`,
            [String(row.id || ''), JSON.stringify(row.body), row.updated_at || new Date()],
          );
        }
      }
      await client.query('COMMIT');
      console.log('[migrate-isolated] completed');
    } catch (e) {
      try {
        await client.query('ROLLBACK');
      } catch {}
      throw e;
    } finally {
      client.release();
    }
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
