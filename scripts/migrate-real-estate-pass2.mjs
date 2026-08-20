#!/usr/bin/env node
/** 2차: lease 참조 잔여 제거 + 부동산 라우팅 정리 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const edits = [
  ['mobile/services/pageAds/pageAdSlotMap.ts', /return 'lease'/g, "return 'storeTransfer'"],
  ['mobile/services/matchHistory/cancelledRecruitMatchHistory.ts', /return 'lease'/g, "return 'storeTransfer'"],
  ['mobile/server/lib/routes/jobsRoutes.mjs', /mk !== 'storeTransfer' && mk !== 'lease'/g, "mk !== 'storeTransfer'"],
  ['mobile/server/lib/routes/jobsRoutes.mjs', /menuSpec\.id === 'storeTransfer' \|\| menuSpec\.id === 'lease'/g, "menuSpec.id === 'storeTransfer'"],
  ['mobile/server/lib/adminMonitoring.mjs', /'점포임대': 'lease'/g, "'점포임대': 'storeTransfer'"],
  ['mobile/server/lib/adminMonitoring.mjs', /'부동산': 'storeTransfer'/g, "'부동산': 'storeTransfer'"],
  ['mobile/server/lib/bannerDbOps.mjs', /\n  lease: \['lease'\],/g, ''],
  ['mobile/server/lib/jobsCacheInvalidator.mjs', /\n    \{ menuKey: 'lease', wantType: 'posting' \},/g, ''],
  ['mobile/services/jobs/jobsListCacheKeys.mjs', /if \(menuSegment === 'lease'\)[^\n]+\n/g, ''],
  ['mobile/services/repositories/pageBannerRepo.ts', /\n  lease: \['lease'\],/g, ''],
  ['mobile/scripts/verify-api-health.mjs', /, '\/lease'/g, ''],
  ['mobile/scripts/verify-production-integration.mjs', /\n    \['Lease list',[^\n]+\n/g, ''],
  ['mobile/scripts/verify-trade-chat-scope.mjs', /\n  'components\/mobile\/lease\/LeaseChatTab\.tsx',/g, ''],
  ['mobile/server/scripts/verify-mobile-jobs-isolation.mjs', /\n      \['lease_match', 'mobile_jobs_lease_match'\],/g, ''],
  ['mobile/server/scripts/verify-mobile-jobs-isolation.mjs', /\n      \['lease', 'mobile_jobs_lease'\],/g, ''],
  ['mobile/server/scripts/migrate-jobs-to-mobile-jobs-by-menu.mjs', /return 'lease'/g, "return 'storeTransfer'"],
  ['mobile/server/scripts/migrate-mobile-jobs-by-menu-to-isolated.mjs', /\n  \['lease', 'mobile_jobs_lease'\],/g, ''],
  ['mobile/server/lib/fiveMenuApiAliases.mjs', /if \(menuSegment === 'lease'\) \{[\s\S]*?\n    \}\n/g, ''],
  ['mobile/server/lib/commonUtils.mjs', /\n  lease_match: 'lease',/g, ''],
  ['mobile/services/config/menuDefaults.ts', /\n  \{ id: 'lease', label: '점포임대',[^\n]+\n/g, ''],
  ['admin/services/config/menuDefaults.ts', /\n  \{ id: 'lease', label: '점포임대',[^\n]+\n/g, ''],
];

for (const [rel, re, rep] of edits) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) continue;
  let c = fs.readFileSync(abs, 'utf8');
  const next = c.replace(re, rep);
  if (next !== c) {
    fs.writeFileSync(abs, next, 'utf8');
    console.log('fixed', rel);
  }
}

// verify-closeout
const closeout = path.join(root, 'mobile/scripts/verify-closeout-menu-isolation.mjs');
let c = fs.readFileSync(closeout, 'utf8');
c = c.replace(/\n  \{ dir: 'components\/mobile\/lease', service: 'services\/lease' \},/g, '');
c = c.replace(/\n  'services\/lease\/leaseJobsLiveSync.ts',/g, '');
c = c.replace('store/auction/lease isolated', 'store/auction isolated');
fs.writeFileSync(closeout, c, 'utf8');
console.log('fixed verify-closeout');

// adminMenuJobsApi - remove fetchLeaseList function block if present
const adminApi = path.join(root, 'admin/services/repositories/adminMenuJobsApi.ts');
if (fs.existsSync(adminApi)) {
  let a = fs.readFileSync(adminApi, 'utf8');
  a = a.replace(/\/lease[^\n]*\n/g, (line) => (line.includes('`/lease') || line.includes("'/lease") ? '' : line));
  a = a.replace(/export async function fetchLeaseList[\s\S]*?\n\}\n/g, '');
  a = a.replace(/ENDPOINTS\.LEASE[^\n]*\n/g, '');
  fs.writeFileSync(adminApi, a, 'utf8');
  console.log('fixed adminMenuJobsApi');
}

console.log('pass2 done');
