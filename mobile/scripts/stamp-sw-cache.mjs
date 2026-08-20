/**
 * dist/sw.js 의 CACHE_VERSION 을 빌드 시각과 맞춰 매 빌드마다 바꿉니다.
 * — 예전 SW 가 오래된 정적 파일을 붙잡는 문제 완화(모바일 브라우저 캐시).
 * dist/index.html 의 window.__ILKKUN_BUILD__ 와 동일 스탬프를 쓰면 배포 확인에 유리합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const indexPath = path.join(root, 'dist', 'index.html');
const swPath = path.join(root, 'dist', 'sw.js');

if (!fs.existsSync(swPath)) {
  console.warn('[stamp-sw-cache] skip: dist/sw.js missing');
  process.exit(0);
}

let stamp = new Date().toISOString();
try {
  if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, 'utf8');
    const m = html.match(/window\.__ILKKUN_BUILD__\s*=\s*([^;<]+)/);
    if (m) {
      const raw = m[1].trim();
      try {
        stamp = JSON.parse(raw);
      } catch {
        stamp = raw.replace(/^["']|["']$/g, '');
      }
    }
  }
} catch {
  /* keep ISO */
}

const safe = String(stamp).replace(/[^\w.+-]/g, '_').slice(0, 80);
const version = `b_${safe}`;

let sw = fs.readFileSync(swPath, 'utf8');
const next = sw.replace(
  /const CACHE_VERSION\s*=\s*("[^"]*"|'[^']*')/,
  `const CACHE_VERSION = ${JSON.stringify(version)}`,
);
if (next === sw) {
  console.warn('[stamp-sw-cache] pattern not found in sw.js; append footer comment');
  fs.appendFileSync(swPath, `\n/* stamped ${version} */\n`);
} else {
  fs.writeFileSync(swPath, next, 'utf8');
}
console.log('[stamp-sw-cache] OK CACHE_VERSION=', version);
