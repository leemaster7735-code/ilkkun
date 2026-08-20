/**
 * 관리자 dist 에도 /icons/icon-192.png 등 제공 — ilkkun.store 루트에 예전 manifest 가 남아 있을 때 404 방지.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const adminRoot = path.resolve(__dirname, '..');
const mobileRoot = path.resolve(adminRoot, '..', 'mobile');
const mobileScript = path.join(mobileRoot, 'scripts', 'sync-pwa-icons.mjs');
const srcDir = path.join(mobileRoot, 'public', 'icons');
const destDir = path.join(adminRoot, 'public', 'icons');

if (fs.existsSync(mobileScript)) {
  spawnSync(process.execPath, [mobileScript], { cwd: mobileRoot, stdio: 'inherit' });
}

if (!fs.existsSync(srcDir)) {
  console.warn('[admin sync-pwa-icons] mobile/public/icons 없음 — mobile prebuild 먼저 실행하세요.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
for (const name of fs.readdirSync(srcDir)) {
  fs.copyFileSync(path.join(srcDir, name), path.join(destDir, name));
}
console.log('[admin sync-pwa-icons] OK:', destDir);
