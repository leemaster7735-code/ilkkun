#!/usr/bin/env node
/**
 * 심부름 메뉴 단독 구현 검증 — errand 폴더에서 guin/gujik/recruit/subPage 직접 import 금지.
 *
 *   node scripts/verify-errand-menu-isolation.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const SCAN_DIRS = [
  path.join(root, 'components', 'mobile', 'errand'),
  path.join(root, 'services', 'errand'),
];

const FORBIDDEN = [
  /from\s+['"][^'"]*\/guin\//,
  /from\s+['"][^'"]*\/gujik\//,
  /from\s+['"][^'"]*\/daily\//,
  /from\s+['"][^'"]*\/alba\//,
  /from\s+['"][^'"]*services\/subPage\//,
  /from\s+['"][^'"]*MenuPageChatTab/,
  /from\s+['"][^'"]*MenuPageProgressTab/,
  /from\s+['"][^'"]*SubPageViewListRow/,
  /from\s+['"][^'"]*recruitMatchHelpers/,
  /from\s+['"][^'"]*\/common\/ErrandListingCard/,
  /from\s+['"][^'"]*\/common\/ErrandTileGlyph/,
  /from\s+['"][^'"]*\/modals\/ErrandMatchingModal/,
  /from\s+['"][^'"]*\/modals\/ErrandAiProposalModal/,
  /from\s+['"][^'"]*\/modals\/ErrandCompletedDetailModal/,
  /from\s+['"][^'"]*RecruitMatchHistoryDetailModal/,
  /from\s+['"][^'"]*recruitMatchProgressStatus/,
  /from\s+['"][^'"]*\/recruit\//,
  /from\s+['"][^'"]*\/SubPageView/,
  /from\s+['"][^'"]*services\/menuIsolation\/filterMatchOnlyTradeRooms/,
  /useGlobalJobsLiveSync/,
  /recruitMatchSyncEvents/,
];

const ALLOWED_EXCEPTIONS = new Set([
  // 공통 채팅 UI 셸·지도 등 플랫폼 공용
  path.normalize('components/mobile/errand/ErrandRegisterModal.tsx'),
  path.normalize('components/mobile/errand/ErrandChatWindow.tsx'),
  path.normalize('components/mobile/errand/ErrandChatTab.tsx'),
  path.normalize('components/mobile/errand/ErrandMatchTabDateFilter.tsx'),
  path.normalize('services/errand/errandMatchMhSync.ts'),
  path.normalize('services/errand/errandJobsLiveSync.ts'),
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
for (const dir of SCAN_DIRS) {
  for (const fp of walk(dir)) {
    const rel = path.relative(root, fp).replace(/\\/g, '/');
    const relNorm = path.normalize(rel);
    const text = fs.readFileSync(fp, 'utf8');
    for (const re of FORBIDDEN) {
      if (!re.test(text)) continue;
      if ([...ALLOWED_EXCEPTIONS].some((ex) => relNorm.endsWith(ex))) continue;
      violations.push({ file: rel, pattern: String(re) });
    }
  }
}

if (violations.length) {
  console.error('[verify-errand-isolation] FAILED');
  for (const v of violations) {
    console.error(`  ${v.file}  matches ${v.pattern}`);
  }
  process.exit(1);
}

console.log('[verify-errand-isolation] OK');
