#!/usr/bin/env node
/**
 * 관리자 DELETE 후 DB·라이브 목록에 남는지 검증 (운영 진단용)
 * 사용: node server/scripts/diag-admin-delete-persist.mjs <jobId>
 */
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
for (const p of [join(__dir, '../.env'), '/var/www/ilkkun-mobile/.env']) {
  try {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch {}
}

const jobId = String(process.argv[2] || '').trim();
if (!jobId) {
  console.error('Usage: node diag-admin-delete-persist.mjs <jobId>');
  process.exit(1);
}

const { getRemoteConfigPool, jobFromPgRow, useMobileJobsIsolationStorage } = await import(
  join(__dir, '../lib/dbUtils.mjs'),
);
const { softDeleteJobFromPostgres, MOBILE_JOBS_ISOLATION_TABLES } = await import(
  join(__dir, '../lib/jobsDbOps.mjs'),
);
const { readRecruitLiveMatchingOriginsLikeMobile } = await import(
  join(__dir, '../lib/adminLiveMatchingOrigins.mjs'),
);
const { isRecruitAdminLiveMatchingListVisible } = await import(
  join(__dir, '../lib/recruitUiCanonical.mjs'),
);
const { expireStaleLiveMatches } = await import(join(__dir, '../lib/liveMatchCleanup.mjs'));
const { readJobsListNarrow } = await import(join(__dir, '../lib/readJobsListNarrow.mjs'));
const { upsertJobToPostgres, deleteJobFromPostgres, readJobsFromPostgres } = await import(
  join(__dir, '../lib/jobsDbOps.mjs'),
);
const { readGuinJobsList } = await import(join(__dir, '../lib/guin/guinDbOps.mjs'));
const { expireGuinListingLifecycle } = await import(join(__dir, '../lib/jobUtils.mjs'));

const pool = getRemoteConfigPool();
const narrowDeps = {
  pool,
  jobFromPgRow,
  useIsolation: () => useMobileJobsIsolationStorage({ getRemoteConfigPool }),
  useByMenu: async () => false,
};

async function visibleHasId(id) {
  const origins = await readRecruitLiveMatchingOriginsLikeMobile({ narrowDeps });
  return origins.some(
    (j) => String(j.id) === id && isRecruitAdminLiveMatchingListVisible(j),
  );
}

async function dbRowsForId(id) {
  const out = [];
  for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
    const { rows } = await pool.query(`SELECT id, body FROM ${tn} WHERE id = $1`, [id]);
    for (const r of rows) {
      let body = r.body;
      if (typeof body === 'string') body = JSON.parse(body);
      out.push({
        table: tn,
        isDeleted: body?.isDeleted,
        hideFromMatchList: body?.hideFromMatchList,
        receipt: body?.listingReceiptNo,
        name: body?.name,
      });
    }
  }
  return out;
}

console.log('=== BEFORE soft delete ===');
console.log('visible in live-matching?', await visibleHasId(jobId));
console.log('db rows', await dbRowsForId(jobId));

const n = await softDeleteJobFromPostgres(jobId);
console.log('\nsoftDeleteJobFromPostgres touched', n);

console.log('\n=== AFTER soft delete ===');
console.log('visible in live-matching?', await visibleHasId(jobId));
console.log('db rows', await dbRowsForId(jobId));

await expireStaleLiveMatches({
  readNarrowJobsLists: async () => {
    const rows = [];
    rows.push(...(await readGuinJobsList()));
    rows.push(...(await readJobsListNarrow(narrowDeps, 'search', 'seeker')));
    rows.push(...(await readJobsListNarrow(narrowDeps, 'daily', '_full')));
    rows.push(...(await readJobsListNarrow(narrowDeps, 'alba', '_full')));
    return rows;
  },
  readJobsFile: () => readJobsFromPostgres(),
  upsertJobToPostgres,
  deleteJobFromPostgres,
  expireGuinListingLifecycle,
});

console.log('\n=== AFTER expireStaleLiveMatches ===');
console.log('visible in live-matching?', await visibleHasId(jobId));
console.log('db rows', await dbRowsForId(jobId));
