import express from 'express';
import crypto from 'crypto';
import { requireAdminApi } from '../auth.mjs';
import {
  readTradeChatStore,
  writeTradeChatStore,
  readTradeChatRoomBucketFromPostgres,
  upsertTradeChatRoomBucket,
} from '../tradeChatDbOps.mjs';
import { stripHeavyTradeMessage, localYmd, parseYmd, nowIso } from '../commonUtils.mjs';
import { tradeChatRoomSummary, resolveTradeChatLastAtIso } from '../commonUtils.mjs';
import { isRemoteConfigPostgres } from '../dbUtils.mjs';
import {
  isMemberTradeChatRoomKey,
  isLegacyConsultTradeRoomKey,
  rejectNonMemberTradeRoomKey,
} from '../tradeChatRoomKeyRules.mjs';
import { notifyChatPushAsync } from '../fcmPush.mjs';
import { readTradeChatListingById } from '../tradeChatListingLookup.mjs';

const PUBLIC_TRADE_CHAT_ROOM_RE = /^(mobile-site-inbox__|pc-admin-member__).{1,240}$/;

function isTradeChatAdminListRoomKey(roomKey) {
  const rk = String(roomKey || '').trim();
  return !!rk && isMemberTradeChatRoomKey(rk) && !isLegacyConsultTradeRoomKey(rk);
}

