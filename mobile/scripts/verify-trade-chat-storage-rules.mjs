#!/usr/bin/env node
/**
 * trade-chat 저장소 — 회원 1:1(t2_*) 만 허용, 운영자 상담은 messages_v2 전용.
 *
 *   node scripts/verify-trade-chat-storage-rules.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isMemberTradeChatRoomKey,
  isLegacyConsultTradeRoomKey,
  rejectLegacyConsultTradeRoomKey,
} from '../server/lib/tradeChatRoomKeyRules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const memberKeys = [
  'guin_t2_abc123_b_user1',
  'gujik_t2_job99_b_buyer',
  'daily_t2_d1_b_u2',
  't2_legacy_b_user',
];
const consultKeys = [
  'pc-admin-member__leemaster7735',
  'pc-admin-member-adinq__user1',
  'mobile-site-inbox__guest-1',
  't2_admin-support_b_user1',
];

for (const k of memberKeys) {
  if (!isMemberTradeChatRoomKey(k)) {
    console.error('[verify-trade-chat-storage-rules] expected member key:', k);
    process.exit(1);
  }
  if (isLegacyConsultTradeRoomKey(k)) {
    console.error('[verify-trade-chat-storage-rules] member key misclassified as consult:', k);
    process.exit(1);
  }
}

for (const k of consultKeys) {
  if (isMemberTradeChatRoomKey(k)) {
    console.error('[verify-trade-chat-storage-rules] consult key accepted as member:', k);
    process.exit(1);
  }
  if (!isLegacyConsultTradeRoomKey(k)) {
    console.error('[verify-trade-chat-storage-rules] expected consult key:', k);
    process.exit(1);
  }
}

const mockRes = {
  statusCode: 0,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
};
if (!rejectLegacyConsultTradeRoomKey('pc-admin-member__x', mockRes) || mockRes.statusCode !== 410) {
  console.error('[verify-trade-chat-storage-rules] rejectLegacyConsultTradeRoomKey failed');
  process.exit(1);
}

const routesPath = path.join(root, 'server/lib/routes/tradeChatRoutes.mjs');
const routesText = fs.readFileSync(routesPath, 'utf8');
const requiredInRoutes = [
  'tradeChatRoomKeyRules.mjs',
  'rejectNonMemberTradeRoomKey',
  'isTradeChatAdminListRoomKey',
  'readTradeChatListingById',
];
for (const needle of requiredInRoutes) {
  if (!routesText.includes(needle)) {
    console.error(`[verify-trade-chat-storage-rules] tradeChatRoutes missing: ${needle}`);
    process.exit(1);
  }
}

const dbOpsPath = path.join(root, 'server/lib/tradeChatDbOps.mjs');
const dbOpsText = fs.readFileSync(dbOpsPath, 'utf8');
if (!dbOpsText.includes('tradeChatRoomKeyRules.mjs') || !dbOpsText.includes('isMemberTradeChatRoomKey')) {
  console.error('[verify-trade-chat-storage-rules] tradeChatDbOps missing member-only guard');
  process.exit(1);
}

const aggPath = path.join(root, 'services/menuIsolation/menuTradeChatShellApi.ts');
const aggText = fs.readFileSync(aggPath, 'utf8');
if (!aggText.includes('includeAdminSupport')) {
  console.error('[verify-trade-chat-storage-rules] menuTradeChatShellApi must opt-in admin support');
  process.exit(1);
}

const viewPath = path.join(root, 'components/mobile/views/TradeChatView.tsx');
const viewText = fs.readFileSync(viewPath, 'utf8');
if (!viewText.includes('listAdminSupportTradeRoomsForUser')) {
  console.error('[verify-trade-chat-storage-rules] TradeChatView must list admin support rooms only');
  process.exit(1);
}

console.log('[verify-trade-chat-storage-rules] OK — member t2_* → trade_chat; consult → messages_v2');
