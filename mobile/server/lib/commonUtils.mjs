/**
 * 공용 순수 유틸리티 — 시간 문자열, 문자열 정규화 등.
 */
import fs from 'node:fs';

export function nowIso() {
  return new Date().toISOString();
}

export function toCategoryKey(raw) {
  return String(raw || '').trim() || '자유게시판';
}

import { MOBILE_JOB_MENU_KEYS } from './menuRegistry.mjs';
export { MOBILE_JOB_MENU_KEYS };

export const MOBILE_DOMAIN_KEYS = [
  ...MOBILE_JOB_MENU_KEYS,
  'community',
  'chat',
  'general',
];

export function normalizeEmail(v) {
  return String(v || '').trim().toLowerCase();
}

export function makeCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function normalizePhone(v) {
  return String(v || '').replace(/[^0-9]/g, '').trim();
}

export function normalizeRegPhoneDigits(s) {
  const d = String(s || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length >= 10 && d.startsWith('82')) return `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith('10')) return `0${d}`;
  return d;
}

/** 운영 점검용 — 비밀이 아닌 API 응답 일부만 잘라서 로깅 */
export function logSmsFailure(label, sent) {
  try {
    const d = sent?.detail;
    const snippet =
      d == null
        ? ''
        : typeof d === 'string'
          ? String(d).slice(0, 700)
          : JSON.stringify(d).slice(0, 700);
    console.error('[SMS]', label, { reason: sent?.reason || 'unknown', detail: snippet });
  } catch {
    console.error('[SMS]', label, { reason: sent?.reason });
  }
}

export function shouldNotifyMatchStatus(status) {
  const s = String(status || '').trim();
  return (
    s === '매칭중' ||
    s === '확정대기' ||
    s === '구인매칭진행' ||
    s === '구직매칭진행' ||
    s === '일당매칭진행' ||
    s === '아르바이트매칭진행'
  );
}

export function isAsciiHeaderSafe(s) {
  // undici/fetch header values must be ByteString (0-255)
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 255) return false;
  }
  return true;
}

export function maskEmail(e) {
  const s = String(e || '');
  const at = s.indexOf('@');
  if (at <= 1) return s ? '***' : '';
  return `${s.slice(0, 2)}***${s.slice(at)}`;
}

export function maskPhone(p) {
  const s = String(p || '').replace(/[^0-9]/g, '');
  if (s.length < 7) return '***';
  return `${s.slice(0, 3)}****${s.slice(-4)}`;
}

const TRADE_ROOM_SCOPE_TO_DOMAIN = {
  guin: 'recruit',
  gujik: 'search',
  daily: 'daily',
  alba: 'alba',
  errand: 'errand',
  auction: 'closeout',
  storetransfer: 'storeTransfer',
};

/** Postgres `mobile_trade_chat_rooms_by_domain.domain_key` CHECK 허용값 */
export const TRADE_CHAT_DB_DOMAIN_KEYS = new Set([
  'recruit',
  'search',
  'daily',
  'alba',
  'match',
  'storeTransfer',
  'closeout',
  'errand',
  'community',
  'chat',
  'general',
]);

const TRADE_MATCH_MENU_TO_ORIGIN = {
  recruit_match: 'recruit',
  search_match: 'search',
  daily_match: 'daily',
  alba_match: 'alba',
  errand_match: 'errand',
  closeout_match: 'closeout',
  storetransfer_match: 'storeTransfer',
};

/** MH 메뉴 키(`recruit_match` 등) → DB domain_key 로 정규화 */
export function normalizeTradeDomainKeyForDb(raw) {
  const k = String(raw || '')
    .trim()
    .toLowerCase();
  if (TRADE_CHAT_DB_DOMAIN_KEYS.has(k)) return k;
  const mapped = TRADE_MATCH_MENU_TO_ORIGIN[k];
  if (mapped) return mapped;
  if (k.endsWith('_match')) {
    const origin = k.slice(0, -6);
    if (TRADE_CHAT_DB_DOMAIN_KEYS.has(origin)) return origin;
  }
  return 'chat';
}

export function toTradeDomainKey(roomKey, bucket) {
  const b = bucket && typeof bucket === 'object' ? bucket : {};
  const meta =
    b.meta && typeof b.meta === 'object' && !Array.isArray(b.meta) ? b.meta : {};
  const explicit = String(
    meta.domainKey ||
      meta.pageKey ||
      meta.page ||
      meta.matchSourcePage ||
      b.domainKey ||
      b.pageKey ||
      b.page ||
      b.matchSourcePage ||
      b.channel ||
      b.category ||
      '',
  )
    .trim()
    .toLowerCase();
  if (MOBILE_DOMAIN_KEYS.includes(explicit)) {
    return normalizeTradeDomainKeyForDb(explicit);
  }
  const rk = String(roomKey || '').trim().toLowerCase();
  const scoped = rk.match(
    /^(guin|gujik|daily|alba|errand|auction|storetransfer|lease)_t2_/,
  );
  if (scoped) {
    const mapped = TRADE_ROOM_SCOPE_TO_DOMAIN[scoped[1]];
    if (mapped) return mapped;
  }
  const first = rk.split(/[:|/]/)[0];
  if (MOBILE_DOMAIN_KEYS.includes(first)) {
    return normalizeTradeDomainKeyForDb(first);
  }
  return 'chat';
}

export async function ensureDataDir(dataDir) {
  await fs.mkdir(dataDir, { recursive: true });
}

export async function collectMobileDataCounts(deps) {
  const {
    readJobsFile,
    readCommunityPostsStore,
    readTradeChatStore,
    readSplitBannerFile,
    readPageBannersMap,
    summarizePageBannerMap,
    registrationApi,
    MOBILE_BANNERS_TOP_FILE,
    MOBILE_BANNERS_BOTTOM_FILE,
  } = deps;
  const jobs = await readJobsFile();
  const community = await readCommunityPostsStore();
  const trade = await readTradeChatStore();
  const top = await readSplitBannerFile(MOBILE_BANNERS_TOP_FILE, 'top');
  const bottom = await readSplitBannerFile(MOBILE_BANNERS_BOTTOM_FILE, 'bottom');
  const pages = await readPageBannersMap();
  const pageSummary = summarizePageBannerMap(pages);
  const tradeRooms = trade && typeof trade === 'object' ? Object.keys(trade).length : 0;
  const tradeMessages = tradeRooms
    ? Object.values(trade).reduce((sum, room) => {
        const msgs = Array.isArray(room?.messages) ? room.messages.length : 0;
        return sum + msgs;
      }, 0)
    : 0;
  const reg = await registrationApi.getRegistrationStoreCounts();
  return {
    jobs: { total: Array.isArray(jobs) ? jobs.length : 0 },
    community: { total: Array.isArray(community) ? community.length : 0 },
    tradeChat: { rooms: tradeRooms, messages: tradeMessages },
    banners: {
      top: top.length,
      bottom: bottom.length,
      pageTotal: pageSummary.total,
      pagePerSlot: pageSummary.perSlot,
    },
    registrations: reg,
  };
}

export function tradeChatRoomSummary(roomKey, bucket, resolveLastAt) {
  const meta = bucket?.meta && typeof bucket.meta === 'object' ? bucket.meta : {};
  const messages = Array.isArray(bucket?.messages) ? bucket.messages : [];
  const likes = bucket?.likes && typeof bucket.likes === 'object' ? bucket.likes : {};
  let likeCount = 0;
  for (const v of Object.values(likes)) {
    const n = Number(v);
    if (Number.isFinite(n)) likeCount += Math.max(0, Math.floor(n));
  }
  const messageCount = messages.length;
  const commentCount = Math.max(0, messageCount - 1);
  return {
    roomKey: String(roomKey),
    listingId: String(meta.listingId || ''),
    partyAName: String(meta.buyerDisplayName || '구매·신청측'),
    partyAId: String(meta.buyerUserId || ''),
    partyAMemberNo: String(meta.buyerMemberNo || '').trim() || undefined,
    partyBName: String(meta.sellerDisplayName || '판매·등록측'),
    partyBId: String(meta.sellerSideId || ''),
    partyBMemberNo: String(meta.sellerMemberNo || '').trim() || undefined,
    topicTitle: String(meta.topicTitle || ''),
    categoryLabel: String(meta.categoryLabel || ''),
    lastChatAt: resolveLastAt(meta, messages),
    messageCount,
    commentCount,
    likeCount,
  };
}

export function resolveTradeChatLastAtIso(meta, messages) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const list = Array.isArray(messages) ? messages : [];
  const candidates = [];
  const u = String(m.updatedAt || '').trim();
  const c = String(m.createdAt || '').trim();
  if (u) candidates.push(u);
  if (c) candidates.push(c);
  for (let i = list.length - 1; i >= 0; i--) {
    const ts = String(list[i]?.timestamp || '').trim();
    if (ts) {
      candidates.push(ts);
      break;
    }
  }
  for (const cand of candidates) {
    const t = new Date(cand).getTime();
    if (Number.isFinite(t)) return cand;
  }
  return new Date(0).toISOString();
}

export function localYmd(d) {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

export function requireSmtpEnv() {
  const user = process.env.NAVER_SMTP_USER || process.env.NAVER_EMAIL;
  const pass = process.env.NAVER_SMTP_PASS || process.env.NAVER_APP_PASSWORD;
  return { user, pass };
}

export function requireNaverCloudMailerEnv() {
  const clean = (v) =>
    String(v ?? '')
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .replace(/^'(.*)'$/, '$1')
      .trim();
  const accessKey = clean(process.env.NCP_ACCESS_KEY);
  const secretKey = clean(process.env.NCP_SECRET_KEY);
  const senderAddress = clean(process.env.NAVER_MAIL_SENDER_ADDRESS);
  const senderName = clean(process.env.NAVER_MAIL_SENDER_NAME);
  return { accessKey, secretKey, senderAddress, senderName };
}

export function parseYmd(s) {
  const t = String(s || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function stripHeavyTradeMessage(msg) {
  if (!msg || typeof msg !== 'object') return msg;
  const m = { ...msg };
  const img = m.imageDataUrl != null ? String(m.imageDataUrl) : '';
  if (img.length > 500_000) {
    delete m.imageDataUrl;
    m.text = `${String(m.text || '').trim()} [이미지는 용량상 서버에 생략]`.trim();
  }
  return m;
}

export function summarizePageBannerMap(pages, keys) {
  const perSlot = {};
  let total = 0;
  for (const k of keys) {
    const n = Array.isArray(pages?.[k]) ? pages[k].length : 0;
    perSlot[k] = n;
    total += n;
  }
  return { perSlot, total };
}

export async function purgeAllMobileData(deps, opts = {}) {
  const {
    collectMobileDataCounts,
    writeJobsFile,
    writeCommunityPostsStore,
    writeTradeChatStore,
    writeTopBannersFile,
    writeBottomBannersFile,
    writePageBannersMap,
    PAGE_BANNER_SLOT_KEYS,
    registrationApi,
  } = deps;
  const { dryRun = true, includeRegistrations = true } = opts;
  const before = await collectMobileDataCounts();
  if (!dryRun) {
    await writeJobsFile([]);
    await writeCommunityPostsStore([]);
    await writeTradeChatStore({});
    await writeTopBannersFile([]);
    await writeBottomBannersFile([]);
    const emptyPages = {};
    for (const k of PAGE_BANNER_SLOT_KEYS) emptyPages[k] = [];
    await writePageBannersMap(emptyPages);
    if (includeRegistrations) {
      await registrationApi.purgeRegistrationStores({ dryRun: false });
    }
  }
  const after = dryRun ? before : await collectMobileDataCounts();
  return { dryRun, includeRegistrations, before, after };
}
