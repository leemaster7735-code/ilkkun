#!/usr/bin/env node
/**
 * 모바일 도메인 데이터 전체 정리 (DB 직접)
 *
 * Usage:
 *   DRY_RUN=1 node server/scripts/purge-mobile-all-data.mjs
 *   DRY_RUN=0 INCLUDE_REGISTRATIONS=1 node server/scripts/purge-mobile-all-data.mjs
 */
import 'dotenv/config';
import pg from 'pg';

const PAGE_KEYS = [
  'recruit',
  'search',
  'daily',
  'alba',
  'match',
  'storeTransfer',
  'closeout',
  'community',
  'chat',
  'errand',
];

async function q(pool, sql, args = []) {
  const { rows } = await pool.query(sql, args);
  return rows;
}

async function getCounts(pool) {
  const [jobs, jobsByMenu, community, communityByCategory, trade, tradeByDomain, top, bottom] = await Promise.all([
    q(pool, 'SELECT COUNT(*)::int AS n FROM jobs'),
    q(pool, 'SELECT COUNT(*)::int AS n FROM mobile_jobs_by_menu').catch(() => [{ n: 0 }]),
    q(pool, 'SELECT COUNT(*)::int AS n FROM community_posts'),
    q(pool, 'SELECT COUNT(*)::int AS n FROM mobile_community_posts_by_category').catch(() => [{ n: 0 }]),
    q(pool, 'SELECT COUNT(*)::int AS n FROM trade_chat_rooms'),
    q(pool, 'SELECT COUNT(*)::int AS n FROM mobile_trade_chat_rooms_by_domain').catch(() => [{ n: 0 }]),
    q(pool, `SELECT COUNT(*)::int AS n FROM mobile_banner_docs WHERE doc_key='top'`),
    q(pool, `SELECT COUNT(*)::int AS n FROM mobile_banner_docs WHERE doc_key='bottom'`),
  ]);
  const page = await q(
    pool,
    `SELECT doc_key, jsonb_array_length(CASE WHEN jsonb_typeof(body)='array' THEN body ELSE '[]'::jsonb END)::int AS n
       FROM mobile_banner_docs
      WHERE doc_key LIKE 'page:%'
      ORDER BY doc_key`,
  );
  const ads = await q(pool, `SELECT COUNT(*)::int AS n FROM mobile_ads`).catch(() => [{ n: 0 }]);
  const reg = await q(
    pool,
    `SELECT doc_key,
            CASE
              WHEN doc_key='pending' THEN jsonb_array_length(CASE WHEN jsonb_typeof(body)='array' THEN body ELSE '[]'::jsonb END)
              WHEN doc_key='accounts' THEN COALESCE(jsonb_object_length(body->'users'),0)
              WHEN doc_key='notifications' THEN COALESCE(jsonb_object_length(body->'byLoginId'),0)
              ELSE 0
            END::int AS n
       FROM registration_docs
      WHERE doc_key IN ('pending','accounts','notifications')
      ORDER BY doc_key`,
  ).catch(() => []);

  return {
    jobs: jobs[0].n,
    jobs_by_menu: jobsByMenu[0]?.n ?? 0,
    community_posts: community[0].n,
    community_posts_by_category: communityByCategory[0]?.n ?? 0,
    trade_chat_rooms: trade[0].n,
    trade_chat_rooms_by_domain: tradeByDomain[0]?.n ?? 0,
    banners: {
      topDocs: top[0].n,
      bottomDocs: bottom[0].n,
      pageSlots: page.length,
      pageBannerTotal: page.reduce((s, r) => s + Number(r.n || 0), 0),
      pageBreakdown: page,
      mobileAdsRows: ads[0]?.n ?? 0,
    },
    registrations: reg,
  };
}

async function purge(pool, includeRegistrations) {
  await pool.query('BEGIN');
  try {
    await pool.query('DELETE FROM jobs');
    await pool.query('DELETE FROM mobile_jobs_by_menu').catch(() => {});
    await pool.query('DELETE FROM community_posts');
    await pool.query('DELETE FROM mobile_community_posts_by_category').catch(() => {});
    await pool.query('DELETE FROM trade_chat_rooms');
    await pool.query('DELETE FROM mobile_trade_chat_rooms_by_domain').catch(() => {});
    await pool.query(`DELETE FROM mobile_banner_docs WHERE doc_key='top' OR doc_key='bottom' OR doc_key='page' OR doc_key LIKE 'page:%'`);
    await pool.query(`DELETE FROM mobile_ads WHERE TRUE`).catch(() => {});
    if (includeRegistrations) {
      await pool.query(`INSERT INTO registration_docs (doc_key, body, updated_at)
                        VALUES ('pending','[]'::jsonb, now())
                        ON CONFLICT (doc_key) DO UPDATE SET body='[]'::jsonb, updated_at=now()`);
      await pool.query(`INSERT INTO registration_docs (doc_key, body, updated_at)
                        VALUES ('accounts','{"users":{}}'::jsonb, now())
                        ON CONFLICT (doc_key) DO UPDATE SET body='{"users":{}}'::jsonb, updated_at=now()`);
      await pool.query(`INSERT INTO registration_docs (doc_key, body, updated_at)
                        VALUES ('notifications','{"version":1,"byLoginId":{}}'::jsonb, now())
                        ON CONFLICT (doc_key) DO UPDATE SET body='{"version":1,"byLoginId":{}}'::jsonb, updated_at=now()`);
    }
    await pool.query('COMMIT');
  } catch (e) {
    await pool.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

async function main() {
  const dsn = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!dsn) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const dryRun = String(process.env.DRY_RUN || '1').trim() !== '0';
  const includeRegistrations = String(process.env.INCLUDE_REGISTRATIONS || '1').trim() !== '0';
  const pool = new pg.Pool({ connectionString: dsn, max: 4 });
  try {
    const before = await getCounts(pool);
    if (!dryRun) await purge(pool, includeRegistrations);
    const after = dryRun ? before : await getCounts(pool);
    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun,
          includeRegistrations,
          before,
          after,
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

