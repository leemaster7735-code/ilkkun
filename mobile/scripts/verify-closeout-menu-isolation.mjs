#!/usr/bin/env node
/**
 * 부동산·상품경매·점포임대 — MenuPage* / SubPageView / recruitMatch 미사용 검증.
 *
 *   node scripts/verify-closeout-menu-isolation.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const MENUS = [
  { dir: 'components/mobile/store', service: 'services/storeTransfer' },
  { dir: 'components/mobile/auction', service: 'services/auction' },
];

const FORBIDDEN = [
  /from\s+['"][^'"]*MenuPageChatTab/,
  /from\s+['"][^'"]*MenuPageProgressTab/,
  /from\s+['"][^'"]*SubPageViewListRow/,
  /from\s+['"][^'"]*SubPageView/,
  /from\s+['"][^'"]*recruitMatchHelpers/,
  /from\s+['"][^'"]*RecruitMatchHistoryDetailModal/,
  /from\s+['"][^'"]*services\/subPage\//,
  /from\s+['"][^'"]*services\/menuIsolation\/filterMatchOnlyTradeRooms/,
  /from\s+['"][^'"]*MatchChatFullscreenShell/,
  /from\s+['"][^'"]*\/common\/chat\/ChatWindow/,
  /GuinStyle(?:Single|Detail)TitleBar/,
  /useGlobalJobsLiveSync/,
];

const ALLOWED = new Set([
  'services/storeTransfer/storeTransferJobsLiveSync.ts',
  'services/auction/auctionJobsLiveSync.ts',
]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) walk(fp, out);
    else if (/\.(tsx?|mjs)$/.test(name)) out.push(fp);
  }
  return out;
}

const violations = [];
for (const { dir, service } of MENUS) {
  for (const base of [path.join(root, dir), path.join(root, service)]) {
    for (const fp of walk(base)) {
      const rel = path.relative(root, fp).replace(/\\/g, '/');
      const text = fs.readFileSync(fp, 'utf8');
      for (const re of FORBIDDEN) {
        if (ALLOWED.has(rel) && /useGlobalJobsLiveSync/.test(String(re))) continue;
        if (re.test(text)) violations.push({ file: rel, pattern: String(re) });
      }
    }
  }
}

if (violations.length) {
  console.error('[verify-closeout-menu-isolation] FAILED');
  for (const v of violations) console.error(`  ${v.file}  matches ${v.pattern}`);
  process.exit(1);
}

const legacyAuctionCard = path.join(root, 'components', 'mobile', 'common', 'ProductAuctionCard.tsx');
if (fs.existsSync(legacyAuctionCard)) {
  console.error('[verify-closeout-menu-isolation] FAILED');
  console.error('  components/mobile/common/ProductAuctionCard.tsx must live under auction/ui/');
  process.exit(1);
}

console.log('[verify-closeout-menu-isolation] OK — store/auction isolated from MenuPage* legacy');
