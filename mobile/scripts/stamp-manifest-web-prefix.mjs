/**
 * dist/manifest.json — ilkkun.store/mobile/ 배포용 절대 경로 아이콘 추가.
 * manifest 는 dist 루트에 있어야 ./icons → /mobile/icons (assets/ 아님).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'dist', 'manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.warn('[stamp-manifest-web-prefix] skip: no dist/manifest.json');
  process.exit(0);
}

const prefix = String(process.env.ILKKUN_WEB_PUBLIC_PREFIX || '/mobile').replace(/\/$/, '');
const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const icons = Array.isArray(raw.icons) ? [...raw.icons] : [];

const extra = [
  { src: `${prefix}/favicon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
  { src: `${prefix}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
  { src: `${prefix}/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
];

const seen = new Set(icons.map((i) => String(i.src || '')));
for (const row of extra) {
  if (!seen.has(row.src)) {
    icons.push(row);
    seen.add(row.src);
  }
}

raw.icons = icons;
if (!raw.start_url || raw.start_url === './') raw.start_url = `${prefix}/`;
if (!raw.scope || raw.scope === './') raw.scope = `${prefix}/`;

fs.writeFileSync(manifestPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
console.log('[stamp-manifest-web-prefix] OK:', manifestPath, 'prefix=', prefix);
