#!/usr/bin/env node
/**
 * 메뉴 매칭 매퍼·가시성 — 공용 필드 라우터 / recruitMatchHistoryVisibility 금지.
 * 채팅 글 조회는 roomKey 메뉴 테이블만.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const services = path.join(root, 'services');
const MENUS = ['guin', 'gujik', 'daily', 'alba', 'errand', 'auction', 'storeTransfer'];

const FORBIDDEN = [
  { re: /mhMenuListingAddress/, label: 'mhMenuListingAddress' },
  { re: /mhMenuRegistrantListingImage/, label: 'mhMenuRegistrantListingImage' },
  { re: /recruitMatchHistoryVisibility/, label: 'recruitMatchHistoryVisibility' },
  { re: /cancelledRecruitMatchHistory/, label: 'cancelledRecruitMatchHistory' },
  { re: /listingApplyState/, label: 'listingApplyState' },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) walk(fp, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(fp);
  }
  return out;
}

const errors = [];
for (const menu of MENUS) {
  for (const fp of walk(path.join(services, menu))) {
    const rel = path.relative(root, fp).replace(/\\/g, '/');
    const text = fs.readFileSync(fp, 'utf8');
    for (const { re, label } of FORBIDDEN) {
      if (re.test(text)) errors.push(`${rel}: forbidden ${label}`);
    }
  }
}

const sharedAddress = path.join(services, 'matchHistory/mhMenuListingAddress.ts');
const sharedImage = path.join(services, 'matchHistory/mhMenuRegistrantListingImage.ts');
if (fs.existsSync(sharedAddress)) {
  errors.push('matchHistory/mhMenuListingAddress.ts must be removed (menu job mappers are split)');
}
if (fs.existsSync(sharedImage)) {
  errors.push('matchHistory/mhMenuRegistrantListingImage.ts must be removed (menu job mappers are split)');
}

const tradeChat = fs.readFileSync(
  path.join(root, 'server/lib/routes/tradeChatRoutes.mjs'),
  'utf8',
);
if (!/readTradeChatListingById/.test(tradeChat)) {
  errors.push('tradeChatRoutes.mjs must use readTradeChatListingById');
}
if (/readJobByIdFromPostgres\(\s*lid\s*\)/.test(tradeChat)) {
  errors.push('tradeChatRoutes.mjs must not scan all tables via readJobByIdFromPostgres(lid)');
}

const requiredMappers = [
  'guin/guinJobMapper.ts',
  'gujik/gujikJobMapper.ts',
  'daily/dailyJobMapper.ts',
  'alba/albaJobMapper.ts',
  'errand/errandJobMapper.ts',
  'auction/auctionJobMapper.ts',
  'storeTransfer/storeTransferJobMapper.ts',
];
const requiredApply = [
  'guin/guinApplyState.ts',
  'gujik/gujikApplyState.ts',
  'daily/dailyApplyState.ts',
  'alba/albaApplyState.ts',
  'errand/errandApplyState.ts',
];
for (const rel of requiredMappers) {
  if (!fs.existsSync(path.join(services, rel))) {
    errors.push(`missing services/${rel}`);
  }
}
for (const rel of requiredApply) {
  if (!fs.existsSync(path.join(services, rel))) {
    errors.push(`missing services/${rel}`);
  }
}
if (fs.existsSync(path.join(services, 'listing/listingApplyState.ts'))) {
  errors.push('listing/listingApplyState.ts must be removed (menu apply states are split)');
}
if (fs.existsSync(path.join(services, 'matchHistory/cancelledRecruitMatchHistory.ts'))) {
  errors.push('matchHistory/cancelledRecruitMatchHistory.ts must be removed (menu cancelled lists are split)');
}
if (fs.existsSync(path.join(services, 'matchHistory/recruitMatchHistoryVisibility.ts'))) {
  errors.push('matchHistory/recruitMatchHistoryVisibility.ts must be removed');
}
const requiredWrite = [
  'guin/guinWriteMapper.ts',
  'gujik/gujikWriteMapper.ts',
  'daily/dailyWriteMapper.ts',
  'alba/albaWriteMapper.ts',
  'errand/errandWriteMapper.ts',
  'auction/auctionWriteMapper.ts',
  'storeTransfer/storeTransferWriteMapper.ts',
];
for (const rel of requiredWrite) {
  if (!fs.existsSync(path.join(services, rel))) {
    errors.push(`missing services/${rel}`);
  }
}

const commonUtils = fs.readFileSync(
  path.join(services, 'repositories/commonJobUtils.ts'),
  'utf8',
);
if (/export function mapFrontendToBackend/.test(commonUtils)) {
  errors.push('commonJobUtils.ts must not export mapFrontendToBackend (menu write mappers are split)');
}

const repoDir = path.join(services, 'repositories');
for (const name of fs.readdirSync(repoDir)) {
  if (!/\.(ts|mjs)$/.test(name)) continue;
  const text = fs.readFileSync(path.join(repoDir, name), 'utf8');
  if (
    /import\s*\{[^}]*mapFrontendToBackend[^}]*\}\s*from\s*['"]\.\/commonJobUtils['"]/.test(text)
  ) {
    errors.push(`repositories/${name}: must not import mapFrontendToBackend from commonJobUtils`);
  }
}

const auctionRepo = fs.readFileSync(path.join(services, 'repositories/auctionRepo.ts'), 'utf8');
if (/errandMatchHistoryStatusForBackendWrite/.test(auctionRepo)) {
  errors.push('auctionRepo.ts must not use errandMatchHistoryStatusForBackendWrite');
}

if (errors.length) {
  console.error('[verify-menu-mh-mapper-isolation] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('[verify-menu-mh-mapper-isolation] OK — menu job/write mappers + apply state + trade-chat listing lookup');
