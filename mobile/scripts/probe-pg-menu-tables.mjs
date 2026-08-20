#!/usr/bin/env node
import fs from 'fs';
import pg from 'pg';

const { Pool } = pg;

function loadEnvText() {
  const paths = [
    '/var/www/ilkkun-mobile/.env',
    '/var/www/ilkkun-mobile/server/.env',
    '.env',
  ];
  return paths.map((p) => {
    try {
      return fs.readFileSync(p, 'utf8');
    } catch {
      return '';
    }
  }).join('\n');
}

function envGet(text, key) {
  const m = text.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return m ? m[1].trim().replace(/^"|"$/g, '') : process.env[key];
}

const envText = loadEnvText();
const conn =
  envGet(envText, 'DATABASE_URL') ||
  envGet(envText, 'PG_CONNECTION_STRING') ||
  envGet(envText, 'POSTGRES_URL');

if (!conn) {
  console.log('NO_DATABASE_URL');
  process.exit(1);
}

const pool = new Pool({
  connectionString: conn,
  ssl: conn.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
});

const tables = [
  'mobile_jobs_recruit',
  'mobile_jobs_search',
  'mobile_jobs_daily',
  'mobile_jobs_alba',
  'mobile_jobs_match',
];

const q = await pool.query(`
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_name LIKE 'mobile_jobs_%'
  ORDER BY table_name
`);
console.log('tables:', q.rows.map((r) => r.table_name).join(', '));

for (const t of tables) {
  try {
    const total = await pool.query(`SELECT count(*)::int AS c FROM ${t}`);
    const active = await pool.query(
      `SELECT count(*)::int AS c FROM ${t}
       WHERE coalesce(body->>'isDeleted','false') NOT IN ('true','1')`,
    );
    console.log(`${t}: total=${total.rows[0].c} active=${active.rows[0].c}`);
  } catch (e) {
    console.log(`${t}: ERR ${e.message}`);
  }
}

async function sample(label, sql) {
  try {
    const r = await pool.query(sql);
    console.log(`--- ${label} (${r.rows.length}) ---`);
    console.log(JSON.stringify(r.rows, null, 2));
  } catch (e) {
    console.log(`${label}: ERR ${e.message}`);
  }
}

await sample(
  'recruit recent',
  `SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'name' AS name, updated_at
   FROM mobile_jobs_recruit ORDER BY updated_at DESC LIMIT 5`,
);
await sample(
  'search recent',
  `SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'name' AS name, updated_at
   FROM mobile_jobs_search ORDER BY updated_at DESC LIMIT 5`,
);
await sample(
  'daily recent',
  `SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'employmentType' AS emp, body->>'name' AS name, updated_at
   FROM mobile_jobs_daily ORDER BY updated_at DESC LIMIT 5`,
);
await sample(
  'alba recent',
  `SELECT id, body->>'type' AS type, body->>'page' AS page, body->>'employmentType' AS emp, body->>'name' AS name, updated_at
   FROM mobile_jobs_alba ORDER BY updated_at DESC LIMIT 5`,
);
await sample(
  'match live-channel',
  `SELECT id, body->>'matchSourcePage' AS msp, body->>'employmentType' AS emp,
          body->>'isMatchHistory' AS mh, body->>'status' AS st, body->>'name' AS name, updated_at
   FROM mobile_jobs_match
   WHERE coalesce(body->>'isDeleted','false') NOT IN ('true','1')
   ORDER BY updated_at DESC LIMIT 10`,
);

await pool.end();
