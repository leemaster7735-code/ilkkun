#!/usr/bin/env node
/**
 * 운영 DB 스키마/제약/카운트 실측 리포트
 *
 * Usage:
 *   node server/scripts/inspect-live-db-schema.mjs
 *
 * Env:
 *   ILKKUN_DATABASE_URL or DATABASE_URL
 */
import 'dotenv/config';
import pg from 'pg';

const REQUIRED_TABLES = [
  'jobs',
  'mobile_jobs_by_menu',
  'community_posts',
  'mobile_community_posts_by_category',
  'trade_chat_rooms',
  'mobile_trade_chat_rooms_by_domain',
  'mobile_banner_docs',
  'mobile_ads',
  'registration_docs',
  'admin_config_docs',
  'mobile_config_docs',
  'hourly_concurrent_store',
];

async function querySafe(pool, sql, args = []) {
  try {
    const { rows } = await pool.query(sql, args);
    return { ok: true, rows };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

async function main() {
  const dsn = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!dsn) {
    console.error('[inspect-db] ILKKUN_DATABASE_URL or DATABASE_URL is required.');
    process.exit(2);
  }
  const pool = new pg.Pool({ connectionString: dsn, max: 4 });
  try {
    const tableRows = await querySafe(
      pool,
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema='public'
        ORDER BY table_name`,
    );
    const existing = new Set((tableRows.rows || []).map((r) => String(r.table_name)));
    const missing = REQUIRED_TABLES.filter((t) => !existing.has(t));

    const columnsRows = await querySafe(
      pool,
      `SELECT table_name, column_name, data_type
         FROM information_schema.columns
        WHERE table_schema='public'
          AND table_name = ANY($1::text[])
        ORDER BY table_name, ordinal_position`,
      [REQUIRED_TABLES],
    );

    const constraintsRows = await querySafe(
      pool,
      `SELECT c.conname, t.relname AS table_name, pg_get_constraintdef(c.oid) AS definition
         FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = ANY($1::text[])
        ORDER BY t.relname, c.conname`,
      [REQUIRED_TABLES],
    );

    const counts = {};
    for (const tableName of REQUIRED_TABLES) {
      if (!existing.has(tableName)) {
        counts[tableName] = null;
        continue;
      }
      const c = await querySafe(pool, `SELECT COUNT(*)::bigint AS n FROM ${tableName}`);
      counts[tableName] = c.ok ? Number(c.rows[0]?.n || 0) : `ERROR: ${c.error}`;
    }

    const docKeys = {};
    for (const tableName of ['mobile_banner_docs', 'registration_docs']) {
      if (!existing.has(tableName)) {
        docKeys[tableName] = null;
        continue;
      }
      const rows = await querySafe(
        pool,
        `SELECT doc_key, updated_at
           FROM ${tableName}
          ORDER BY updated_at DESC NULLS LAST, doc_key`,
      );
      docKeys[tableName] = rows.ok
        ? rows.rows.map((r) => ({ doc_key: r.doc_key, updated_at: r.updated_at }))
        : `ERROR: ${rows.error}`;
    }

    const report = {
      generatedAt: new Date().toISOString(),
      requiredTables: REQUIRED_TABLES,
      existingTables: [...existing].sort(),
      missingTables: missing,
      counts,
      columns: columnsRows.ok ? columnsRows.rows : `ERROR: ${columnsRows.error}`,
      constraints: constraintsRows.ok ? constraintsRows.rows : `ERROR: ${constraintsRows.error}`,
      docKeys,
    };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

