#!/usr/bin/env node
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
  } catch {
    /* ignore */
  }
}

const { readRecruitLiveMatchingAllSsot } = await import(join(__dir, '../lib/recruitLiveListSsot.mjs'));
const { softDeleteJobFromPostgres, deleteJobFromPostgres, backfillRecruitIsolationFromLegacyJobs } =
  await import(join(__dir, '../lib/jobsDbOps.mjs'));
const { getRemoteConfigPool } = await import(join(__dir, '../lib/dbUtils.mjs'));

const visible = await readRecruitLiveMatchingAllSsot();
const id = visible[0]?.id;
if (!id) {
  console.log('no visible rows');
  process.exit(0);
}

const before = visible.length;
const n = await softDeleteJobFromPostgres(id);
const afterSoft = (await readRecruitLiveMatchingAllSsot()).length;

const pool = getRemoteConfigPool();
const { rows: recruitRow } = await pool.query(
  `SELECT body->>'isDeleted' AS d FROM mobile_jobs_recruit WHERE id = $1`,
  [id],
);
const { rows: legacyRow } = await pool.query(
  `SELECT body->>'isDeleted' AS d FROM jobs WHERE id = $1`,
  [id],
);

await deleteJobFromPostgres(id, { menuKey: 'recruit' });
const afterHard = (await readRecruitLiveMatchingAllSsot()).length;
const back = await backfillRecruitIsolationFromLegacyJobs();
const afterBackfill = (await readRecruitLiveMatchingAllSsot()).length;

console.log(
  JSON.stringify({
    testId: id,
    before,
    softTouched: n,
    afterSoft,
    recruitIsDeleted: recruitRow[0]?.d,
    legacyIsDeleted: legacyRow[0]?.d,
    afterHard,
    backfillSynced: back.synced,
    afterBackfill,
  }),
);

await pool.end();
