/**
 * 다중 채팅 V2 — 새로 설계한 메시지 시스템.
 *
 * 라우트 (/api/v2/messages):
 *  - POST   /rooms                              방 생성/재사용 (오너=비회원/회원)
 *  - GET    /rooms/:id?ownerId=&ownerToken=     방+메시지 (오너 또는 관리자 Bearer)
 *  - POST   /rooms/:id/owner-messages           오너 메시지 전송
 *  - POST   /rooms/:id/leave                    오너 방나가기 (회원 화면에서 삭제, DB 보관)
 *  - GET    /rooms                              [관리자] 전체 목록
 *  - POST   /rooms/:id/admin-messages           [관리자] 답장
 *  - POST   /rooms/:id/close                    [관리자] 채팅 종료
 *  - DELETE /rooms/:id                          [관리자] 방 삭제
 *  - POST   /admin-start                        [관리자] 회원 대상 새 방 개설
 *  - GET    /members/search?q=                  [관리자] 회원/상호 검색
 *  - GET    /summary                            [관리자] 폴링용 요약(읽지않음 등)
 *
 * 저장: PostgreSQL(messages_v2_rooms) 우선, 없으면 server/data/messages-v2-rooms.json.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { broadcastMessagesV2Update } from './lib/jobsEventsSse.mjs';
import { notifyChatPushAsync } from './lib/fcmPush.mjs';

const VALID_OWNER_KIND = new Set(['guest', 'member']);
const MAX_MESSAGE_LEN = 2000;
const MAX_IMAGE_BYTES = 600_000; // 너무 큰 dataURL 컷오프 (필요 시 별도 업로드 도입)
const MAX_MESSAGES_PER_ROOM = 1000;
const MAX_ROOMS_TOTAL = 5000;
const ADMIN_DISPLAY_NAME = '운영관리자';

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function newOwnerToken() {
  return crypto.randomBytes(20).toString('base64url');
}

function safeStr(v, max = 200) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

function clampMessage(text) {
  return safeStr(text, MAX_MESSAGE_LEN);
}

function clampImage(raw) {
  if (raw == null) return undefined;
  const s = String(raw);
  if (!s.startsWith('data:image/')) return undefined;
  if (s.length > MAX_IMAGE_BYTES) return undefined;
  return s;
}

function asNumber(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

async function ownerSummary(room, registrationApi, skipPhoto = false) {
  const lastMsg = room.messages.length ? room.messages[room.messages.length - 1] : null;
  const unread = countUnread(room, 'admin');
  let ownerPhotoUrl = '';
  if (!skipPhoto && room.ownerKind === 'member' && registrationApi?.getMemberJoinInfoByLoginId) {
    try {
      const info = await registrationApi.getMemberJoinInfoByLoginId(room.ownerId);
      ownerPhotoUrl = String(info?.listingImage || '').trim();
    } catch {
      ownerPhotoUrl = '';
    }
  }
  return {
    id: room.id,
    ownerKind: room.ownerKind,
    ownerId: room.ownerId,
    ownerName: room.ownerName,
    ownerTradeName: room.ownerTradeName || '',
    ownerPhotoUrl,
    status: room.status,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    closedAt: room.closedAt || null,
    lastMessage: lastMsg
      ? {
          id: lastMsg.id,
          senderKind: lastMsg.senderKind,
          senderName: lastMsg.senderName,
          text: lastMsg.text,
          hasImage: !!lastMsg.imageDataUrl,
          timestamp: lastMsg.timestamp,
        }
      : null,
    messageCount: room.messages.length,
    unreadForAdmin: unread,
  };
}

function countUnread(room, viewer) {
  // viewer: 'admin' or 'owner'
  const lastReadAt = viewer === 'admin' ? room.adminLastReadAt : room.ownerLastReadAt;
  if (!lastReadAt) {
    // 관리자는 처음에는 모든 owner 메시지가 unread
    return room.messages.filter((m) => (viewer === 'admin' ? m.senderKind === 'owner' : m.senderKind === 'admin')).length;
  }
  const lr = new Date(lastReadAt).getTime();
  return room.messages.filter((m) => {
    if (viewer === 'admin') {
      if (m.senderKind !== 'owner') return false;
    } else if (m.senderKind !== 'admin') return false;
    return new Date(m.timestamp).getTime() > lr;
  }).length;
}

/* -------------------------------------------------------------------------- */
/* Storage backends                                                           */
/* -------------------------------------------------------------------------- */

