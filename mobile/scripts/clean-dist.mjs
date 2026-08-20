/**
 * 빌드 전 dist 전체 삭제 — 잘못 들어간 .lnk(바로가기) 등으로 dist가 오염된 경우를 막음.
 * 프로젝트 루트 = 이 스크립트의 상위 디렉터리 (npm run build 시 항상 루트에서 실행됨).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'public');

function removeStrayLnk(dir, label) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (!name.toLowerCase().endsWith('.lnk')) continue;
    const p = path.join(dir, name);
    try {
      if (fs.statSync(p).isFile()) {
        fs.unlinkSync(p);
        console.log(`[clean-dist] removed stray .lnk from ${label}:`, name);
      }
    } catch (e) {
      console.warn('[clean-dist]', e?.message || e);
    }
  }
}

try {
  removeStrayLnk(publicDir, 'public');
  fs.rmSync(dist, { recursive: true, force: true });
  console.log('[clean-dist] removed:', dist);
} catch (e) {
  console.warn('[clean-dist]', e?.message || e);
}
