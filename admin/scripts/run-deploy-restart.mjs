#!/usr/bin/env node
/**
 * 배포 재시작: OS에 맞게 실행
 * - Windows → scripts/build-deploy-restart.ps1
 * - 그 외 → bash scripts/build-deploy-restart.sh
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

if (process.platform === 'win32') {
  // eslint-disable-next-line no-console
  console.log('[deploy] Windows: running PowerShell build-deploy-restart.ps1 (no WSL required).\n');
  const ps1 = path.join(root, 'scripts', 'build-deploy-restart.ps1');
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1],
    { stdio: 'inherit', env: process.env },
  );
  process.exit(r.status ?? (r.error ? 1 : 0));
}

const sh = path.join(root, 'scripts', 'build-deploy-restart.sh');
const r = spawnSync('bash', [sh], { stdio: 'inherit', env: process.env });
if (r.error?.code === 'ENOENT') {
  // eslint-disable-next-line no-console
  console.error('[deploy] bash 가 없습니다. Git Bash 설치 또는 WSL 사용 후 다시 시도하세요.');
  // eslint-disable-next-line no-console
  console.error('        Windows만 쓰는 경우: npm run deploy:restart');
  process.exit(1);
}
process.exit(r.status ?? 1);
