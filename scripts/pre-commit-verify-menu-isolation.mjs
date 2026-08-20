#!/usr/bin/env node
/**
 * Git pre-commit — 메뉴 격리 규칙 위반 차단.
 * 설치: npm run install:git-hooks (루트)
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

console.log('[pre-commit] verify:menu-isolation …');
const r = spawnSync('npm', ['run', 'verify:menu-isolation-extra'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (r.status !== 0) {
  console.error('\n[pre-commit] FAILED — 메뉴 격리 규칙 위반. 커밋이 취소되었습니다.');
  process.exit(r.status ?? 1);
}

console.log('[pre-commit] OK');
