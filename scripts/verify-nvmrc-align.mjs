#!/usr/bin/env node
/**
 * 모노레포 루트 `.nvmrc` 와 `admin/.nvmrc`(관리자 단독 저장소 CI용) 첫 줄 버전이 같을 것을 검사합니다.
 * `admin/.nvmrc` 가 없으면 스킵합니다. 루트 `npm run verify:nvmrc` 또는 `verify:contracts` / `verify:all` 경로.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getMonorepoRoot } from './lib/contractArrayKeys.mjs';

function firstLineVersion(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const line = raw.trim().split(/\r?\n/)[0]?.trim() ?? '';
  return line;
}

const root = getMonorepoRoot();
const rootNvmrc = path.join(root, '.nvmrc');
const adminNvmrc = path.join(root, 'admin', '.nvmrc');

try {
  if (!fs.existsSync(rootNvmrc)) {
    console.error('[verify-nvmrc-align] 실패: 루트 .nvmrc 가 없습니다.');
    process.exit(1);
  }
  const rootVer = firstLineVersion(rootNvmrc);
  if (!rootVer) {
    console.error('[verify-nvmrc-align] 실패: 루트 .nvmrc 가 비었습니다.');
    process.exit(1);
  }

  if (!fs.existsSync(adminNvmrc)) {
    console.log('[verify-nvmrc-align] OK (admin/.nvmrc 없음 — 스킵)');
    process.exit(0);
  }

  const adminVer = firstLineVersion(adminNvmrc);
  if (rootVer !== adminVer) {
    console.error('[verify-nvmrc-align] 실패: 루트 .nvmrc 와 admin/.nvmrc 첫 줄이 다릅니다.');
    console.error('  루트:', rootVer);
    console.error('  admin:', adminVer);
    process.exit(1);
  }

  console.log(`[verify-nvmrc-align] OK (${rootVer})`);
} catch (e) {
  console.error('[verify-nvmrc-align]', e instanceof Error ? e.message : e);
  process.exit(1);
}
