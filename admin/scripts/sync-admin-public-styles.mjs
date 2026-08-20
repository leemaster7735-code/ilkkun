/**
 * 레거시·직접 링크용: styles/ → public/styles/ 복사.
 * (기본 로드는 index.css @import — index.html 에서 /styles/*.css 를 따로 link 하지 않음)
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pairs = [
  ['styles/admin.theme.css', 'public/styles/admin.theme.css'],
  ['styles/admin.base.css', 'public/styles/admin.base.css'],
];

for (const [relFrom, relTo] of pairs) {
  const from = resolve(root, relFrom);
  const to = resolve(root, relTo);
  if (!existsSync(from)) {
    console.error('[sync-admin-public-styles] missing:', from);
    process.exit(1);
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log('[sync-admin-public-styles]', relFrom, '→', relTo);
}
