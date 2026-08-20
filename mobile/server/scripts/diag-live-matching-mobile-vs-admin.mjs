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
  } catch {}
}

const { getRemoteConfigPool } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { readRecruitMenuLiveListSsot, readRecruitLiveMatchingAllSsot } = await import(
  join(__dir, '../lib/recruitLiveListSsot.mjs'),
);
const { prepareJobsListForPublicCache } = await import(join(__dir, '../lib/jobsBodyPipeline.mjs'));
const { isRecruitEmployerAuthorListing } = await import(join(__dir, '../lib/recruitUiCanonical.mjs'));

const jobsStorageDeps = { getRemoteConfigPool };

function rowKey(j) {
  const receipt = String(j?.listingReceiptNo || '').trim();
  return receipt ? `r:${receipt}` : `id:${j?.id}`;
}

async function mobileVisible(segment) {
  const ssot = await readRecruitMenuLiveListSsot(segment, jobsStorageDeps);
  return prepareJobsListForPublicCache(ssot);
}

const guin = await mobileVisible('guin');
const gujik = await mobileVisible('gujik');
const daily = await mobileVisible('daily');
const alba = await mobileVisible('alba');

const mobileAll = [...guin, ...gujik, ...daily, ...alba];
const mobileKeys = new Set(mobileAll.map(rowKey));

const adminVisible = await readRecruitLiveMatchingAllSsot(jobsStorageDeps);
const adminKeys = new Set(adminVisible.map(rowKey));

const onlyMobile = [...mobileKeys].filter((k) => !adminKeys.has(k));
const onlyAdmin = [...adminKeys].filter((k) => !mobileKeys.has(k));

console.log('mobile visible total', mobileAll.length, 'corp', mobileAll.filter(isRecruitEmployerAuthorListing).length);
console.log(
  'admin visible total',
  adminVisible.length,
  'corp',
  adminVisible.filter(isRecruitEmployerAuthorListing).length,
);
console.log('only in mobile', onlyMobile.length, onlyMobile.slice(0, 8));
console.log('only in admin', onlyAdmin.length, onlyAdmin.slice(0, 8));
console.log('by menu', {
  guin: guin.length,
  gujik: gujik.length,
  daily: daily.length,
  alba: alba.length,
});

const pool = getRemoteConfigPool();
if (pool) {
  const { rows: softDeleted } = await pool.query(
    `SELECT menu_key, id, body->>'listingReceiptNo' AS receipt, body->>'name' AS name
     FROM mobile_jobs_unified_v
     WHERE body->>'isDeleted' = 'true'
     ORDER BY updated_at DESC LIMIT 15`,
  );
  console.log('\nrecent soft-deleted rows', softDeleted.length);
  for (const r of softDeleted.slice(0, 10)) {
    const key = r.receipt ? `r:${r.receipt}` : `id:${r.id}`;
    const stillVisible = adminKeys.has(key);
    console.log(
      `${stillVisible ? 'STILL_VISIBLE' : 'hidden'} ${r.menu_key}/${r.id} receipt=${r.receipt} name=${r.name}`,
    );
  }
}
