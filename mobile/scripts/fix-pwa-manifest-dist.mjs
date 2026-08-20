/**
 * Vite 가 manifest·아이콘을 assets/ 로 해시하면
 *   /mobile/assets/manifest-*.json + ./favicon.svg → /mobile/assets/favicon.svg (404)
 * dist 루트에 manifest.json 을 두고 index 링크·아이콘 경로를 복구합니다.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const pubManifest = path.join(root, 'public', 'manifest.json');
const indexPath = path.join(dist, 'index.html');

if (!fs.existsSync(dist)) {
  console.warn('[fix-pwa-manifest-dist] skip: no dist/');
  process.exit(0);
}

if (fs.existsSync(pubManifest)) {
  fs.copyFileSync(pubManifest, path.join(dist, 'manifest.json'));
}

if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(/href="\.\/assets\/manifest-[^"]+\.json"/g, 'href="./manifest.json"');
  html = html.replace(
    /(<link rel="icon" type="image\/png"[^>]+href=")\.\/assets\/icon-192-[^"]+(")/g,
    '$1./icons/icon-192.png$2',
  );
  html = html.replace(
    /(<link rel="apple-touch-icon" href=")\.\/assets\/icon-192-[^"]+(")/g,
    '$1./icons/icon-192.png$2',
  );
  fs.writeFileSync(indexPath, html);
}

const assetsDir = path.join(dist, 'assets');
if (fs.existsSync(assetsDir)) {
  for (const name of fs.readdirSync(assetsDir)) {
    if (/^manifest-.*\.json$/i.test(name)) {
      try {
        fs.unlinkSync(path.join(assetsDir, name));
      } catch {
        /* */
      }
    }
  }
}

console.log('[fix-pwa-manifest-dist] OK: dist/manifest.json at root, index links restored');
