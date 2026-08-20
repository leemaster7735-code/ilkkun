#!/usr/bin/env node
/**
 * 로컬 Git hooks 설치 — core.hooksPath=.githooks
 *   npm run install:git-hooks
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hooksDir = path.join(root, '.githooks');
const preCommit = path.join(hooksDir, 'pre-commit');

if (!fs.existsSync(preCommit)) {
  console.error('Missing .githooks/pre-commit');
  process.exit(1);
}

const r = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
  cwd: root,
  stdio: 'inherit',
});

if (r.status !== 0) {
  process.exit(r.status ?? 1);
}

console.log('[install:git-hooks] core.hooksPath=.githooks (pre-commit → verify:menu-isolation)');