function tradeMetaFromRoomKey(roomKey) {
  const rk = String(roomKey || '').trim();
  if (rk.startsWith('pc-admin-member-adinq__')) {
    const buyerUserId = rk.slice('pc-admin-member-adinq__'.length);
    if (!buyerUserId) return null;
    return {
      roomKey: rk,
      listingId: 'member-pc-admin-chat-adinq',
      buyerUserId,
      sellerSideId: 'admin_inbox',
    };
  }
  if (rk.startsWith('pc-admin-member__')) {
    const buyerUserId = rk.slice('pc-admin-member__'.length);
    if (!buyerUserId) return null;
    return {
      roomKey: rk,
      listingId: 'member-pc-admin-chat',
      buyerUserId,
      sellerSideId: 'admin_inbox',
    };
  }
  const scoped = rk.match(
    /^(?:guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_(t2_.+)$/,
  );
  const core = scoped ? scoped[1] : rk;
  if (!core.startsWith('t2_')) return null;
  const sep = '_b_';
  const idx = core.indexOf(sep);
  if (idx < 4) return null;
  const listingId = core.slice(3, idx);
  const buyerUserId = core.slice(idx + sep.length);
  if (!listingId || !buyerUserId) return null;
  return {
    roomKey: rk,
    listingId,
    buyerUserId,
    sellerSideId: `owner:${listingId}`,
  };
}

function tradeBucketToChatRoom(roomKey, bucket) {
  const msgs = Array.isArray(bucket?.messages) ? bucket.messages : [];
  const last = msgs.length ? msgs[msgs.length - 1] : null;
  const meta = bucket?.meta && typeof bucket.meta === 'object' ? bucket.meta : {};
  const isGuest = roomKey.startsWith('mobile-site-inbox__');
  return {
    id: roomKey,
    userId: String(meta.partyAId || meta.senderId || roomKey).slice(0, 100),
    userName: String(meta.partyAName || meta.senderName || (isGuest ? '비회원 문의' : '회원 상담')).slice(0, 100),
    userRole: isGuest ? 'Guest' : 'Member',
    lastMessage: last ? String(last.text || '').slice(0, 200) : '',
    lastTimestamp: last?.timestamp || new Date().toISOString(),
    unreadCount: 0,
  };
}

export function createTradeChatRouter(deps) {
  const {
    registrationApi,
    isAdminBearerRequest,
    normalizeLoginId,
    readJobByIdFromPostgres,
    resolveBearerMemberNo,
    assertJobWriteAllowed,
    broadcastTradeChatUpdate,
  } = deps;

  let tradeChatWriteChain = Promise.resolve();
  function withTradeChatWriteLock(fn) {
    const next = tradeChatWriteChain.then(() => fn());
    tradeChatWriteChain = next.catch(() => {});
    return next;
  }

  async function assertTradeChatRoomReadAllowed(meta, req) {
    const loginId = registrationApi.getBearerLoginId(req);
    if (isAdminBearerRequest(req)) return { allowed: true, loginId };
    if (!loginId) return { allowed: false, loginId: '' };
    const uid = normalizeLoginId(loginId);
    if (!uid || !meta || typeof meta !== 'object') return { allowed: false, loginId };
    const buyer = normalizeLoginId(meta.buyerUserId);
    if (buyer && buyer === uid) return { allowed: true, loginId };
    const sellerRaw = String(meta.sellerSideId || '').trim();
    if (sellerRaw && normalizeLoginId(sellerRaw) === uid) return { allowed: true, loginId };
    if (sellerRaw.startsWith('owner:')) {
      const lid = sellerRaw.slice(6);
      try {
        const job = await readTradeChatListingById(readJobByIdFromPostgres, lid, meta.roomKey);
        if (job) {
          const bearerMemberNo = await resolveBearerMemberNo(loginId, {
            getMemberJoinInfoByLoginId: (lid2) => registrationApi.getMemberJoinInfoByLoginId(lid2),
          });
          const w = assertJobWriteAllowed({
            loginId,
            job,
            req,
            bearerMemberNo,
            routeLabel: 'GET /api/trade-chat/room',
          });
          if (w.allowed) return { allowed: true, loginId };
        }
      } catch (e) {
        console.error('[trade-chat/room] listing owner check', e);
      }
    }
    return { allowed: false, loginId };
  }

  /** 메시지 수신자 제외 — FCM 수신 loginId 목록 */
  async function resolveTradeChatPushRecipients(meta, senderId) {
    const recipients = new Set();
    const sender = normalizeLoginId(senderId);
    const buyer = normalizeLoginId(meta?.buyerUserId);
    if (buyer && buyer !== sender) recipients.add(buyer);

    const sellerRaw = String(meta?.sellerSideId || '').trim();
    if (sellerRaw && sellerRaw !== 'admin_inbox' && !sellerRaw.startsWith('admin')) {
      if (sellerRaw.startsWith('owner:')) {
        const lid = sellerRaw.slice(6);
        try {
          const job = await readTradeChatListingById(readJobByIdFromPostgres, lid, meta.roomKey);
          if (job) {
            const owner =
              normalizeLoginId(job.userId) ||
              normalizeLoginId(job.authorUserId) ||
              normalizeLoginId(job.authorLoginId) ||
              normalizeLoginId(job.loginId) ||
              normalizeLoginId(job?.origin?.userId) ||
              normalizeLoginId(job?.origin?.loginId);
            if (owner && owner !== sender) recipients.add(owner);
          }
        } catch (e) {
          console.warn('[trade-chat] push recipient owner resolve', e?.message || e);
        }
      } else {
        const seller = normalizeLoginId(sellerRaw);
        if (seller && seller !== sender) recipients.add(seller);
      }
    }
    return [...recipients];
  }

  const router = express.Router();

  router.get('/trade-chat/room', async (req, res) => {
    try {
      const roomKey = String(req.query?.roomKey || '').trim();
      if (!roomKey) return res.status(400).json({ message: 'roomKey가 필요합니다.' });
      if (rejectNonMemberTradeRoomKey(roomKey, res)) return;
      let bucket;
      try {
        bucket = await readTradeChatRoomBucketFromPostgres(roomKey);
      } catch (e) {
        console.error('[trade-chat/room] postgres read', e);
        bucket = undefined;
      }
      if (!bucket) {
        const rooms = await readTradeChatStore();
        bucket = rooms[roomKey];
      }
      const meta =
        bucket?.meta && typeof bucket.meta === 'object'
          ? bucket.meta
          : tradeMetaFromRoomKey(roomKey) || {};
      const access = await assertTradeChatRoomReadAllowed(meta, req);
      if (!access.allowed) {
        return res.status(access.loginId ? 403 : 401).json({
          message: access.loginId ? '이 채팅방을 조회할 권한이 없습니다.' : '로그인이 필요합니다.',
        });
      }
      const messages =
        bucket && Array.isArray(bucket.messages)
          ? bucket.messages.map((m) => stripHeavyTradeMessage(m))
          : [];
      res.json({ messages, meta });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '메시지를 불러오지 못했습니다.' });
    }
  });

  router.get('/trade-chat/public-room', async (req, res) => {
    try {
      const roomKey = String(req.query?.roomKey || '').trim();
      if (!PUBLIC_TRADE_CHAT_ROOM_RE.test(roomKey)) {
        return res.status(400).json({ message: '허용되지 않은 roomKey 입니다.' });
      }
      const rooms = await readTradeChatStore();
      const bucket = rooms[roomKey];
      const messages = bucket && Array.isArray(bucket.messages) ? bucket.messages.map((m) => stripHeavyTradeMessage(m)) : [];
      const meta = bucket?.meta && typeof bucket.meta === 'object' ? bucket.meta : {};
      res.json({ messages, meta });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '메시지를 불러오지 못했습니다.' });
    }
  });

  router.post('/trade-chat/sync', async (req, res) => {
    const roomKey = String(req.body?.roomKey || '').trim();
    if (!roomKey) return res.status(400).json({ message: 'roomKey가 필요합니다.' });
    if (rejectNonMemberTradeRoomKey(roomKey, res)) return;
    const metaIn = req.body?.meta;
    const msgIn = req.body?.message;
    try {
      await withTradeChatWriteLock(async () => {
        let prev;
        try {
          prev = await readTradeChatRoomBucketFromPostgres(roomKey);
        } catch (e) {
          console.error('[trade-chat/sync] postgres read', e);
          prev = undefined;
        }
        if (!prev) {
          const rooms = await readTradeChatStore();
          prev =
            rooms[roomKey] && typeof rooms[roomKey] === 'object'
              ? rooms[roomKey]
              : { meta: tradeMetaFromRoomKey(roomKey) || {}, messages: [], likes: {} };
        }
        if (!prev || typeof prev !== 'object') {
          prev = { meta: tradeMetaFromRoomKey(roomKey) || {}, messages: [], likes: {} };
        }
        const closedAt = String(prev?.meta?.closedAt || '').trim();
        if (closedAt && msgIn && typeof msgIn === 'object' && msgIn.id) {
          const err = new Error('TRADE_CHAT_CLOSED');
          err.status = 409;
          throw err;
        }
        if (metaIn && typeof metaIn === 'object') {
          prev.meta = { ...(prev.meta || {}), ...metaIn, roomKey };
        }
        if (!Array.isArray(prev.messages)) prev.messages = [];
        if (!prev.likes || typeof prev.likes !== 'object') prev.likes = {};

        if (msgIn && typeof msgIn === 'object' && msgIn.id) {
          const sm = stripHeavyTradeMessage(msgIn);
          const exists = prev.messages.some((x) => x && String(x.id) === String(sm.id));
          if (!exists) prev.messages.push(sm);
        }

        const likeIn = req.body?.like;
        if (likeIn && typeof likeIn === 'object' && likeIn.messageId) {
          const mid = String(likeIn.messageId);
          const delta = Number(likeIn.delta) === 1 ? 1 : 0;
          if (delta) prev.likes[mid] = Math.max(0, Math.floor(Number(prev.likes[mid]) || 0) + 1);
        }

        prev.messages = prev.messages.slice(-500);
        await upsertTradeChatRoomBucket(roomKey, prev);
      });
      if (msgIn && typeof msgIn === 'object' && msgIn.id) {
        broadcastTradeChatUpdate(roomKey, {
          messageId: String(msgIn.id),
          reason: 'trade-chat.sync',
        });
        try {
          let metaForPush = metaIn && typeof metaIn === 'object' ? metaIn : null;
          if (!metaForPush) {
            const bucket = await readTradeChatRoomBucketFromPostgres(roomKey).catch(() => null);
            metaForPush = bucket?.meta || tradeMetaFromRoomKey(roomKey) || {};
          }
          const recipients = await resolveTradeChatPushRecipients(
            metaForPush,
            msgIn.senderId,
          );
          if (recipients.length) {
            notifyChatPushAsync(recipients, {
              roomKey,
              messageId: String(msgIn.id),
              source: 'trade-chat.sync',
              channel: 'member',
            });
          }
        } catch (pushErr) {
          console.warn('[trade-chat/sync] fcm', pushErr?.message || pushErr);
        }
      } else if (metaIn && typeof metaIn === 'object') {
        broadcastTradeChatUpdate(roomKey, { reason: 'trade-chat.meta' });
      }
      res.json({ ok: true });
    } catch (e) {
      if (e?.status === 409 || e?.message === 'TRADE_CHAT_CLOSED') {
        return res.status(409).json({
          ok: false,
          code: 'TRADE_CHAT_CLOSED',
          message: '매칭이 취소되어 채팅을 보낼 수 없습니다.',
        });
      }
      console.error(e);
      res.status(500).json({ message: '동기화에 실패했습니다.' });
    }
  });

  router.get('/admin/trade-chats', requireAdminApi, async (req, res) => {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      const today = localYmd(new Date());
      const fromQ = String(req.query?.from || today).trim();
      const toQ = String(req.query?.to || today).trim();
      const fromD = parseYmd(fromQ);
      const toD = parseYmd(toQ);
      if (!fromD || !toD) return res.status(400).json({ message: 'from, to는 YYYY-MM-DD 형식이어야 합니다.' });
      const start = new Date(fromD.getFullYear(), fromD.getMonth(), fromD.getDate(), 0, 0, 0, 0).getTime();
      const end = new Date(toD.getFullYear(), toD.getMonth(), toD.getDate(), 23, 59, 59, 999).getTime();
      const rooms = await readTradeChatStore();
      const items = [];
      for (const [rk, bucket] of Object.entries(rooms)) {
        if (!isTradeChatAdminListRoomKey(rk)) continue;
        const sum = tradeChatRoomSummary(rk, bucket, resolveTradeChatLastAtIso);
        const t = new Date(sum.lastChatAt).getTime();
        if (t >= start && t <= end) items.push(sum);
      }
      items.sort((a, b) => String(b.lastChatAt).localeCompare(String(a.lastChatAt)));
      res.json({ items });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '목록을 불러오지 못했습니다.' });
    }
  });

  router.get('/admin/trade-chats/:roomKey', requireAdminApi, async (req, res) => {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      const roomKey = decodeURIComponent(String(req.params.roomKey || '').trim());
      if (rejectNonMemberTradeRoomKey(roomKey, res)) return;
      let bucket;
      if (isRemoteConfigPostgres()) {
        try {
          bucket = await readTradeChatRoomBucketFromPostgres(roomKey);
        } catch (e) {
          console.error('[trade-chat] postgres single-room read error', e);
          bucket = undefined;
        }
      } else {
        const rooms = await readTradeChatStore();
        bucket = rooms[roomKey];
      }
      if (!bucket) {
        const emptyBucket = { meta: { roomKey }, messages: [], likes: {} };
        return res.json({
          summary: tradeChatRoomSummary(roomKey, emptyBucket, resolveTradeChatLastAtIso),
          meta: { roomKey },
          messages: [],
          likes: {},
        });
      }
      const summary = tradeChatRoomSummary(roomKey, bucket, resolveTradeChatLastAtIso);
      const messages = Array.isArray(bucket.messages) ? bucket.messages : [];
      const likes = bucket.likes && typeof bucket.likes === 'object' ? bucket.likes : {};
      res.json({ summary, meta: bucket.meta || {}, messages, likes });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '상세를 불러오지 못했습니다.' });
    }
  });

  router.post('/admin/trade-chats/:roomKey/messages', requireAdminApi, async (req, res) => {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      const roomKey = decodeURIComponent(String(req.params.roomKey || '').trim());
      if (!roomKey) return res.status(400).json({ message: 'roomKey가 필요합니다.' });
      if (rejectNonMemberTradeRoomKey(roomKey, res)) return;
      const text = String(req.body?.text || '').trim();
      const imageRaw = req.body?.imageDataUrl != null ? String(req.body.imageDataUrl) : '';
      const senderId = String(req.body?.senderId || (req.body?.isAi ? 'ai_bot' : 'pc_admin')).trim() || 'pc_admin';
      const senderName = String(req.body?.senderName || '운영관리자').trim() || '운영관리자';
      const isAi = !!(req.body?.isAi || req.body?.is_ai || senderId === 'ai_bot');
      if (!text && !imageRaw) return res.status(400).json({ message: '내용 또는 사진이 필요합니다.' });

      let sm;
      await withTradeChatWriteLock(async () => {
        const rooms = await readTradeChatStore();
        const prev =
          rooms[roomKey] && typeof rooms[roomKey] === 'object' ? rooms[roomKey] : { meta: { roomKey }, messages: [], likes: {} };
        if (!Array.isArray(prev.messages)) prev.messages = [];
        if (!prev.likes || typeof prev.likes !== 'object') prev.likes = {};
        if (!prev.meta || typeof prev.meta !== 'object') prev.meta = {};
        const now = nowIso();
        prev.meta = {
          ...prev.meta,
          roomKey,
          listingId: String(prev.meta.listingId || 'pc-admin-chat'),
          categoryLabel: String(prev.meta.categoryLabel || '다중채팅상담'),
          topicTitle: String(prev.meta.topicTitle || '운영관리자 상담'),
          sellerSideId: String(prev.meta.sellerSideId || 'admin_inbox'),
          sellerDisplayName: String(prev.meta.sellerDisplayName || '운영관리자'),
          updatedAt: now,
        };

        const msgIn = {
          id: `pcadm_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
          senderId,
          senderName,
          text: text || '(사진)',
          timestamp: now,
          isAi,
          imageDataUrl: imageRaw || undefined,
        };
        sm = stripHeavyTradeMessage(msgIn);
        const exists = prev.messages.some((x) => x && String(x.id) === String(sm.id));
        if (!exists) prev.messages.push(sm);
        prev.messages = prev.messages.slice(-500);
        rooms[roomKey] = prev;
        await writeTradeChatStore(rooms);
      });
      if (sm?.id) {
        broadcastTradeChatUpdate(roomKey, {
          messageId: String(sm.id),
          reason: 'admin.trade-chat.message',
        });
        try {
          const bucket = await readTradeChatRoomBucketFromPostgres(roomKey).catch(() => null);
          const meta = bucket?.meta || tradeMetaFromRoomKey(roomKey) || {};
          const recipients = await resolveTradeChatPushRecipients(meta, sm.senderId);
          if (recipients.length) {
            notifyChatPushAsync(recipients, {
              roomKey,
              messageId: String(sm.id),
              source: 'admin.trade-chat',
              channel: 'member',
            });
          }
        } catch (pushErr) {
          console.warn('[admin/trade-chats] fcm', pushErr?.message || pushErr);
        }
      }
      res.json({ ok: true, message: sm });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '메시지 저장에 실패했습니다.' });
    }
  });

  router.delete('/admin/trade-chats/:roomKey', requireAdminApi, async (req, res) => {
    try {
      const roomKey = decodeURIComponent(String(req.params.roomKey || '').trim());
      if (!roomKey) return res.status(400).json({ message: 'roomKey가 필요합니다.' });
      if (rejectNonMemberTradeRoomKey(roomKey, res)) return;
      await withTradeChatWriteLock(async () => {
        const rooms = await readTradeChatStore();
        if (!(roomKey in rooms)) return;
        delete rooms[roomKey];
        await writeTradeChatStore(rooms);
      });
      res.json({ ok: true, roomKey });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '채팅방 삭제에 실패했습니다.' });
    }
  });

  // 관리자 채팅 API (ChatWindow 호환)
  router.get('/chats/rooms', requireAdminApi, async (req, res) => {
    try {
      const rooms = await readTradeChatStore();
      const list = Object.entries(rooms)
        .filter(([rk]) => isTradeChatAdminListRoomKey(rk))
        .map(([rk, bucket]) => tradeBucketToChatRoom(rk, bucket));
      list.sort((a, b) => String(b.lastTimestamp).localeCompare(String(a.lastTimestamp)));
      res.json(list);
    } catch (e) {
      console.error('[chats/rooms]', e);
      res.status(500).json({ message: '목록을 불러오지 못했습니다.' });
    }
  });

  router.get('/chats/:roomId/messages', requireAdminApi, async (req, res) => {
    try {
      const roomId = decodeURIComponent(String(req.params.roomId || '').trim());
      if (rejectNonMemberTradeRoomKey(roomId, res)) return;
      let bucket;
      if (isRemoteConfigPostgres()) {
        try {
          bucket = await readTradeChatRoomBucketFromPostgres(roomId);
        } catch (e) {
          console.error('[chats/messages] postgres read', e);
          bucket = undefined;
        }
      } else {
        const rooms = await readTradeChatStore();
        bucket = rooms[roomId];
      }
      const msgs = bucket && Array.isArray(bucket.messages) ? bucket.messages : [];
      const out = msgs.map((m) => ({
        id: String(m.id || ''),
        senderId: String(m.senderId || m.sender_id || ''),
        senderName: String(m.senderName || m.sender_name || ''),
        text: String(m.text || ''),
        timestamp: String(m.timestamp || ''),
        isAi: !!(m.isAi || m.is_ai),
        imageUrls: Array.isArray(m.imageUrls) ? m.imageUrls : m.imageDataUrl ? [m.imageDataUrl] : undefined,
      }));
      res.json(out);
    } catch (e) {
      console.error('[chats/messages]', e);
      res.status(500).json({ message: '메시지를 불러오지 못했습니다.' });
    }
  });

  router.post('/chats/:roomId/messages', requireAdminApi, async (req, res) => {
    try {
      const roomId = decodeURIComponent(String(req.params.roomId || '').trim());
      if (!roomId) return res.status(400).json({ message: 'roomId가 필요합니다.' });
      if (rejectNonMemberTradeRoomKey(roomId, res)) return;
      const text = String(req.body?.text || '').trim();
      const imageUrls = Array.isArray(req.body?.imageUrls) ? req.body.imageUrls.filter(Boolean) : [];
      const senderId = String(req.body?.senderId || 'admin').trim();
      const senderName = String(req.body?.senderName || '운영관리자').trim();
      const isAi = !!(req.body?.isAi || req.body?.is_ai);
      if (!text && !imageUrls.length) return res.status(400).json({ message: '내용이 필요합니다.' });
      const msg = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        senderId,
        senderName,
        text,
        timestamp: new Date().toISOString(),
        isAi,
        imageUrls: imageUrls.length ? imageUrls : undefined,
      };
      await withTradeChatWriteLock(async () => {
        const rooms = await readTradeChatStore();
        const prev = rooms[roomId] && typeof rooms[roomId] === 'object' ? rooms[roomId] : { meta: { roomKey: roomId }, messages: [], likes: {} };
        if (!Array.isArray(prev.messages)) prev.messages = [];
        prev.messages.push(msg);
        prev.messages = prev.messages.slice(-500);
        rooms[roomId] = prev;
        await writeTradeChatStore(rooms);
      });
      res.json(msg);
    } catch (e) {
      console.error('[chats/messages POST]', e);
      res.status(500).json({ message: '메시지 전송에 실패했습니다.' });
    }
  });

  router.delete('/chats/:roomId', requireAdminApi, async (req, res) => {
    try {
      const roomId = decodeURIComponent(String(req.params.roomId || '').trim());
      if (!roomId) return res.status(400).json({ message: 'roomId가 필요합니다.' });
      if (rejectNonMemberTradeRoomKey(roomId, res)) return;
      await withTradeChatWriteLock(async () => {
        const rooms = await readTradeChatStore();
        if (roomId in rooms) {
          delete rooms[roomId];
          await writeTradeChatStore(rooms);
        }
      });
      res.status(204).send();
    } catch (e) {
      console.error('[chats DELETE]', e);
      res.status(500).json({ message: '채팅방 삭제에 실패했습니다.' });
    }
  });

  return router;
}
