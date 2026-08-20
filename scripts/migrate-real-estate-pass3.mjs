#!/usr/bin/env node
/**
 * 3차: 점포임대 잔여 제거 + 부동산 단일화 (admin·mobile server)
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function write(rel, c) {
  fs.writeFileSync(path.join(root, rel), c, 'utf8');
  console.log('[pass3] updated', rel);
}

function patch(rel, fn) {
  const before = read(rel);
  const after = fn(before);
  if (after !== before) write(rel, after);
}

const files = [
  // admin job counts — drop lease fetch; legacy lease cats → 부동산
  [
    'admin/services/admin/adminJobCounts.ts',
    (c) => {
      c = c.replace(/,\n  fetchLeaseList,/g, ',');
      c = c.replace(
        /import \{ isJeompoLeaseCategory \} from '\.\.\/monitoring\/realtimeMonitoringPayload';\n/,
        '',
      );
      c = c.replace(
        /function isJeompo\(cat: string\): boolean \{\n  return isJeompoLeaseCategory\(cat\);\n\}\n\n/,
        '',
      );
      c = c.replace(
        /  let storeTransferPostings: AnyJob\[\] = \[\];\n  let leasePostings: AnyJob\[\] = \[\];/,
        '  let storeTransferPostings: AnyJob[] = [];',
      );
      c = c.replace(/,\n      fetchLeaseList\(\),/g, '');
      c = c.replace(
        /    \[\n      auctionPostings,\n      errandPostings,\n      dailyPostings,\n      albaPostings,\n      storeTransferPostings,\n      leasePostings,\n    \]/,
        '    [auctionPostings, errandPostings, dailyPostings, albaPostings, storeTransferPostings]',
      );
      c = c.replace(
        /for \(const job of \[\.\.\.storeTransferPostings, \.\.\.leasePostings\]\) \{\n    const cat = normCat\(job\);\n    if \(cat === '부동산' \|\| cat\.includes\('부동산'\)\) \{\n      storeTransfer \+= 1;\n      if \(isJobToday\(job\)\) storeTransferTodayReg \+= 1;\n      if \(isDealClosedToday\(job\)\) storeTransferTodayDeal \+= 1;\n    \} else if \(isJeompo\(cat\)\) \{\n      jeompo \+= 1;\n      if \(isJobToday\(job\)\) jeompoTodayReg \+= 1;\n      if \(isDealClosedToday\(job\)\) jeompoTodayDeal \+= 1;\n    \}\n  \}/,
        `for (const job of storeTransferPostings) {
    storeTransfer += 1;
    if (isJobToday(job)) storeTransferTodayReg += 1;
    if (isDealClosedToday(job)) storeTransferTodayDeal += 1;
  }`,
      );
      c = c.replace(/  let jeompo = 0;\n/, '');
      c = c.replace(/  let jeompoTodayReg = 0;\n/, '');
      c = c.replace(/  let jeompoTodayDeal = 0;\n/, '');
      c = c.replace(/    realEstate: \{ storeTransfer, jeompo \},/g, '    realEstate: { storeTransfer, jeompo: 0 },');
      c = c.replace(/    jeompoTodayReg,\n/, '');
      c = c.replace(/    jeompoTodayDeal,\n/, '');
      return c;
    },
  ],
  [
    'admin/services/config/menuDefaults.ts',
    (c) => {
      c = c.replace(
        /\n  \{\n    id: 'lease_info',[\s\S]*?\n  \},/,
        '',
      );
      c = c.replace(/\n  'lease_info',/g, '');
      c = c.replace(/  상점임대: '점포임대',\n  상가임대: '점포임대',\n/, "  상점임대: '부동산',\n  상가임대: '부동산',\n  점포임대: '부동산',\n  상점승계: '부동산',\n");
      c = c.replace(
        /const GROUPED_OVERVIEW_ITEM_IDS = \['live_matching', 'real_estate_info', 'product_auction', 'lease_info', 'errand_info', 'chat_info'\]/,
        "const GROUPED_OVERVIEW_ITEM_IDS = ['live_matching', 'real_estate_info', 'product_auction', 'errand_info', 'chat_info']",
      );
      c = c.replace(/\n    lease: \{ label: '점포임대' \},/g, '');
      return c;
    },
  ],
  [
    'admin/components/admin/config/adminTabs.ts',
    (c) => c.replace(/\n  'lease_info',\n  'lease_completed',/g, ''),
  ],
  [
    'admin/services/config/configTypes.ts',
    (c) =>
      c
        .replace(/\n  \| 'lease_info'\n  \| 'lease_completed'/g, '')
        .replace(/\n  \| 'lease_completed'/g, '')
        .replace(/\n  \| 'lease_info'/g, ''),
  ],
  [
    'admin/services/pageNotices/pageNoticeStore.ts',
    (c) => {
      c = c.replace(/\n  \| '점포임대'/g, '');
      c = c.replace(/\n  '점포임대',/g, '');
      c = c.replace(/  상가임대: '점포임대',/g, "  상가임대: '부동산',\n  상점임대: '부동산',\n  점포임대: '부동산',\n  상점승계: '부동산',");
      c = c.replace(/\n    점포임대: \[[\s\S]*?\],/g, '');
      c = c.replace(
        /if \(t === '상점임대' \|\| t === '상가임대'\) return '점포임대';/g,
        "if (t === '상점임대' || t === '상가임대' || t === '점포임대' || t === '상점승계') return '부동산';",
      );
      return c;
    },
  ],
  [
    'admin/services/listingDuration/listingDurationStore.ts',
    (c) => {
      c = c.replace(/\n    점포임대: \{ maxDays: 7, feeWon: 0 \},/g, '');
      c = c.replace(
        /if \(t === '상점임대' \|\| t === '상가임대' \|\| t === '점포임대'\) return '점포임대';/g,
        "if (t === '상점임대' || t === '상가임대' || t === '점포임대' || t === '상점승계') return '부동산';",
      );
      return c;
    },
  ],
  [
    'admin/services/api/endpoints.ts',
    (c) => c.replace(/\n  \/\*\* 점포임대 \*\/\n/g, '\n'),
  ],
  [
    'admin/services/pageAds/pageAdConstants.ts',
    (c) => c.replace(/\n  lease: '점포임대',/g, ''),
  ],
  [
    'admin/services/admin/perfMonitor.ts',
    (c) => c.replace(/\n  lease: '점포임대',/g, ''),
  ],
  [
    'admin/services/admin/memberRatingAdminApi.ts',
    (c) => {
      c = c.replace(/\n  '점포임대',/g, '');
      c = c.replace(/\n    lease: '점포임대',/g, '');
      return c;
    },
  ],
  [
    'admin/services/admin/realEstateListingsApi.ts',
    (c) => {
      c = c.replace(
        /function normListingKind\(raw: unknown\): '부동산' \| '점포임대' \{[\s\S]*?\n\}/,
        "function normListingKind(_raw: unknown): '부동산' {\n  return '부동산';\n}",
      );
      c = c.replace(/부동산·점포임대/g, '부동산');
      return c;
    },
  ],
  [
    'admin/components/admin/data/mockRealEstateListings.ts',
    (c) => c.replace(/export type RealEstateListingKind = '부동산' \| '점포임대';/, "export type RealEstateListingKind = '부동산';"),
  ],
  [
    'admin/services/monitoring/realtimeMonitoringPayload.ts',
    (c) => {
      c = c.replace(/export type TradePinKind = '부동산' \| '폐업제품' \| '점포임대';/, "export type TradePinKind = '부동산' | '폐업제품';");
      c = c.replace(
        /export function isJeompoLeaseCategory\(cat: string\): boolean \{[\s\S]*?\n\}/,
        "export function isJeompoLeaseCategory(_cat: string): boolean {\n  return false;\n}",
      );
      c = c.replace(/if \(isJeompoLeaseCategory\(cat\)\) return '점포임대';/g, '');
      c = c.replace(/li\.kind === '점포임대' \? '점포임대' : '부동산'/g, "'부동산'");
      return c;
    },
  ],
  [
    'admin/services/monitoring/liveMatchingForMonitorMap.ts',
    (c) => {
      c = c.replace(
        /function tradeKindFromCat\(cat: string\): '부동산' \| '폐업제품' \| '점포임대' \| null \{[\s\S]*?\n\}/,
        `function tradeKindFromCat(cat: string): '부동산' | '폐업제품' | null {
  if (cat === '부동산' || cat.includes('부동산') || cat.includes('양도') || cat.includes('임대') || cat.includes('점포') || cat.includes('상가')) return '부동산';
  if (cat === '폐업제품' || cat === '상품판매' || cat === '상품경매') return '폐업제품';
  return null;
}`,
      );
      c = c.replace(/trKind === '부동산' \? '부동산' : trKind === '점포임대' \? '점포임대' : '폐업제품'/g, "trKind === '부동산' ? '부동산' : '폐업제품'");
      c = c.replace(/부동산·폐업제품·점포임대/g, '부동산·폐업제품');
      return c;
    },
  ],
  [
    'admin/components/admin/components/openStreetMonitoringMap.ts',
    (c) => {
      c = c.replace(/\n  점포임대: '#ca8a04',/g, '');
      c = c.replace(/else if \(tp\.kind === '점포임대'\) main = '점포임대';/g, '');
      c = c.replace(/부동산·점포임대·상점경매/g, '부동산·상점경매');
      return c;
    },
  ],
  [
    'admin/components/admin/views/ListingDurationSettingsCard.tsx',
    (c) => {
      c = c.replace(/\n  점포임대: '점포임대',/g, '');
      c = c.replace(/·점포임대·/g, '·');
      return c;
    },
  ],
  [
    'mobile/server/lib/adminMonitoring.mjs',
    (c) => {
      c = c.replace(/\n  '점포임대',/g, '');
      c = c.replace(/\n  '점포임대': 'storeTransfer',/g, '');
      c = c.replace(
        /function isStoreLeaseCategory\(cat\) \{[\s\S]*?\n\}/,
        'function isStoreLeaseCategory(cat) {\n  return isStoreTransferCategory(cat) || String(cat || "").includes("임대");\n}',
      );
      c = c.replace(/} else if \(segment === '점포임대'\) \{[\s\S]*?\n    \}/g, '}');
      return c;
    },
  ],
  [
    'mobile/server/lib/routes/jobsRoutes.mjs',
    (c) => {
      c = c.replace(/\n        lease: '점포임대',/g, '');
      c = c.replace(/\n  'store-lease': '점포임대',/g, '');
      c = c.replace(/'부동산', '상품판매', '점포임대',/g, "'부동산', '상품판매',");
      c = c.replace(/부동산·점포임대/g, '부동산');
      c = c.replace(/'mobile_jobs_lease_match',/g, '');
      return c;
    },
  ],
  [
    'mobile/services/payment/menuFeeConfig.ts',
    (c) => {
      c = c.replace(/\n  \| '점포임대'/g, '');
      c = c.replace(/\n  점포임대: \{ registerFee: 0, applyFee: 0 \},/g, '');
      return c;
    },
  ],
  [
    'mobile/services/repositories/jobsRepo.ts',
    (c) => c.replace(/for \(const ctx of \['아르바이트', '부동산', '점포임대'\]/g, "for (const ctx of ['아르바이트', '부동산']"),
  ],
];

for (const [rel, fn] of files) {
  try {
    patch(rel, fn);
  } catch (e) {
    console.error('[pass3] FAIL', rel, e.message);
  }
}

console.log('[pass3] done');
