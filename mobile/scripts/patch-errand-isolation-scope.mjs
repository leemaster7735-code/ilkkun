import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function rw(rel, fn) {
  const p = path.join(root, rel);
  fn(p, fs.readFileSync(p, 'utf8'), (s) => fs.writeFileSync(p, s, 'utf8'));
}

const isolationFn = `
/** mobile_jobs_errand 격리 테이블 원글 — category/page 누락·기타여도 목록 노출 (관리자 trustTableScope 와 동일) */
export function isErrandIsolationTableOriginRow(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.isMatchHistory === true) return false;
  if (isErrandCategoryRow(raw)) return true;
  const t = String(raw.type || '').trim().toLowerCase();
  if (t === 'seeker') return false;
  const cat = String(raw.category || '').trim();
  const page = String(raw.page || raw.matchSourcePage || '').trim();
  const emp = String(raw.employmentType || '').trim();
  const recruitLabels = ['구인', '구직', '일당', '아르바이트'];
  if (recruitLabels.includes(cat) || recruitLabels.includes(page) || recruitLabels.includes(emp)) {
    return false;
  }
  if (cat === '부동산' || cat === '매장 양도양수') return false;
  if (cat === '폐업제품' || cat === '상품판매' || cat === '상품경매') return false;
  return true;
}
`;

rw('services/errand/errandMatchHistoryRules.mjs', (_, src, w) => {
  if (src.includes('isErrandIsolationTableOriginRow')) return;
  const anchor = 'export function errandKeywordsInNormalizedCompact(compact) {';
  if (!src.includes(anchor)) throw new Error('anchor missing in mjs');
  src = src.replace(anchor, `${isolationFn.trim()}\n\n${anchor}`);
  w(src);
});

rw('services/errand/errandMatchHistoryRules.ts', (_, src, w) => {
  if (src.includes('isErrandIsolationTableOriginRow')) return;
  src = src.replace(
    '  isErrandCategoryRow,\n',
    '  isErrandCategoryRow,\n  isErrandIsolationTableOriginRow,\n',
  );
  w(src);
});

rw('server/lib/fiveMenuApiAliases.mjs', (_, src, w) => {
  if (!src.includes('isErrandIsolationTableOriginRow')) {
    src = `import { isErrandIsolationTableOriginRow } from '../../services/errand/errandMatchHistoryRules.mjs';\n\n${src}`;
    src = src.replace(
      `    if (menuSegment === 'errand') {
      return isErrandCategoryRow(j);
    }`,
      `    if (menuSegment === 'errand') {
      return isErrandIsolationTableOriginRow(j);
    }`,
    );
  }
  w(src);
});

rw('services/repositories/errandRepo.ts', (_, src, w) => {
  if (src.includes('isErrandIsolationTableOriginRow')) return;
  src = src.replace(
    '  isErrandCategoryRow,\n',
    '  isErrandCategoryRow,\n  isErrandIsolationTableOriginRow,\n',
  );
  src = src.replace(
    '  return isErrandCategoryRow(row);',
    '  return isErrandIsolationTableOriginRow(row as Record<string, unknown>);',
  );
  w(src);
});

rw('server/lib/readJobsListNarrow.mjs', (_, src, w) => {
  if (src.includes("errand: '심부름'")) return;
  src = src.replace(
    "  alba: '아르바이트',\n  recruit_match:",
    "  alba: '아르바이트',\n  errand: '심부름',\n  recruit_match:",
  );
  w(src);
});

rw('server/lib/jobToMenuKey.mjs', (_, src, w) => {
  if (src.includes("c === '심부름'")) return;
  src = src.replace(
    "  if (c === '상점임대' || c === '점포임대' || c === '상가임대') return 'storeTransfer';\n  return '';",
    "  if (c === '상점임대' || c === '점포임대' || c === '상가임대') return 'storeTransfer';\n  if (c === '심부름' || c === '심부룸') return 'errand';\n  return '';",
  );
  w(src);
});

const testPath = path.join(root, 'services/errand/errandMatchHistoryRules.test.mjs');
let testSrc = fs.readFileSync(testPath, 'utf8');
if (!testSrc.includes('isErrandIsolationTableOriginRow')) {
  testSrc = testSrc.replace(
    '  isErrandCategoryRow,\n',
    '  isErrandCategoryRow,\n  isErrandIsolationTableOriginRow,\n',
  );
  testSrc += `
test('isErrandIsolationTableOriginRow: category 기타·page 없어도 errand 테이블 원글', () => {
  assert.equal(isErrandIsolationTableOriginRow({ category: '기타', type: 'posting' }), true);
  assert.equal(isErrandIsolationTableOriginRow({ category: '기타' }), true);
  assert.equal(isErrandIsolationTableOriginRow({ category: '구인' }), false);
  assert.equal(isErrandIsolationTableOriginRow({ isMatchHistory: true, category: '심부름' }), false);
});
`;
  fs.writeFileSync(testPath, testSrc);
}

console.log('patch ok');
