#!/usr/bin/env node
/**
 * `LISTING_CATEGORY_KEYS` 가 의도한 순서·멤버를 유지하는지 검사 (API·localStorage 스키마 안정).
 * `ERRAND_CATEGORY_CANONICAL` 토큰은 `errandCanonical.ts`·`errandMatchHistoryRules.mjs` 정렬 후 해석.
 * 사용: 저장소 루트에서 `npm run verify:contracts`·`verify:all`(전자 포함) 또는 `node scripts/verify-listing-category-contract.mjs` — `verify:contracts` 는 선행 `verify:nvmrc` 를 포함합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { assertErrandCanonicalAligned, extractConstArrayWithErrandToken, getMonorepoRoot } from './lib/contractArrayKeys.mjs';

const root = getMonorepoRoot();

try {
  const listingPath = path.join(root, 'packages', 'ilkkun-api', 'src', 'contract', 'listingAndMonthlyPass.ts');
  const listingSrc = fs.readFileSync(listingPath, 'utf8');
  const errand = assertErrandCanonicalAligned();
  const keys = extractConstArrayWithErrandToken(listingSrc, 'LISTING_CATEGORY_KEYS', errand);

  const expected = ['구인', '구직', '일당', '아르바이트', '부동산', '상품판매', errand];

  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) {
    console.error('[verify-listing-category-contract] 실패: LISTING_CATEGORY_KEYS 가 기대와 다릅니다.');
    console.error('  실제:', keys.join(', '));
    console.error('  기대:', expected.join(', '));
    process.exit(1);
  }

  console.log(`[verify-listing-category-contract] OK (${keys.length} keys)`);
} catch (e) {
  console.error('[verify-listing-category-contract]', e instanceof Error ? e.message : e);
  process.exit(1);
}
