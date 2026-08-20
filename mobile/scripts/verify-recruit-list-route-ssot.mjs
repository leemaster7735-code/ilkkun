#!/usr/bin/env node
/**
 * 구인·구직·일당·아르바이트·상품판매·부동산 GET 목록 — 각 메뉴 전용 핸들러 (handlePublicJobsListRoute 금지).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const lib = path.join(__dirname, '../server/lib');

const MENUS = [
  {
    id: 'guin',
    routes: 'routes/guinRoutes.mjs',
    handlerName: 'handleGuinPublicListGet',
    handlerFile: 'guin/handleGuinPublicListGet.mjs',
    dbOps: 'guin/guinDbOps.mjs',
    table: 'mobile_jobs_guin',
    readFn: 'readGuinJobsList',
    otherTables: /mobile_jobs_search|mobile_jobs_gujik|mobile_jobs_daily|mobile_jobs_alba|mobile_jobs_errand/,
  },
  {
    id: 'gujik',
    routes: 'routes/gujikRoutes.mjs',
    handlerName: 'handleGujikPublicListGet',
    handlerFile: 'gujik/handleGujikPublicListGet.mjs',
    dbOps: 'gujik/gujikDbOps.mjs',
    table: 'mobile_jobs_gujik',
    readFn: 'readGujikJobsList',
    otherTables: /mobile_jobs_recruit|mobile_jobs_guin|mobile_jobs_daily|mobile_jobs_alba|mobile_jobs_errand/,
  },
  {
    id: 'daily',
    routes: 'routes/dailyWageRoutes.mjs',
    handlerName: 'handleDailyPublicListGet',
    handlerFile: 'daily/handleDailyPublicListGet.mjs',
    dbOps: 'daily/dailyDbOps.mjs',
    table: 'mobile_jobs_daily',
    readFn: 'readDailyJobsList',
    otherTables: /mobile_jobs_recruit|mobile_jobs_guin|mobile_jobs_search|mobile_jobs_gujik|mobile_jobs_alba|mobile_jobs_errand/,
  },
  {
    id: 'alba',
    routes: 'routes/albaRoutes.mjs',
    handlerName: 'handleAlbaPublicListGet',
    handlerFile: 'alba/handleAlbaPublicListGet.mjs',
    dbOps: 'alba/albaDbOps.mjs',
    table: 'mobile_jobs_alba',
    readFn: 'readAlbaJobsList',
    otherTables: /mobile_jobs_recruit|mobile_jobs_guin|mobile_jobs_search|mobile_jobs_gujik|mobile_jobs_daily|mobile_jobs_errand/,
  },
  {
    id: 'auction',
    routes: 'routes/auctionRoutes.mjs',
    handlerName: 'handleAuctionPublicListGet',
    handlerFile: 'auction/handleAuctionPublicListGet.mjs',
    dbOps: 'auction/auctionDbOps.mjs',
    table: 'mobile_jobs_auction',
    readFn: 'readAuctionJobsList',
    otherTables:
      /mobile_jobs_recruit|mobile_jobs_guin|mobile_jobs_search|mobile_jobs_gujik|mobile_jobs_daily|mobile_jobs_alba|mobile_jobs_errand|mobile_jobs_store_transfer|mobile_jobs_store/,
  },
  {
    id: 'store',
    routes: 'routes/storeTransferRoutes.mjs',
    handlerName: 'handleStorePublicListGet',
    handlerFile: 'store/handleStorePublicListGet.mjs',
    dbOps: 'store/storeDbOps.mjs',
    table: 'mobile_jobs_store',
    readFn: 'readStoreJobsList',
    otherTables:
      /mobile_jobs_recruit|mobile_jobs_guin|mobile_jobs_search|mobile_jobs_gujik|mobile_jobs_daily|mobile_jobs_alba|mobile_jobs_errand|mobile_jobs_closeout|mobile_jobs_auction/,
  },
];

const errors = [];

for (const m of MENUS) {
  const routes = fs.readFileSync(path.join(lib, m.routes), 'utf8');
  if (/handlePublicJobsListRoute/.test(routes)) {
    errors.push(`${m.id}: ${m.routes} must not use handlePublicJobsListRoute`);
  }
  if (/handlePostJobsCreate/.test(routes)) {
    errors.push(`${m.id}: ${m.routes} must not use shared handlePostJobsCreate`);
  }
  if (/deleteJobHandler/.test(routes)) {
    errors.push(`${m.id}: ${m.routes} must not use shared deleteJobHandler`);
  }
  if (!routes.includes(m.handlerName)) {
    errors.push(`${m.id}: ${m.routes} must use ${m.handlerName}`);
  }
  const handlerPath = path.join(lib, m.handlerFile);
  if (!fs.existsSync(handlerPath)) {
    errors.push(`${m.id}: missing ${m.handlerFile}`);
    continue;
  }
  const handler = fs.readFileSync(handlerPath, 'utf8');
  if (/readRecruitMenuLiveListSsot/.test(handler)) {
    errors.push(`${m.id}: handler must not scan 4-menu live SSOT`);
  }
  if (/readJobsFile/.test(handler)) {
    errors.push(`${m.id}: handler must not fall back to readJobsFile`);
  }
  if (!handler.includes(m.readFn)) {
    errors.push(`${m.id}: handler must read via ${m.readFn}`);
  }
  if (m.id === 'auction' && !/handleAuctionMatchListGet/.test(routes)) {
    errors.push(`${m.id}: ${m.routes} must mount handleAuctionMatchListGet`);
  }
  if (m.id === 'store' && !/handleStoreMatchListGet/.test(routes)) {
    errors.push(`${m.id}: ${m.routes} must mount handleStoreMatchListGet`);
  }
  const dbOps = fs.readFileSync(path.join(lib, m.dbOps), 'utf8');
  if (!dbOps.includes(m.table)) {
    errors.push(`${m.id}: dbOps must query ${m.table}`);
  }
  if (m.otherTables.test(dbOps)) {
    errors.push(`${m.id}: dbOps must not query other menu tables`);
  }
}

const MATCH_HTTP = [
  { id: 'guin', http: 'guin/guinMatchHttp.mjs', router: 'guin/guinMatchRouter.mjs' },
  { id: 'gujik', http: 'gujik/gujikMatchHttp.mjs', router: 'gujik/gujikMatchRouter.mjs' },
  { id: 'daily', http: 'daily/dailyMatchHttp.mjs', router: 'daily/dailyMatchRouter.mjs' },
  { id: 'alba', http: 'alba/albaMatchHttp.mjs', router: 'alba/albaMatchRouter.mjs' },
];
for (const m of MATCH_HTTP) {
  const httpPath = path.join(lib, m.http);
  const routerPath = path.join(lib, m.router);
  if (!fs.existsSync(httpPath)) {
    errors.push(`${m.id}: missing ${m.http}`);
  }
  if (!fs.existsSync(routerPath)) {
    errors.push(`${m.id}: missing ${m.router}`);
    continue;
  }
  const routerSrc = fs.readFileSync(routerPath, 'utf8');
  if (/createRecruitMenuMatchRouter/.test(routerSrc)) {
    errors.push(`${m.id}: ${m.router} must not import shared createRecruitMenuMatchRouter`);
  }
}
const sharedMatchHttp = path.join(lib, 'match/createRecruitMenuMatchRouter.mjs');
if (fs.existsSync(sharedMatchHttp)) {
  errors.push('match/createRecruitMenuMatchRouter.mjs must be removed (menu HTTP cores are split)');
}
for (const core of [
  'match/matchConfirmTxCore.mjs',
  'match/matchCancelTxCore.mjs',
  'match/matchFinalizeTxCore.mjs',
  'match/tradeListingMatchCancelTxCore.mjs',
]) {
  if (fs.existsSync(path.join(lib, core))) {
    errors.push(`${core} must be removed (menu match Tx cores are split)`);
  }
}

if (errors.length) {
  console.error('[verify-recruit-list-route-ssot] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log(
  '[verify-recruit-list-route-ssot] OK — guin/gujik/daily/alba/auction/store list handlers isolated',
);
