/**
 * Play Console developer header PNG (4096x2304)
 * Run: node scripts/export-play-developer-header.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const deployDir = path.join(root, 'deploy');
const svgPath = path.join(deployDir, 'play-developer-header.svg');
const outPath = path.join(deployDir, 'play-developer-header.png');
const logoPath = path.join(deployDir, 'ilkkun-logo-round.png');
const gugiFontPath = path.join(
  root,
  'node_modules',
  '@fontsource',
  'gugi',
  'files',
  'gugi-korean-400-normal.woff2',
);

if (!fs.existsSync(logoPath)) {
  console.error(`Missing logo: ${logoPath}`);
  process.exit(1);
}
if (!fs.existsSync(gugiFontPath)) {
  console.error(`Missing Gugi font. Run: npm install (needs @fontsource/gugi)`);
  process.exit(1);
}

const { Resvg } = await import('@resvg/resvg-js');
const svg = fs.readFileSync(svgPath, 'utf8');
const resvg = new Resvg(svg, {
  fitTo: { mode: 'width', value: 4096 },
  font: {
    loadSystemFonts: true,
    defaultFontFamily: 'Malgun Gothic',
    fontFiles: [gugiFontPath],
    sansSerifFamily: 'Malgun Gothic',
  },
});
const pngData = resvg.render();
fs.writeFileSync(outPath, pngData.asPng());
console.log(`Wrote ${outPath} (${pngData.width}x${pngData.height})`);
