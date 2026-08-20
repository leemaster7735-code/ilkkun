#!/usr/bin/env node
/**
 * 앱 셸 채팅 API — 개별 *ChatStore 직접 import 금지 (레지스트리 패턴).
 *
 *   node scripts/verify-menu-trade-chat-shell.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const SHELL_FILES = [
  path.join(root, 'components', 'MobileApp.tsx'),
  path.join(root, 'services', 'menuIsolation', 'menuTradeChatShellApi.ts'),
  path.join(root, 'services', 'menuIsolation', 'aggregateMenuTradeChat.ts'),
];

const FORBIDDEN = [
  /from\s+['"][^'"]*\/guin\/guinChatStore['"]/,
  /from\s+['"][^'"]*\/gujik\/gujikChatStore['"]/,
  /from\s+['"][^'"]*\/daily\/dailyChatStore['"]/,
  /from\s+['"][^'"]*\/alba\/albaChatStore['"]/,
  /from\s+['"][^'"]*\/errand\/errandChatStore['"]/,
  /from\s+['"][^'"]*\/auction\/auctionChatStore['"]/,
  /from\s+['"][^'"]*\/storeTransfer\/storeTransferChatStore['"]/,
  /from\s+['"][^'"]*\/lease\/leaseChatStore['"]/,
];

const violations = [];
for (const fp of SHELL_FILES) {
  if (!fs.existsSync(fp)) continue;
  const rel = path.relative(root, fp).replace(/\\/g, '/');
  const text = fs.readFileSync(fp, 'utf8');
  for (const re of FORBIDDEN) {
    if (re.test(text)) violations.push(`${rel}: ${String(re)}`);
  }
}

if (violations.length) {
  console.error('[verify-menu-trade-chat-shell] FAILED');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}

console.log('[verify-menu-trade-chat-shell] OK');