function createJsonStorage({ dataDir }) {
  const file = path.join(dataDir, 'messages-v2-rooms.json');
  let chain = Promise.resolve();

  async function readAll() {
    try {
      const raw = await fs.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && parsed.rooms && typeof parsed.rooms === 'object'
        ? parsed.rooms
        : {};
    } catch (e) {
      if (e && e.code === 'ENOENT') return {};
      console.error('[messages-v2] json read error', e);
      return {};
    }
  }

  async function writeAll(rooms) {
    await fs.mkdir(dataDir, { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify({ version: 1, rooms }, null, 0), 'utf8');
    await fs.rename(tmp, file);
  }

  function withLock(fn) {
    const next = chain.then(() => fn());
    chain = next.catch(() => {});
    return next;
  }

  return {
    backend: 'json',
    async getRoom(id) {
      const all = await readAll();
      return all[id] || null;
    },
    async getAllRooms() {
      const all = await readAll();
      return Object.values(all);
    },
    async findOpenRoomForOwner(ownerKind, ownerId) {
      const all = await readAll();
      for (const r of Object.values(all)) {
        if (
          r.ownerKind === ownerKind &&
          r.ownerId === ownerId &&
          r.status === 'open' &&
          !r.ownerLeftAt
        ) {
          return r;
        }
      }
      return null;
    },
    async putRoom(room) {
      return withLock(async () => {
        const all = await readAll();
        all[room.id] = room;
        const keys = Object.keys(all);
        if (keys.length > MAX_ROOMS_TOTAL) {
          const sorted = keys
            .map((k) => ({ k, t: new Date(all[k].updatedAt || 0).getTime() }))
            .sort((a, b) => a.t - b.t);
          for (const { k } of sorted.slice(0, keys.length - MAX_ROOMS_TOTAL)) delete all[k];
        }
        await writeAll(all);
      });
    },
    async deleteRoom(id) {
      return withLock(async () => {
        const all = await readAll();
        if (id in all) {
          delete all[id];
          await writeAll(all);
        }
      });
    },
  };
}

function createPostgresStorage({ getPool }) {
  let initialized = null;
  let columnsReadyCache = null;
  let columnsReadyAt = 0;
  const COLUMNS_TTL_MS = 60_000;
  const EXTENDED_COLUMNS = [
    'status_enum',
    'created_at',
    'closed_at',
    'message_count',
    'opener_kind',
    'owner_name',
  ];

  function parseIsoDate(raw) {
    const s = String(raw || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  async function ensureSchema() {
    if (initialized) {
      try {
        await initialized;
        return;
      } catch (e) {
        initialized = null;
        throw e;
      }
    }
    const pool = getPool();
    if (!pool) throw new Error('[messages-v2] postgres pool 없음');
    initialized = pool
      .query(`
      CREATE TABLE IF NOT EXISTS messages_v2_rooms (
        id            text PRIMARY KEY,
        owner_kind    text NOT NULL,
        owner_id      text NOT NULL,
        body          jsonb NOT NULL,
        updated_at    timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS messages_v2_rooms_owner_idx
        ON messages_v2_rooms (owner_kind, owner_id);
      CREATE INDEX IF NOT EXISTS messages_v2_rooms_updated_idx
        ON messages_v2_rooms (updated_at DESC);
    `)
      .catch((e) => {
        initialized = null;
        throw e;
      });
    return initialized;
  }

  async function columnsReady(pool) {
    const now = Date.now();
    if (columnsReadyCache != null && now - columnsReadyAt < COLUMNS_TTL_MS) {
      return columnsReadyCache;
    }
    try {
      const { rows } = await pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'messages_v2_rooms'
           AND column_name = ANY($1::text[])`,
        [EXTENDED_COLUMNS],
      );
      const found = new Set(rows.map((r) => String(r.column_name || '')));
      columnsReadyCache = EXTENDED_COLUMNS.every((c) => found.has(c));
    } catch {
      columnsReadyCache = false;
    }
    columnsReadyAt = now;
    return columnsReadyCache;
  }

  return {
    backend: 'postgres',
    async getRoom(id) {
      await ensureSchema();
      const pool = getPool();
      const { rows } = await pool.query(
        'SELECT body FROM messages_v2_rooms WHERE id = $1 LIMIT 1',
        [id],
      );
      if (!rows.length) return null;
      return normalizeRoomBody(rows[0].body && typeof rows[0].body === 'object' ? rows[0].body : null);
    },
    async getAllRooms() {
      await ensureSchema();
      const pool = getPool();
      const { rows } = await pool.query(
        'SELECT body FROM messages_v2_rooms ORDER BY updated_at DESC LIMIT $1',
        [MAX_ROOMS_TOTAL],
      );
      return rows.map((r) => normalizeRoomBody(r.body)).filter((b) => b && typeof b === 'object');
    },
    async findOpenRoomForOwner(ownerKind, ownerId) {
      await ensureSchema();
      const pool = getPool();
      const ready = await columnsReady(pool);
      const { rows } = await pool.query(
        ready
          ? `SELECT body FROM messages_v2_rooms
              WHERE owner_kind = $1 AND owner_id = $2
                AND COALESCE(status_enum, body->>'status') = 'open'
                AND (body->>'ownerLeftAt') IS NULL
              ORDER BY updated_at DESC
              LIMIT 1`
          : `SELECT body FROM messages_v2_rooms
              WHERE owner_kind = $1 AND owner_id = $2
                AND (body->>'status') = 'open'
                AND (body->>'ownerLeftAt') IS NULL
              ORDER BY updated_at DESC
              LIMIT 1`,
        [ownerKind, ownerId],
      );
      return rows.length ? normalizeRoomBody(rows[0].body) : null;
    },
    async putRoom(room) {
      await ensureSchema();
      const pool = getPool();
      const ready = await columnsReady(pool);
      const messages = Array.isArray(room?.messages) ? room.messages : [];
      const basicPut = async () => {
        await pool.query(
          `INSERT INTO messages_v2_rooms (id, owner_kind, owner_id, body, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, now())
           ON CONFLICT (id)
           DO UPDATE SET owner_kind = EXCLUDED.owner_kind,
                         owner_id = EXCLUDED.owner_id,
                         body = EXCLUDED.body,
                         updated_at = now()`,
          [room.id, room.ownerKind, room.ownerId, JSON.stringify(room)],
        );
      };
      if (!ready) {
        await basicPut();
        return;
      }
      try {
        await pool.query(
          `INSERT INTO messages_v2_rooms (
             id, owner_kind, owner_id, body, updated_at,
             status_enum, created_at, closed_at, message_count, opener_kind, owner_name
           ) VALUES (
             $1, $2, $3, $4::jsonb, now(),
             $5, $6, $7, $8, $9, $10
           )
           ON CONFLICT (id)
           DO UPDATE SET owner_kind = EXCLUDED.owner_kind,
                         owner_id = EXCLUDED.owner_id,
                         body = EXCLUDED.body,
                         updated_at = now(),
                         status_enum = EXCLUDED.status_enum,
                         created_at = EXCLUDED.created_at,
                         closed_at = EXCLUDED.closed_at,
                         message_count = EXCLUDED.message_count,
                         opener_kind = EXCLUDED.opener_kind,
                         owner_name = EXCLUDED.owner_name`,
          [
            room.id,
            room.ownerKind,
            room.ownerId,
            JSON.stringify(room),
            String(room.status || '').trim() || null,
            parseIsoDate(room.createdAt),
            parseIsoDate(room.closedAt),
            messages.length,
            String(room.openerKind || '').trim() || null,
            String(room.ownerName || '').trim() || null,
          ],
        );
      } catch (e) {
        console.warn('[messages-v2] extended putRoom failed — basic fallback', e?.message || e);
        await basicPut();
      }
    },
    async deleteRoom(id) {
      await ensureSchema();
      const pool = getPool();
      await pool.query('DELETE FROM messages_v2_rooms WHERE id = $1', [id]);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Room helpers                                                               */
/* -------------------------------------------------------------------------- */

function normalizeRoomBody(body) {
  if (!body || typeof body !== 'object') return null;
  if (!Array.isArray(body.messages)) body.messages = [];
  return body;
}

function createNewRoom({ ownerKind, ownerId, ownerName, ownerTradeName, openerKind }) {
  const ts = nowIso();
  return {
    id: newId('mv2'),
    ownerKind,
    ownerId,
    ownerName: ownerName || (ownerKind === 'guest' ? '비회원' : '회원'),
    ownerTradeName: ownerTradeName || '',
    ownerToken: newOwnerToken(),
    status: 'open',
    createdAt: ts,
    updatedAt: ts,
    closedAt: null,
    openerKind: openerKind || ownerKind, // 'guest' | 'member' | 'admin'
    messages: [],
    adminLastReadAt: null,
    ownerLastReadAt: null,
  };
}

function appendMessage(room, msg) {
  if (!Array.isArray(room.messages)) {
    room.messages = [];
  }
  const max = MAX_MESSAGES_PER_ROOM;
  room.messages.push(msg);
  if (room.messages.length > max) {
    room.messages = room.messages.slice(-max);
  }
  room.updatedAt = msg.timestamp;
}

/** 모바일 회원이 채팅방을 연 상태에서도 즉시 반영되도록 SSE 브로드캐스트 */
function emitMessagesV2Update(room, msg, reason) {
  if (!room) return;
  broadcastMessagesV2Update({
    roomId: String(room.id || '').trim(),
    ownerKind: String(room.ownerKind || '').trim(),
    ownerId: String(room.ownerId || '').trim(),
    messageId: msg?.id ? String(msg.id) : undefined,
    senderKind: msg?.senderKind ? String(msg.senderKind) : undefined,
    reason: reason || 'messages_v2.update',
  });
}

function typingExpiryIso(active) {
  if (!active) return null;
  return new Date(Date.now() + 5000).toISOString();
}

function typingSnap(room) {
  const now = Date.now();
  const on = (s) => {
    if (!s) return false;
    const t = Date.parse(String(s));
    return Number.isFinite(t) && t > now;
  };
  return { owner: on(room.ownerTypingUntil), admin: on(room.adminTypingUntil) };
}

/* -------------------------------------------------------------------------- */
/* Express attach                                                             */
/* -------------------------------------------------------------------------- */

export function attachMessagesV2Routes(app, { dataDir, requireAdminApi, getPostgresPool, isPostgres, registrationApi }) {
  const storage = isPostgres()
    ? createPostgresStorage({ getPool: getPostgresPool })
    : createJsonStorage({ dataDir });

  console.log(`[messages-v2] storage backend = ${storage.backend}`);

  /** 요청 id가 `v2_…` 로 잘못 전달된 경우(정상은 `mv2_…`) 저장소 키 `mv2_…` 로 재조회 */
  async function getRoomResolved(rawId) {
    const id = safeStr(rawId, 120);
    if (!id) return null;
    let room = await storage.getRoom(id);
    if (!room && id.startsWith('v2_')) {
      room = await storage.getRoom(`m${id}`);
    }
    return room;
  }

  function ownerAuth(room, body) {
    if (!room) return false;
    if (room.ownerLeftAt) return false;
    const ownerId = safeStr(body?.ownerId, 200);
    const ownerToken = safeStr(body?.ownerToken, 200);
    return room.ownerId === ownerId && room.ownerToken && room.ownerToken === ownerToken;
  }

  /* POST /rooms — 회원 전용: 새 방 또는 기존 open 방 재사용 */
  app.post('/api/v2/messages/rooms', async (req, res) => {
    try {
      const ownerKind = safeStr(req.body?.ownerKind, 16).toLowerCase();
      if (!VALID_OWNER_KIND.has(ownerKind)) {
        return res.status(400).json({ message: 'ownerKind 는 member 입니다.' });
      }
      // 메시지 V2 는 로그인 회원 전용 (정책)
      if (ownerKind !== 'member') {
        console.log('[403-debug] messages v2 room — only member ownerKind allowed', {
          ownerKindReceived: ownerKind,
          path: 'POST /api/v2/messages/rooms',
        });
        return res.status(403).json({ message: '메시지 서비스는 로그인 회원만 이용할 수 있습니다.' });
      }
      const ownerId = safeStr(req.body?.ownerId, 200);
      if (!ownerId) return res.status(400).json({ message: 'ownerId가 필요합니다.' });
      const ownerName = safeStr(req.body?.ownerName, 80);
      const ownerTradeName = safeStr(req.body?.ownerTradeName, 80);

      let room = await storage.findOpenRoomForOwner(ownerKind, ownerId);
      if (!room) {
        room = createNewRoom({
          ownerKind,
          ownerId,
          ownerName,
          ownerTradeName,
          openerKind: ownerKind,
        });
        await storage.putRoom(room);
      } else {
        // 표시명/상호명 갱신
        if (ownerName) room.ownerName = ownerName;
        if (ownerTradeName) room.ownerTradeName = ownerTradeName;
        await storage.putRoom(room);
      }
      res.json({
        roomId: room.id,
        ownerToken: room.ownerToken,
        status: room.status,
        ownerName: room.ownerName,
      });
    } catch (e) {
      console.error('[messages-v2] POST /rooms', e);
      res.status(500).json({ message: '방 생성에 실패했습니다.' });
    }
  });

  /* GET /rooms/:id — 오너 또는 관리자 */
  app.get('/api/v2/messages/rooms/:id', async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.status(404).json({ message: '방을 찾을 수 없습니다.' });

      const adminToken = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();
      const auth = String(req.headers.authorization || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const xh = String(req.headers['x-ilkkun-admin'] || req.headers['x-ilkkun-admin-token'] || '').trim();
      const isAdmin = !adminToken || bearer === adminToken || xh === adminToken;

      const ownerId = safeStr(req.query?.ownerId, 200);
      const ownerToken = safeStr(req.query?.ownerToken, 200);
      const ownerOk = room.ownerId === ownerId && room.ownerToken && room.ownerToken === ownerToken;

      if (!isAdmin && !ownerOk) return res.status(401).json({ message: '권한이 없습니다.' });

      // 읽음 표시
      const updated = { ...room };
      if (isAdmin) updated.adminLastReadAt = nowIso();
      else if (ownerOk) updated.ownerLastReadAt = nowIso();
      if (updated.adminLastReadAt !== room.adminLastReadAt || updated.ownerLastReadAt !== room.ownerLastReadAt) {
        try {
          await storage.putRoom(updated);
        } catch (readMarkErr) {
          console.warn('[messages-v2] read mark putRoom failed', readMarkErr?.message || readMarkErr);
        }
      }

      res.set('Cache-Control', 'no-store');
      res.json({
        room: await ownerSummary(updated, registrationApi, true),
        messages: updated.messages,
        typing: typingSnap(updated),
      });
    } catch (e) {
      console.error('[messages-v2] GET /rooms/:id', e);
      res.status(500).json({ message: '방 조회에 실패했습니다.' });
    }
  });

  /* POST /rooms/:id/owner-messages — 오너 전송 */
  app.post('/api/v2/messages/rooms/:id/owner-messages', async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.status(404).json({ message: '방을 찾을 수 없습니다.' });
      if (!ownerAuth(room, req.body)) return res.status(401).json({ message: '권한이 없습니다.' });
      if (room.status !== 'open') return res.status(409).json({ message: '종료된 채팅방입니다. 새 방을 만들어 주세요.' });

      const text = clampMessage(req.body?.text);
      const imageDataUrl = clampImage(req.body?.imageDataUrl);
      if (!text && !imageDataUrl) return res.status(400).json({ message: '내용이 필요합니다.' });

      const senderName = safeStr(req.body?.senderName, 80) || room.ownerName;
      const msg = {
        id: newId('m'),
        senderKind: 'owner',
        senderName,
        text,
        imageDataUrl,
        timestamp: nowIso(),
      };
      appendMessage(room, msg);
      await storage.putRoom(room);
      try {
        emitMessagesV2Update(room, msg, 'messages_v2.owner-messages');
      } catch (emitErr) {
        console.warn('[messages-v2] SSE emit failed (owner-messages)', emitErr?.message || emitErr);
      }
      res.json({ ok: true, message: msg });
    } catch (e) {
      console.error('[messages-v2] POST owner-messages', e);
      res.status(500).json({ message: '전송에 실패했습니다.' });
    }
  });

  /* POST /rooms/:id/typing — 입력 중 표시 (오너 또는 관리자) */
  app.post('/api/v2/messages/rooms/:id/typing', async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.status(404).json({ message: '방을 찾을 수 없습니다.' });
      if (room.status !== 'open') return res.status(409).json({ message: '종료된 채팅방입니다.' });

      const adminToken = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();
      const bearer = String(req.headers.authorization || '').startsWith('Bearer ')
        ? String(req.headers.authorization).slice(7).trim()
        : '';
      const xh = String(req.headers['x-ilkkun-admin'] || req.headers['x-ilkkun-admin-token'] || '').trim();
      const isAdmin = !adminToken || bearer === adminToken || xh === adminToken;

      const activeRaw = req.body?.active;
      const active =
        !(activeRaw === false || activeRaw === 'false' || activeRaw === '0');

      let next = { ...room };
      if (isAdmin) {
        next.adminTypingUntil = active ? typingExpiryIso(true) : null;
      } else if (ownerAuth(room, req.body)) {
        next.ownerTypingUntil = active ? typingExpiryIso(true) : null;
      } else {
        return res.status(401).json({ message: '권한이 없습니다.' });
      }
      await storage.putRoom(next);
      res.set('Cache-Control', 'no-store');
      res.json({ ok: true });
    } catch (e) {
      console.error('[messages-v2] POST typing', e);
      res.status(500).json({ message: '입력 상태 전송에 실패했습니다.' });
    }
  });

  /* POST /rooms/:id/leave — 오너 방나가기 (회원 UI 에서 제거, DB 는 PC 관리자 조회용 보관) */
  app.post('/api/v2/messages/rooms/:id/leave', async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.json({ ok: true });
      if (room.ownerLeftAt) return res.json({ ok: true });
      if (!ownerAuth(room, req.body)) return res.status(401).json({ message: '권한이 없습니다.' });
      const empty = !Array.isArray(room.messages) || room.messages.length === 0;
      if (empty) {
        await storage.deleteRoom(room.id);
      } else {
        const ts = nowIso();
        const next = {
          ...room,
          status: 'closed',
          closedAt: ts,
          closeReason: 'owner_left',
          ownerLeftAt: ts,
          ownerToken: null,
          ownerTypingUntil: null,
          updatedAt: ts,
        };
        await storage.putRoom(next);
        emitMessagesV2Update(next, null, 'messages_v2.owner-left');
      }
      res.json({ ok: true });
    } catch (e) {
      console.error('[messages-v2] POST leave', e);
      res.status(500).json({ message: '방나가기에 실패했습니다.' });
    }
  });

  /* GET /rooms — 관리자 전체 목록 */
  app.get('/api/v2/messages/rooms', requireAdminApi, async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
      const offset = Math.max(parseInt(req.query.offset) || 0, 0);
      const rooms = await storage.getAllRooms();
      rooms.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      const pagedRooms = rooms.slice(offset, offset + limit);
      const items = await Promise.all(pagedRooms.map((r) => ownerSummary(r, registrationApi)));
      res.set('Cache-Control', 'no-store');
      res.json({ items, total: rooms.length, limit, offset });
    } catch (e) {
      console.error('[messages-v2] GET /rooms admin', e);
      res.status(500).json({ message: '목록을 불러오지 못했습니다.' });
    }
  });

  /* GET /summary — 관리자: 폴링용 미읽음 합계 */
  app.get('/api/v2/messages/summary', requireAdminApi, async (_req, res) => {
    try {
      const rooms = await storage.getAllRooms();
      let unread = 0;
      let openCount = 0;
      let lastUpdatedAt = '';
      for (const r of rooms) {
        if (r.status === 'open') openCount += 1;
        unread += countUnread(r, 'admin');
        if (!lastUpdatedAt || (r.updatedAt && r.updatedAt > lastUpdatedAt)) lastUpdatedAt = r.updatedAt || lastUpdatedAt;
      }
      res.set('Cache-Control', 'no-store');
      res.json({ unread, openCount, total: rooms.length, lastUpdatedAt });
    } catch (e) {
      console.error('[messages-v2] GET /summary', e);
      res.status(500).json({ message: '요약을 불러오지 못했습니다.' });
    }
  });

  /* POST /rooms/:id/admin-messages — 관리자 전송 */
  app.post('/api/v2/messages/rooms/:id/admin-messages', requireAdminApi, async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.status(404).json({ message: '방을 찾을 수 없습니다.' });
      if (room.status !== 'open') return res.status(409).json({ message: '종료된 채팅방입니다.' });
      if (room.ownerKind === 'guest') {
        console.log('[403-debug] messages v2 admin reply — guest room is inbox-only', {
          roomId: id,
          roomOwnerKind: room.ownerKind,
          path: 'POST /api/v2/messages/rooms/:id/admin-messages',
        });
        return res.status(403).json({ message: '비회원 문의방에는 답장을 보낼 수 없습니다. (수신 전용)' });
      }
      const text = clampMessage(req.body?.text);
      const imageDataUrl = clampImage(req.body?.imageDataUrl);
      if (!text && !imageDataUrl) return res.status(400).json({ message: '내용이 필요합니다.' });
      const senderName = safeStr(req.body?.senderName, 80) || ADMIN_DISPLAY_NAME;
      const msg = {
        id: newId('m'),
        senderKind: 'admin',
        senderName,
        text,
        imageDataUrl,
        timestamp: nowIso(),
      };
      appendMessage(room, msg);
      await storage.putRoom(room);
      try {
        emitMessagesV2Update(room, msg, 'messages_v2.admin-messages');
      } catch (emitErr) {
        console.warn('[messages-v2] SSE emit failed (admin-messages)', emitErr?.message || emitErr);
      }
      if (room.ownerKind === 'member' && room.ownerId) {
        notifyChatPushAsync([String(room.ownerId)], {
          roomId: String(room.id || ''),
          messageId: String(msg.id || ''),
          source: 'messages_v2.admin',
          channel: 'admin',
        });
      }
      res.json({ ok: true, message: msg });
    } catch (e) {
      console.error('[messages-v2] POST admin-messages', e);
      res.status(500).json({ message: '전송에 실패했습니다.' });
    }
  });

  /* POST /rooms/:id/close — 관리자: 방 종료 */
  app.post('/api/v2/messages/rooms/:id/close', requireAdminApi, async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.status(404).json({ message: '방을 찾을 수 없습니다.' });
      if (room.status === 'closed') return res.json({ ok: true, room: await ownerSummary(room, registrationApi) });
      const farewell = clampMessage(req.body?.farewell);
      let farewellMsg = null;
      if (farewell) {
        farewellMsg = {
          id: newId('m'),
          senderKind: 'admin',
          senderName: safeStr(req.body?.senderName, 80) || ADMIN_DISPLAY_NAME,
          text: farewell,
          timestamp: nowIso(),
        };
        appendMessage(room, farewellMsg);
      }
      room.status = 'closed';
      room.closedAt = nowIso();
      room.updatedAt = room.closedAt;
      await storage.putRoom(room);
      if (farewellMsg) {
        emitMessagesV2Update(room, farewellMsg, 'messages_v2.close');
        if (room.ownerKind === 'member' && room.ownerId) {
          notifyChatPushAsync([String(room.ownerId)], {
            roomId: String(room.id || ''),
            messageId: String(farewellMsg.id || ''),
            source: 'messages_v2.close',
            channel: 'admin',
          });
        }
      } else {
        emitMessagesV2Update(room, null, 'messages_v2.close');
      }
      res.json({ ok: true, room: await ownerSummary(room, registrationApi) });
    } catch (e) {
      console.error('[messages-v2] POST close', e);
      res.status(500).json({ message: '종료에 실패했습니다.' });
    }
  });

  /* DELETE /rooms/:id — 관리자: 방 삭제 (없으면 idempotent ok) */
  app.delete('/api/v2/messages/rooms/:id', requireAdminApi, async (req, res) => {
    try {
      const id = safeStr(req.params.id, 120);
      const room = await getRoomResolved(id);
      if (!room) return res.json({ ok: true });
      await storage.deleteRoom(room.id);
      res.json({ ok: true });
    } catch (e) {
      console.error('[messages-v2] DELETE room', e);
      res.status(500).json({ message: '삭제에 실패했습니다.' });
    }
  });

  /* POST /admin-start — 관리자: 회원 대상 새 방 */
  app.post('/api/v2/messages/admin-start', requireAdminApi, async (req, res) => {
    try {
      const memberId = safeStr(req.body?.memberId, 200);
      if (!memberId) return res.status(400).json({ message: 'memberId가 필요합니다.' });
      const memberName = safeStr(req.body?.memberName, 80) || '회원';
      const tradeName = safeStr(req.body?.tradeName, 80);
      let room = await storage.findOpenRoomForOwner('member', memberId);
      if (!room) {
        room = createNewRoom({
          ownerKind: 'member',
          ownerId: memberId,
          ownerName: memberName,
          ownerTradeName: tradeName,
          openerKind: 'admin',
        });
        await storage.putRoom(room);
      }
      res.json({ roomId: room.id, room: await ownerSummary(room, registrationApi) });
    } catch (e) {
      console.error('[messages-v2] POST admin-start', e);
      res.status(500).json({ message: '방 생성에 실패했습니다.' });
    }
  });

  /* GET /members/search?q= — 관리자: 회원/상호명/전화 검색 (승인된 회원) */
  app.get('/api/v2/messages/members/search', requireAdminApi, async (req, res) => {
    try {
      const q = safeStr(req.query?.q, 80).toLowerCase();
      if (!q) return res.json({ items: [] });
      let all = [];
      try {
        if (registrationApi?.listApprovedMembersFlat) {
          all = await registrationApi.listApprovedMembersFlat();
        }
      } catch (e) {
        console.warn('[messages-v2] member search read', e);
      }
      const items = (Array.isArray(all) ? all : [])
        .filter((m) => m && m.memberId)
        .filter((m) => {
          const hay = `${m.name || ''} ${m.tradeName || ''} ${m.phone || ''}`.toLowerCase();
          return hay.includes(q);
        })
        .slice(0, 30);
      res.set('Cache-Control', 'no-store');
      res.json({ items });
    } catch (e) {
      console.error('[messages-v2] GET members/search', e);
      res.status(500).json({ message: '회원 검색에 실패했습니다.' });
    }
  });

  return { storage };
}
