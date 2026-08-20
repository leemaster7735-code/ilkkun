#!/usr/bin/env node
/**
 * 모바일 4메뉴 GET vs PC 관리자 실시간매칭 원글 집계 건수 비교.
 * 서버(mobile/server) 디렉터리 또는 운영 .env 가 있으면 PG 에서 실행합니다.
 */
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

const { readRecruitLiveMatchingOriginsLikeMobile, filterRecruitLiveMatchingVisibleOrigins } =
  await import(join(__dir, '../lib/adminLiveMatchingOrigins.mjs'));
const { readJobsListNarrow, isJobsListNarrowReadEnabled } = await import(
  join(__dir, '../lib/readJobsListNarrow.mjs'),
);
const { filterJobsListForMenuSegment } = await import(join(__dir, '../lib/fiveMenuApiAliases.mjs'));
const { prepareJobsListForPublicCache } = await import(join(__dir, '../lib/jobsBodyPipeline.mjs'));
const { jobFromPgRow } = await import(join(__dir, '../lib/dbUtils.mjs'));
const { useMobileJobsIsolationStorage, getRemoteConfigPool } = await import(
  join(__dir, '../lib/dbUtils.mjs'),
);
const { readGuinJobsList } = await import(join(__dir, '../lib/guin/guinDbOps.mjs'));
const { isRecruitAdminLiveMatchingListVisible, isRecruitEmployerAuthorListing } = await import(
  join(__dir, '../lib/recruitUiCanonical.mjs'),
);
const { isErrandCategoryRow } = await import(
  join(__dir, '../../services/errand/errandMatchHistoryRules.mjs'),
);

const pool = getRemoteConfigPool();
const narrowDeps = pool
  ? {
      pool,
      jobFromPgRow,
      useIsolation: () => useMobileJobsIsolationStorage({ getRemoteConfigPool }),
      useByMenu: async () => false,
    }
  : null;

async function mobileMenuVisibleCounts(label, menuKey, wantType, segment) {
  if (!narrowDeps && label !== 'guin') return { total: 0, corporate: 0, personal: 0 };
  let raw = [];
  if (label === 'guin') {
    try {
      raw = await readGuinJobsList();
    } catch {
      raw = [];
    }
  } else {
    raw = await readJobsListNarrow(narrowDeps, menuKey, wantType);
  }
  const filtered = filterJobsListForMenuSegment(raw, segment, isErrandCategoryRow);
  const publicRows = prepareJobsListForPublicCache(filtered);
  const visible = publicRows.filter((j) => isRecruitAdminLiveMatchingListVisible(j));
  const corporate = visible.filter((j) => isRecruitEmployerAuthorListing(j)).length;
  return { total: visible.length, corporate, personal: visible.length - corporate };
}

const adminOrigins = await readRecruitLiveMatchingOriginsLikeMobile({ narrowDeps });
const adminVisible = filterRecruitLiveMatchingVisibleOrigins(adminOrigins);
const adminCorporate = adminVisible.filter((j) => isRecruitEmployerAuthorListing(j)).length;
const adminPersonal = adminVisible.length - adminCorporate;

console.log('narrowEnabled', isJobsListNarrowReadEnabled());
console.log('pool', !!pool);
console.log('\n=== mobile menu visible (SSOT) — total / 기업 / 개인 ===');
const guin = await mobileMenuVisibleCounts('guin', 'recruit', 'posting', 'guin');
const gujik = await mobileMenuVisibleCounts('gujik', 'search', 'seeker', 'gujik');
const daily = await mobileMenuVisibleCounts('daily', 'daily', '_full', 'daily');
const alba = await mobileMenuVisibleCounts('alba', 'alba', '_full', 'alba');
const fmt = (c) => `${c.total} (기업 ${c.corporate} / 개인 ${c.personal})`;
console.log('구인   ', fmt(guin));
console.log('구직   ', fmt(gujik));
console.log('일당   ', fmt(daily));
console.log('아르바이트', fmt(alba));
const mobileCorporate = guin.corporate + gujik.corporate + daily.corporate + alba.corporate;
console.log(
  'mobile sum',
  guin.total + gujik.total + daily.total + alba.total,
  '| 기업 합',
  mobileCorporate,
);

console.log('\n=== admin live-matching (mobile-like read) ===');
console.log('origins raw', adminOrigins.length);
console.log('visible total', adminVisible.length);
console.log('corporate tab', adminCorporate);
console.log('personal tab', adminPersonal);
console.log(
  '\n기업 합 일치?',
  mobileCorporate === adminCorporate ? 'OK' : `MISMATCH (mobile ${mobileCorporate} vs admin ${adminCorporate})`,
);
