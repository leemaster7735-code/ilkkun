/**
 * 맛대맛 팝업 광고 — JPEG 검정 여백 → PNG 알파 (빌드 전 1회 또는 원본 교체 시 재실행).
 * 사용: node scripts/knockout-matdaemat-promo.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'assets', 'matdaemat', 'future-platform-promo.jpg');
const out = path.join(root, 'assets', 'matdaemat', 'future-platform-promo.png');

/** JPEG 압축 아티팩트 포함 — 거의 검정 픽셀만 투명 처리 */
const BLACK_THRESHOLD = 48;

if (!fs.existsSync(src)) {
  console.error('[knockout-matdaemat-promo] missing source:', src);
  process.exit(1);
}

const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

for (let i = 0; i < data.length; i += 4) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  if (r <= BLACK_THRESHOLD && g <= BLACK_THRESHOLD && b <= BLACK_THRESHOLD) {
    data[i + 3] = 0;
  }
}

await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toFile(out);

const stat = fs.statSync(out);
console.log(`[knockout-matdaemat-promo] OK ${info.width}x${info.height} → ${out} (${stat.size} bytes)`);
