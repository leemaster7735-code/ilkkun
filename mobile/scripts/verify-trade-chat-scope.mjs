#!/usr/bin/env node
/**
 * 운영 상담(TradeChatView) vs 메뉴별 매칭 1:1 채팅 탭 분리 검증.
 *
 *   node scripts/verify-trade-chat-scope.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const MENU_CHAT_TABS = [
  'components/guin/GuinChatTab.tsx',
  'components/gujik/GujikChatTab.tsx',
  'components/daily/DailyChatTab.tsx',
  'components/alba/AlbaChatTab.tsx',
  'components/mobile/errand/ErrandChatTab.tsx',
  'components/mobile/store/StoreChatTab.tsx',
  'components/mobile/auction/AuctionChatTab.tsx',
];

const FORBIDDEN_IN_MENU_CHAT_TAB = [
  { re: /ensureAdminSupportTradeRoom/, label: 'ensureAdminSupportTradeRoom' },
  { re: /openOperatorConsultChat/, label: 'openOperatorConsultChat' },
  { re: /aggregateMenuTradeChat/, label: 'aggregateMenuTradeChat' },
  { re: /services\/chat\/tradeChatStore/, label: 'services/chat/tradeChatStore' },
];

const TRADE_CHAT_VIEW = 'components/mobile/views/TradeChatView.tsx';
const CHAT_SHELL_API = 'services/menuIsolation/menuTradeChatShellApi.ts';
const DASHBOARD = 'components/mobile/views/MobileDashboard.tsx';
const MENU_TAB_BARS = [
  'components/guin/GuinTabBar.tsx',
  'components/gujik/GujikTabBar.tsx',
  'components/daily/DailyTabBar.tsx',
  'components/alba/AlbaTabBar.tsx',
  'components/mobile/common/menuThreeTabPresets.ts',
];

/** TradeChatView = 운영관리자 1:1 상담(messages_v2) 전용 */
const REQUIRED_IN_TRADE_CHAT = [
  { re: /ensureAdminSupportTradeRoom/, label: 'ensureAdminSupportTradeRoom' },
  { re: /isAdminSupportTradeRoomMeta/, label: 'isAdminSupportTradeRoomMeta' },
  { re: /listAdminSupportTradeRoomsForUser/, label: 'listAdminSupportTradeRoomsForUser' },
  { re: /ensureMessagesV2Room|messagesV2Api/, label: 'messagesV2Api (operator consult)' },
];

/** TradeChatView 에 메뉴 매칭 1:1·전체 거래방 UI/로직 금지 */
const FORBIDDEN_IN_TRADE_CHAT_VIEW = [
  { re: /MatchChatFullscreenShell/, label: 'MatchChatFullscreenShell' },
  { re: /\bensureTradeRoom\b/, label: 'ensureTradeRoom' },
  { re: /\bensureJobMatchTradeRoom\b/, label: 'ensureJobMatchTradeRoom' },
  { re: /\blistTradeRoomsForUser\b/, label: 'listTradeRoomsForUser' },
  { re: /filterMatchOnlyTradeRooms/, label: 'filterMatchOnlyTradeRooms' },
  { re: /\bisJobMatchTradeRoomMeta\b/, label: 'isJobMatchTradeRoomMeta' },
];

const violations = [];

for (const rel of MENU_CHAT_TABS) {
  const fp = path.join(root, rel);
  if (!fs.existsSync(fp)) {
    violations.push(`${rel}: missing menu chat tab file`);
    continue;
  }
  const text = fs.readFileSync(fp, 'utf8');
  for (const { re, label } of FORBIDDEN_IN_MENU_CHAT_TAB) {
    if (re.test(text)) violations.push(`${rel}: forbidden ${label} in menu chat tab`);
  }
}

const tradeFp = path.join(root, TRADE_CHAT_VIEW);
if (!fs.existsSync(tradeFp)) {
  violations.push(`${TRADE_CHAT_VIEW}: missing TradeChatView`);
} else {
  const tradeText = fs.readFileSync(tradeFp, 'utf8');
  for (const { re, label } of REQUIRED_IN_TRADE_CHAT) {
    if (!re.test(tradeText)) {
      violations.push(`${TRADE_CHAT_VIEW}: must import/use ${label} (operator consult scope)`);
    }
  }
  for (const { re, label } of FORBIDDEN_IN_TRADE_CHAT_VIEW) {
    if (re.test(tradeText)) {
      violations.push(`${TRADE_CHAT_VIEW}: forbidden ${label} — menu match chat belongs in *ChatTab`);
    }
  }
}

const dashFp = path.join(root, DASHBOARD);
if (!fs.existsSync(dashFp)) {
  violations.push(`${DASHBOARD}: missing`);
} else {
  const dashText = fs.readFileSync(dashFp, 'utf8');
  if (!/OPERATOR_CHAT_PAGE_TITLE/.test(dashText)) {
    violations.push(`${DASHBOARD}: home menu must use OPERATOR_CHAT_PAGE_TITLE (운영채팅)`);
  }
}

for (const rel of MENU_TAB_BARS) {
  const fp = path.join(root, rel);
  if (!fs.existsSync(fp)) {
    violations.push(`${rel}: missing menu tab bar`);
    continue;
  }
  const text = fs.readFileSync(fp, 'utf8');
  if (!/label:\s*['"]채팅['"]/.test(text)) {
    violations.push(`${rel}: menu page tab label must stay 채팅 (not 운영채팅)`);
  }
  if (/운영채팅/.test(text)) {
    violations.push(`${rel}: must not use 운영채팅 — that label is home operator chat only`);
  }
}

const shellFp = path.join(root, CHAT_SHELL_API);
if (!fs.existsSync(shellFp)) {
  violations.push(`${CHAT_SHELL_API}: missing`);
} else {
  const shellText = fs.readFileSync(shellFp, 'utf8');
  if (!/listAdminSupportFromSharedStore/.test(shellText)) {
    violations.push(
      `${CHAT_SHELL_API}: listAdminSupportTradeRoomsForUser must read shared operator store only`,
    );
  }
  if (/listRegisteredMenuTradeRoomsForUser\(userId,\s*\[\]/.test(shellText)) {
    violations.push(
      `${CHAT_SHELL_API}: operator list must not scan menu match registry`,
    );
  }
  const mix =
    /const menuRooms[\s\S]*includeAdminSupport[\s\S]*listSharedIncludingAdmin/.test(shellText) ||
    /\[\.\.\.menuRooms\][\s\S]*isAdminSupportTradeRoomMeta/.test(shellText);
  if (mix) {
    violations.push(`${CHAT_SHELL_API}: must not mix menu match rooms with operator consult rooms`);
  }
}

if (violations.length) {
  console.error('[verify-trade-chat-scope] FAILED');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}

console.log(
  '[verify-trade-chat-scope] OK — TradeChatView=operator consult only; menu *ChatTab=match 1:1 only',
);
