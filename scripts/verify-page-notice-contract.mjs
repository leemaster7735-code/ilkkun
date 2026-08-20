#!/usr/bin/env node
/**
 * Node index.mjs 의 PAGE_NOTICE_PAGE_KEYS 와 @ilkkun/api contract 의 PAGE_NOTICE_SERVER_KEYS 가 동일한지 검사.
 * 사용: 저장소 루트에서 `npm run verify:contracts`·`verify:all`(전자 포함) 또는 `node scripts/verify-page-notice-contract.mjs` — `verify:contracts` 는 선행 `verify:nvmrc` 를 포함합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { assertErrandCanonicalAligned, extractConstArrayWithErrandToken, getMonorepoRoot } from './lib/contractArrayKeys.mjs';

const root = getMonorepoRoot();

try {
  const contractPath = path.join(root, 'packages', 'ilkkun-api', 'src', 'contract', 'pageNotices.ts');
  const serverPath = path.join(root, 'mobile', 'server', 'lib', 'pageNoticeUtils.mjs');

  const contractSrc = fs.readFileSync(contractPath, 'utf8');
  const serverSrc = fs.readFileSync(serverPath, 'utf8');

  const errand = assertErrandCanonicalAligned();
  const contractKeys = extractConstArrayWithErrandToken(contractSrc, 'PAGE_NOTICE_SERVER_KEYS', errand);
  const serverKeys = extractConstArrayWithErrandToken(serverSrc, 'PAGE_NOTICE_PAGE_KEYS', errand);

  const setContract = new Set(contractKeys);
  const setServer = new Set(serverKeys);

  const onlyContract = contractKeys.filter((k) => !setServer.has(k));
  const onlyServer = serverKeys.filter((k) => !setContract.has(k));

  if (contractKeys.length !== serverKeys.length || onlyContract.length || onlyServer.length) {
    console.error('[verify-page-notice-contract] 실패: 키 집합이 다릅니다.');
    if (onlyContract.length) console.error('  contract 에만 있음:', onlyContract.join(', '));
    if (onlyServer.length) console.error('  server 에만 있음:', onlyServer.join(', '));
    process.exit(1);
  }

  console.log(`[verify-page-notice-contract] OK (${contractKeys.length} keys 일치)`);
} catch (e) {
  console.error('[verify-page-notice-contract]', e instanceof Error ? e.message : e);
  process.exit(1);
}
