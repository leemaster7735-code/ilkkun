#!/usr/bin/env node
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const paths = [
    join(__dir, '../.env'),
    join(__dir, '../../.env'),
    '/var/www/ilkkun-mobile/.env',
  ];
  for (const p of paths) {
    try {
      const text = readFileSync(p, 'utf8');
      for (const line of text.split('\n')) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
      }
    } catch {
      /* ignore */
    }
  }
}

loadEnv();

const { readJobsListNarrow, isJobsListNarrowReadEnabled } = await import(
  join(__dir, '../lib/readJobsListNarrow.mjs')
);
const { filterJobsListForMenuSegment } = await import(join(__dir, '../lib/fiveMenuApiAliases.mjs'));
const { prepareJobsListForPublicCache } = await import(join(__dir, '../lib/jobsBodyPipeline.mjs'));
const { jobFromPgRow } = await import(join(__dir, '../lib/jobUtils.mjs'));
const { useMobileJobsIsolationStorage } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { getRemoteConfigPool } = await import(join(__dir, '../lib/dbUtils.mjs'));

const pool = getRemoteConfigPool();
console.log('narrowEnabled', isJobsListNarrowReadEnabled());
console.log('pool', !!pool);
console.log('isolation', await useMobileJobsIsolationStorage({ getRemoteConfigPool }));

const narrowDeps = {
  pool,
  jobFromPgRow,
  useIsolation: () => useMobileJobsIsolationStorage({ getRemoteConfigPool }),
  useByMenu: async () => false,
};

async function probe(label, menuKey, wt, segment) {
  const raw = await readJobsListNarrow(narrowDeps, menuKey, wt);
  const filtered = filterJobsListForMenuSegment(raw, segment, () => false);
  const publicRows = prepareJobsListForPublicCache(filtered);
  console.log(`\n=== ${label} ===`);
  console.log('narrow', raw.length, 'segment', filtered.length, 'public', publicRows.length);
  if (publicRows[0]) {
    console.log('sample', {
      id: publicRows[0].id,
      type: publicRows[0].type,
      page: publicRows[0].page,
      name: publicRows[0].name,
    });
  }
}

await probe('gujik', 'search', 'seeker', 'gujik');
await probe('daily', 'daily', '_full', 'daily');
await probe('alba', 'alba', '_full', 'alba');
await probe('guin', 'recruit', 'posting', 'guin');
