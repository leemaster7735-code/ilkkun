#!/usr/bin/env node
/**
 * 점포임대(lease) 완전 삭제 + 부동산 → 부동산 일괄 마이그레이션 (소스·계약).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DELETE_PATHS = [
  'mobile/components/mobile/lease',
  'mobile/services/lease',
  'mobile/services/repositories/leaseRepo.ts',
  'mobile/server/lib/routes/leaseRoutes.mjs',
];

const SKIP_DIR = new Set([
  'node_modules',
  '.git',
  'dist',
  'android',
  'ios',
  'build',
  '.gradle',
  'agent-transcripts',
]);

const SKIP_EXT = new Set(['.apk', '.zip', '.tar.gz', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp3', '.ico', '.svg']);

const TEXT_EXT = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.sql', '.md', '.css', '.html', '.conf', '.sh', '.ps1', '.txt', '.yml', '.yaml',
]);

function rmrf(p) {
  const abs = path.join(root, p);
  if (!fs.existsSync(abs)) return;
  fs.rmSync(abs, { recursive: true, force: true });
  console.log('deleted', p);
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const abs = path.join(dir, name);
    const st = fs.statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
  return out;
}

function transformContent(rel, content) {
  let c = content;

  // 부동산 → 부동산 (한글 라벨·category)
  c = c.split('부동산').join('부동산');

  // 점포임대·임대 메뉴 키 제거용 — 계약 배열에서만 (파일별 추가 처리)
  if (rel.endsWith('listingAndMonthlyPass.ts')) {
    c = c.replace(/\n  '점포임대',/g, '');
  }
  if (rel.endsWith('pageNotices.ts') && rel.includes('ilkkun-api')) {
    c = c.replace(/\n  '점포임대',/g, '');
  }

  // lease menuKey lines in arrays (simple patterns)
  c = c.replace(/^\s*\{ id: 'lease',[^\n]*\n/gm, '');
  c = c.replace(/^\s*\{ key: 'lease',[^\n]*\n/gm, '');
  c = c.replace(/^\s*\| 'lease'\n/gm, '');

  // prefetch lease
  c = c.replace(/^\s*prefetchOnce\('lease'[^\n]*\n/gm, '');

  // MobileApp lease import and branch
  c = c.replace(/const LeasePageMain = lazy\(\(\) => import\("\.\/mobile\/lease\/LeasePageMain"\)\);\n/g, '');
  c = c.replace(
    /const isLease = title === '상점임대' \|\| title === '점포임대' \|\| title === '상가임대';\n/g,
    '',
  );
  c = c.replace(/isLease \? \(\s*<LeasePageMain[\s\S]*?\) : null\s*\?\?\s*/g, '');
  c = c.replace(/isLease \?\s*\(\s*<LeasePageMain[\s\S]*?<\/LeasePageMain>\s*\)\s*:\s*/g, '');
  c = c.replace(/:\s*isLease\s*\?\s*\(\s*<LeasePageMain[\s\S]*?<\/LeasePageMain>\s*\)\s*:/g, ':');

  // server index lease router
  c = c.replace(/import \{ createLeaseRouter \} from '\.\/lib\/routes\/leaseRoutes\.mjs';\n/g, '');
  c = c.replace(/app\.use\('\/api\/lease', createLeaseRouter\(crudHandlers\)\);\n/g, '');

  // recruitMenuSpecs LEASE block
  c = c.replace(/\/\*\* @type \{RecruitMenuSpec\} \*\/\nexport const LEASE_MENU_SPEC = \{[\s\S]*?\};\n\n/g, '');
  c = c.replace(/,\n  LEASE_MENU_SPEC/g, '');
  c = c.replace(/\n  \['상점임대', LEASE_MENU_SPEC\],/g, '');
  c = c.replace(/\n  \['상가임대', LEASE_MENU_SPEC\],/g, '');

  // menuRegistry lease entry — multiline object
  c = c.replace(/\n  \{\n    menuKey: 'lease',[\s\S]*?\n  \},/g, '');

  // menuSegmentRepo lease
  c = c.replace(/ \| 'lease'/g, '');
  c = c.replace(/,\s*'lease'/g, '');
  c = c.replace(/fetchMenuSegmentList\('lease'[^\)]*\),?\n/g, '');

  // repositories index lease export
  c = c.replace(/export \* from '\.\/leaseRepo';\n/g, '');

  // menuHomeBadgeBootstrap lease import
  c = c.replace(/import '\.\.\/lease\/leaseHomeBadge';\n/g, '');

  // menuTradeChatBootstrap
  c = c.replace(/import '\.\.\/lease\/leaseChatStore';\n/g, '');

  // loadAllMenuListingsForChat lease
  c = c.replace(/import \{ getLeaseList \} from '\.\.\/lease\/leaseRepoAccess';\n/g, '');
  c = c.replace(/[\s]*getLeaseList\(\)[^\n]*\n/g, (m) => (m.includes('getLeaseList') ? '' : m));

  // resolveMenuChatStoreForPage lease branch
  c = c.replace(
    /\n  if \(\s*t\.includes\('점포임대'\)[\s\S]*?return leaseChat as MenuChatStoreModule;\n/g,
    '',
  );

  // menuDeletedJobsRouter lease
  c = c.replace(/const leaseApi = createMenuDeletedJobs\('lease'\);\n/g, '');
  c = c.replace(/else if \(page\.includes\('임대'\)[^\n]*\n/g, '');
  c = c.replace(/[\s\S]*leaseApi\.[^\n]*\n/g, (line) => (line.includes('leaseApi') ? '' : line));

  // verify-four-recruit-menu-isolation lease menu
  c = c.replace(/\n  \{ id: 'lease', components: \['mobile\/lease'\] \},/g, '');
  c = c.replace(/\n  lease: 'lease',/g, '');

  // mobilePageRegistry
  if (rel.endsWith('mobilePageRegistry.ts')) {
    c = c.replace(/\n  \| 'lease'/g, '');
    c = c.replace(/\n  \{ key: 'lease', title: '점포임대', view: AppView\.MOBILE_JOB_POSTING \},/g, '');
    c = c.replace(
      /\n  '상점임대': 'lease',\n  '상가임대': 'lease',\n  '임대': 'lease',/g,
      "\n  '상점임대': 'storeTransfer',\n  '상가임대': 'storeTransfer',\n  '임대': 'storeTransfer',\n  '점포임대': 'storeTransfer',\n  '부동산': 'storeTransfer',",
    );
    c = c.replace("title: '부동산'", "title: '부동산'");
  }

  // jobToMenuKey remove lease-only returns — keep storeTransfer for 임대 aliases
  if (rel.endsWith('jobToMenuKey.mjs')) {
    c = c.replace(/  'lease',\n/g, '');
    c = c.replace(
      /if \(c === '상점임대' \|\| c === '점포임대' \|\| c === '상가임대'\) return 'lease';/g,
      "if (c === '상점임대' || c === '점포임대' || c === '상가임대') return 'storeTransfer';",
    );
  }

  // useMatchRealtime lease keys
  c = c.replace(/\n  '상점임대': 'lease',\n  '점포임대': 'lease',\n  '상가임대': 'lease',/g, '');

  // jobsCacheCoordinator
  c = c.replace(/\n  점포임대: 'lease',/g, '');
  c = c.replace(/\n  lease: 'lease',/g, '');

  // menuFeeConfig
  if (rel.endsWith('menuFeeConfig.ts')) {
    c = c.replace(/\n  'lease',/g, '');
    c = c.replace(
      /if \(m\.includes\('임대'\)[^\n]*return 'lease';/g,
      "if (m.includes('임대') || m.includes('점포') || m.includes('상가')) return 'storeTransfer';",
    );
  }

  // tradeChatStore MENU_TRADE_CHAT_SCOPES
  c = c.replace(/\n  'lease',/g, '');

  // endpoints LEASE block — remove lease API section
  if (rel.endsWith('endpoints.ts')) {
    c = c.replace(/export const LEASE = \{[\s\S]*?\} as const;\n\n/g, '');
  }

  // admin endpoints LEASE
  if (rel.includes('admin') && rel.endsWith('endpoints.ts')) {
    c = c.replace(/  LEASE: \{[\s\S]*?\},\n/g, '');
  }

  // StoreRegisterModal — remove isLeasePage branching, always store transfer
  if (rel.endsWith('StoreRegisterModal.tsx')) {
    c = c.replace(/const isLeasePage =[\s\S]*?;/g, 'const isLeasePage = false;');
    c = c.replace(/isLeasePage \? '점포임대' : '부동산'/g, "'부동산'");
    c = c.replace(/isLeasePage \? [^:]+ : '부동산'/g, "'부동산'");
    c = c.replace(/storeLikeLabel = \(pageTitle === '부동산'[^)]+\) \? '부동산' : '점포임대'/g, "storeLikeLabel = '부동산'");
  }

  // StorePropertyDetailModal lease detail branches
  if (rel.endsWith('StorePropertyDetailModal.tsx')) {
    c = c.replace(
      /listPageTitle === '상점임대' \|\| listPageTitle === '점포임대' \|\| listPageTitle === '상가임대'\s*\?\s*'점포임대 상세'\s*:\s*'부동산 상세'/g,
      "'부동산 상세'",
    );
    c = c.replace(
      /isStoreTransferDetail \? '부동산 내용' : '점포임대 내용'/g,
      "'부동산 내용'",
    );
  }

  return c;
}

for (const p of DELETE_PATHS) rmrf(p);

const files = walk(root).filter((abs) => {
  const rel = path.relative(root, abs);
  if (rel.startsWith('scripts/migrate-real-estate-unify.mjs')) return false;
  if (rel.includes('ship-latest')) return false;
  const ext = path.extname(abs).toLowerCase();
  if (SKIP_EXT.has(ext)) return false;
  if (!TEXT_EXT.has(ext) && ext !== '') return false;
  return true;
});

let changed = 0;
for (const abs of files) {
  const rel = path.relative(root, abs).replace(/\\/g, '/');
  let raw;
  try {
    raw = fs.readFileSync(abs, 'utf8');
  } catch {
    continue;
  }
  if (!raw.includes('부동산') && !raw.includes('점포임대') && !raw.includes("'lease'") && !raw.includes('lease/') && !raw.includes('LeasePage')) {
    continue;
  }
  const next = transformContent(rel, raw);
  if (next !== raw) {
    fs.writeFileSync(abs, next, 'utf8');
    changed += 1;
  }
}

console.log('files changed:', changed);
