/**
 * 빌드 후 dist/index.html 존재 확인 — 출력이 비어 있거나 다른 경로에 쓰인 경우 실패 처리.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const indexHtml = path.join(root, 'dist', 'index.html');

if (!fs.existsSync(indexHtml)) {
  console.error('[verify-build] 실패: 다음 파일이 없습니다:', indexHtml);
  console.error('[verify-build] 현재 작업 디렉터리:', process.cwd());
  console.error('[verify-build] `npm run build`는 프로젝트 루트(C:\\ilkkun\\mobile)에서 실행하세요.');
  process.exit(1);
}
const html = fs.readFileSync(indexHtml, 'utf8');
const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
if (/cdn\.tailwindcss\.com/i.test(htmlNoComments)) {
  console.error('[verify-build] 실패: dist/index.html 에 Tailwind CDN script 가 남아 있습니다.');
  process.exit(1);
}

console.log('[verify-build] OK:', indexHtml);

/** Windows에서 실수로 넣은 바로가기(.lnk) — Vite가 만들지 않음; 배포 시 불필요하므로 제거 */
const distDir = path.join(root, 'dist');
try {
  for (const name of fs.readdirSync(distDir)) {
    if (!name.toLowerCase().endsWith('.lnk')) continue;
    const p = path.join(distDir, name);
    const st = fs.statSync(p);
    if (st.isFile()) {
      fs.unlinkSync(p);
      console.log('[verify-build] removed stray .lnk from dist');
    }
  }
} catch {
  /* ignore */
}
