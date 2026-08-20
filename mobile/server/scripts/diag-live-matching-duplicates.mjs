#!/usr/bin/env node
/**
 * 실시간매칭 — 격리 테이블 간 접수번호·id 중복·soft-delete 누락 진단
 */
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  for (const p of [join(__dir, '../.env'), join(__dir, '../../.env'), '/var/www/ilkkun-mobile/.env']) {
    try {
      for (const line of readFileSync(p, 'utf8').split('\n')) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
      }
    } catch {
      /* ignore */
    }
  }
}
loadEnv();

const { getRemoteConfigPool, jobFromPgRow } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { MOBILE_JOBS_ISOLATION_TABLES } = await import(join(__dir, '../lib/jobsDbOps.mjs'));
const { isRecruitAdminLiveMatchingListVisible } = await import(join(__dir, '../lib/recruitUiCanonical.mjs'));
const { readRecruitLiveMatchingOriginsLikeMobile } = await import(
  join(__dir, '../lib/adminLiveMatchingOrigins.mjs'),
);
const { readJobsListNarrow, isJobsListNarrowReadEnabled } = await import(
  join(__dir, '../lib/readJobsListNarrow.mjs'),
);
const { useMobileJobsIsolationStorage } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { readGuinJobsList } = await import(join(__dir, '../lib/guin/guinDbOps.mjs'));

const pool = getRemoteConfigPool();
if (!pool) {
  console.error('No PG pool');
  process.exit(1);
}

const narrowDeps = {
  pool,
  jobFromPgRow,
  useIsolation: () => useMobileJobsIsolationStorage({ getRemoteConfigPool }),
  useByMenu: async () => false,
};

const recruitTables = [
  'mobile_jobs_recruit',
  'mobile_jobs_search',
  'mobile_jobs_daily',
  'mobile_jobs_alba',
];

function normReceipt(raw) {
  return String(raw || '').trim().toUpperCase();
}

function isDeletedBody(body) {
  if (!body || typeof body !== 'object') return false;
  return body.isDeleted === true || String(body.isDeleted || '').toLowerCase() === 'true';
}

/** @type {Map<string, { table: string, id: string, receipt: string, deleted: boolean, name: string }[]>} */
const byReceipt = new Map();
/** @type {Map<string, { table: string, id: string, receipt: string, deleted: boolean, name: string }[]>} */
const byId = new Map();

for (const tn of recruitTables) {
  const { rows } = await pool.query(
    `SELECT id, body FROM ${tn}
     WHERE (body->>'isMatchHistory' IS NULL OR body->>'isMatchHistory' != 'true')
     ORDER BY updated_at DESC LIMIT 400`,
  );
  for (const row of rows) {
    let body = row.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        continue;
      }
    }
    if (!body || typeof body !== 'object') continue;
    const id = String(row.id || body.id || '').trim();
    const receipt = normReceipt(body.listingReceiptNo);
    const name = String(body.name || body.title || '').trim().slice(0, 40);
    const deleted = isDeletedBody(body);
    const entry = { table: tn, id, receipt, deleted, name };
    if (receipt) {
      const list = byReceipt.get(receipt) || [];
      list.push(entry);
      byReceipt.set(receipt, list);
    }
    const idList = byId.get(id) || [];
    idList.push(entry);
    byId.set(id, idList);
  }
}

console.log('=== cross-table duplicate ids (same id in 2+ tables) ===');
let dupIdCount = 0;
for (const [id, list] of byId) {
  const tables = [...new Set(list.map((x) => x.table))];
  if (tables.length < 2) continue;
  dupIdCount += 1;
  const live = list.filter((x) => !x.deleted);
  console.log(
    `id=${id} tables=${tables.join(',')} live=${live.length} deleted=${list.filter((x) => x.deleted).length} name=${list[0]?.name}`,
  );
}
console.log('duplicate id groups:', dupIdCount);

console.log('\n=== cross-table duplicate receipts (different ids) ===');
let dupReceiptMixed = 0;
let dupReceiptDeletedLive = 0;
for (const [receipt, list] of byReceipt) {
  const ids = [...new Set(list.map((x) => x.id))];
  const tables = [...new Set(list.map((x) => x.table))];
  if (ids.length < 2 && tables.length < 2) continue;
  const live = list.filter((x) => !x.deleted);
  const deleted = list.filter((x) => x.deleted);
  if (live.length && deleted.length) {
    dupReceiptDeletedLive += 1;
    console.log(
      `receipt=${receipt} LIVE+DELETED MIX: live=${live.map((x) => `${x.table}/${x.id}`).join(' ')} deleted=${deleted.map((x) => `${x.table}/${x.id}`).join(' ')}`,
    );
  } else if (live.length > 1) {
    dupReceiptMixed += 1;
    console.log(
      `receipt=${receipt} ALL LIVE: ${live.map((x) => `${x.table}/${x.id}`).join(' ')}`,
    );
  }
}
console.log('receipt groups with multiple LIVE copies:', dupReceiptMixed);
console.log('receipt groups with deleted+live mix (delete bug):', dupReceiptDeletedLive);

const origins = await readRecruitLiveMatchingOriginsLikeMobile({ narrowDeps });
const visible = origins.filter((j) => isRecruitAdminLiveMatchingListVisible(j));
console.log('\n=== admin origins read ===');
console.log('raw origins', origins.length, 'visible', visible.length);
console.log('narrow enabled', isJobsListNarrowReadEnabled());

try {
  const gujik = await readJobsListNarrow(narrowDeps, 'search', 'seeker');
  console.log('narrow gujik ok', gujik.length);
} catch (e) {
  console.error('narrow gujik FAIL', e?.message || e);
}

try {
  const guin = await readGuinJobsList();
  console.log('readGuinJobsList ok', guin.length);
} catch (e) {
  console.error('readGuinJobsList FAIL', e?.message || e);
}
