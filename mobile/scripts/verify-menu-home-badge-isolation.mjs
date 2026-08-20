#!/usr/bin/env node
/**
 * 홈 배지 — 통합 MH peek(매칭내역) 의존 금지, 레지스트리 패턴만 허용.
 *
 *   node scripts/verify-menu-home-badge-isolation.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const SHELL_PATHS = [
  path.join(root, 'services', 'home', 'mobileHomeMenuCounts.ts'),
  path.join(root, 'components', 'MobileApp.tsx'),
];

const FORBIDDEN = [
  /peekJobsListForInstantUI\s*\(\s*['"]매칭내역['"]\s*\)/,
  /compactJobsForMatchHistoryPage/,
  /from\s+['"][^'"]*matchHistory\/compactMatchHistoryItems['"]/,
  /filterGuinMatchTabVisibleRow/,
  /filterGujikMatchTabVisibleRow/,
];

const violations = [];
for (const fp of SHELL_PATHS) {
  if (!fs.existsSync(fp)) continue;
  const rel = path.relative(root, fp).replace(/\\/g, '/');
  const text = fs.readFileSync(fp, 'utf8');
  for (const re of FORBIDDEN) {
    if (re.test(text)) violations.push(`${rel}: ${String(re)}`);
  }
}

const homeCounts = path.join(root, 'services', 'home', 'mobileHomeMenuCounts.ts');
if (fs.existsSync(homeCounts)) {
  const text = fs.readFileSync(homeCounts, 'utf8');
  if (!text.includes('getMobileHomeBadgeCounts')) {
    violations.push('services/home/mobileHomeMenuCounts.ts: missing getMobileHomeBadgeCounts');
  }
  if (!text.includes('menuHomeBadgeBootstrap')) {
    violations.push('services/home/mobileHomeMenuCounts.ts: missing menuHomeBadgeBootstrap import');
  }
}

if (violations.length) {
  console.error('[verify-menu-home-badge-isolation] FAILED');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}

console.log('[verify-menu-home-badge-isolation] OK');
