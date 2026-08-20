/**
 * 계약 TS / Node MJS 안의 `const FOO = [ 'a', ERRAND_CATEGORY_CANONICAL, … ]` 배열을
 * 문자열 키 목록으로 풀기 위한 공용 파서 (검증 스크립트 전용).
 * 소비: `scripts/verify-nvmrc-align.mjs`, `verify-page-notice-contract.mjs`, `verify-listing-category-contract.mjs` — 루트 `npm run verify:contracts` 또는 `verify:all`(전자 선행) 경로.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = path.resolve(__dirname, '..', '..');

export function getMonorepoRoot() {
  return MONOREPO_ROOT;
}

export function extractBracketArraySlice(content, startNeedle) {
  const start = content.indexOf(startNeedle);
  if (start === -1) throw new Error(`표식을 찾지 못함: ${startNeedle}`);
  const bracket = content.indexOf('[', start);
  if (bracket === -1) throw new Error('배열 시작 [ 없음');
  let depth = 0;
  let end = bracket;
  for (let i = bracket; i < content.length; i++) {
    const c = content[i];
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  return content.slice(bracket, end + 1);
}

export function readErrandCategoryCanonicalFromContractPackage() {
  const p = path.join(MONOREPO_ROOT, 'packages', 'ilkkun-api', 'src', 'contract', 'errandCanonical.ts');
  const src = fs.readFileSync(p, 'utf8');
  const m = src.match(/export const ERRAND_CATEGORY_CANONICAL = ['"]([^'"]+)['"]/);
  if (!m) throw new Error('errandCanonical.ts 에서 ERRAND_CATEGORY_CANONICAL 문자열을 찾을 수 없음');
  return m[1];
}

export function readErrandCategoryCanonicalFromMobileRulesMjs() {
  const p = path.join(MONOREPO_ROOT, 'mobile', 'services', 'errand', 'errandMatchHistoryRules.mjs');
  const src = fs.readFileSync(p, 'utf8');
  const m = src.match(/export const ERRAND_CATEGORY_CANONICAL = ['"]([^'"]+)['"]/);
  if (!m) throw new Error('errandMatchHistoryRules.mjs 에서 ERRAND_CATEGORY_CANONICAL 문자열을 찾을 수 없음');
  return m[1];
}

/** `@ilkkun/api` contract 와 모바일 런타임 규칙의 표준 카테고리 문자열이 같아야 함 */
export function assertErrandCanonicalAligned() {
  const fromApi = readErrandCategoryCanonicalFromContractPackage();
  const fromMobile = readErrandCategoryCanonicalFromMobileRulesMjs();
  if (fromApi !== fromMobile) {
    throw new Error(
      `ERRAND_CATEGORY_CANONICAL 불일치: packages/ilkkun-api/errandCanonical.ts=${JSON.stringify(fromApi)} vs mobile/errandMatchHistoryRules.mjs=${JSON.stringify(fromMobile)}`,
    );
  }
  return fromApi;
}

/**
 * 문자열 리터럴 + `ERRAND_CATEGORY_CANONICAL` 식별자만 있는 const 배열 파싱
 * @param {string} content
 * @param {string} startNeedle
 * @param {string} errandResolved
 */
export function extractConstArrayWithErrandToken(content, startNeedle, errandResolved) {
  const slice = extractBracketArraySlice(content, startNeedle);
  const inner = slice.slice(1, -1);
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '[') depth++;
    else if (c === ']') depth--;
    if (c === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.length) parts.push(cur);

  return parts
    .map((raw) => raw.split('//')[0].trim())
    .filter((t) => t.length > 0)
    .map((t) => {
      const sq = t.match(/^'([^']*)'$/);
      if (sq) return sq[1];
      const dq = t.match(/^"([^"]*)"$/);
      if (dq) return dq[1];
      if (t === 'ERRAND_CATEGORY_CANONICAL') return errandResolved;
      throw new Error(`${startNeedle} 배열 알 수 없는 원소: ${t}`);
    });
}
