#!/usr/bin/env node
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  for (const p of [join(__dir, '../.env'), join(__dir, '../../.env')]) {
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

const { readJobsListNarrow } = await import(join(__dir, '../lib/readJobsListNarrow.mjs'));
const { filterJobsListForMenuSegment } = await import(join(__dir, '../lib/fiveMenuApiAliases.mjs'));
const { prepareJobsListForPublicCache } = await import(join(__dir, '../lib/jobsBodyPipeline.mjs'));
const { jobFromPgRow } = await import(join(__dir, '../lib/jobUtils.mjs'));
const { getRemoteConfigPool, useMobileJobsIsolationStorage } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { isErrandCategoryRow, isErrandIsolationTableOriginRow } = await import(
  join(__dir, '../../services/errand/errandMatchHistoryRules.mjs'),
);

const pool = getRemoteConfigPool();
console.log('pool', !!pool);
console.log('isolation', pool ? await useMobileJobsIsolationStorage({ getRemoteConfigPool }) : false);

if (!pool) {
  console.log('No DB pool — skip live probe');
  process.exit(0);
}

const narrowDeps = {
  pool,
  jobFromPgRow,
  useIsolation: () => useMobileJobsIsolationStorage({ getRemoteConfigPool }),
  useByMenu: async () => false,
};

const raw = await readJobsListNarrow(narrowDeps, 'errand', 'posting');
const oldFilter = filterJobsListForMenuSegment(raw, 'errand', isErrandCategoryRow);
const newFilter = filterJobsListForMenuSegment(raw, 'errand', isErrandCategoryRow);
const publicRows = prepareJobsListForPublicCache(newFilter);

console.log('\n=== errand list probe ===');
console.log('narrow raw', raw.length);
console.log('segment filter (isolation scope)', newFilter.length);
console.log('public cache', publicRows.length);

const sample = raw[0];
if (sample) {
  console.log('sample', {
    id: sample.id,
    category: sample.category,
    page: sample.page,
    type: sample.type,
    name: sample.name,
    status: sample.status,
    isErrandCategoryRow: isErrandCategoryRow(sample),
    isErrandIsolationTableOriginRow: isErrandIsolationTableOriginRow(sample),
  });
}
