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

const { readGuinJobsList } = await import(join(__dir, '../lib/guin/guinDbOps.mjs'));
const { readRecruitLiveMatchingAllSsot } = await import(join(__dir, '../lib/recruitLiveListSsot.mjs'));
const { softDeleteJobFromPostgres, backfillRecruitIsolationFromLegacyJobs } = await import(
  join(__dir, '../lib/jobsDbOps.mjs'),
);

const rows = await readGuinJobsList();
const id = rows[0]?.id;
if (!id) {
  console.log('no rows to test');
  process.exit(0);
}

const before = (await readRecruitLiveMatchingAllSsot()).length;
const n = await softDeleteJobFromPostgres(id);
const afterSoft = (await readRecruitLiveMatchingAllSsot()).length;
await backfillRecruitIsolationFromLegacyJobs();
const afterBackfill = (await readRecruitLiveMatchingAllSsot()).length;

console.log(
  JSON.stringify({ testId: id, before, softTouched: n, afterSoft, afterBackfill }),
);
