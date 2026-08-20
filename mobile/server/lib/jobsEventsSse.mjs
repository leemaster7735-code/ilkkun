/**
 * 구인·매칭 목록 실시간 push — SSE (Express, Redis pub/sub 팬아웃).
 * 클라이언트: EventSource `/api/jobs/events/stream`
 * 다중 Node 워커 환경에서도 모든 클라이언트로 이벤트를 브로드캐스트하기 위해
 * Redis pub/sub 채널(`jobs:sse:broadcast`)을 사용합니다.
 *
 * 배차 제안 등 개인 이벤트는 `targetLoginIds` 로 해당 기사 SSE만 수신합니다.
 */
import { getSharedRedisClient } from './redisShared.mjs';

const SSE_BROADCAST_CHANNEL = 'jobs:sse:broadcast';

/**
 * @typedef {{ menus: Set<string> | null, loginId: string | null }} SseClientMeta
 */

/** @type {Map<import('express').Response, SseClientMeta>} */
const jobsSseClients = new Map();

/** @type {import('redis').RedisClientType | null} */
let ssePubClient = null;
let sseSubClient = null;
let sseSubInitPromise = null;

/**
 * SSE 브로드캐스트용 Redis pub client (lazy).
 */
async function getSsePubClient() {
  if (ssePubClient) return ssePubClient;
  const redis = await getSharedRedisClient();
  if (!redis || typeof redis.duplicate !== 'function') return null;
  ssePubClient = redis.duplicate();
  ssePubClient.on('error', (err) => {
    console.warn('[sse-pub]', err?.message || err);
  });
  await ssePubClient.connect();
  return ssePubClient;
}

/**
 * @param {unknown} raw
 * @returns {string[] | null}
 */
function normalizeTargetLoginIds(raw) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const ids = [
    ...new Set(raw.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)),
  ];
  return ids.length ? ids : null;
}

/**
 * 다중 워커 팬아웃: Redis pub.
 */
async function publishSseEvent(name, payload, targetMenu, targetLoginIds) {
  try {
    const client = await getSsePubClient();
    if (!client) return;
    await client.publish(
      SSE_BROADCAST_CHANNEL,
      JSON.stringify({
        name,
        payload,
        targetMenu,
        targetLoginIds: targetLoginIds || null,
        ts: Date.now(),
      }),
    );
  } catch (e) {
    console.warn('[sse-pub] publish failed', e?.message || e);
  }
}

/**
 * 수신된 Redis 메시지를 로컬 클라이언트에 전달.
 * @param {string} name
 * @param {Record<string, unknown>} payload
 * @param {string | null} targetMenu
 * @param {string[] | null} [targetLoginIds]
 */
function deliverToLocalClients(name, payload, targetMenu, targetLoginIds = null) {
  const targets = normalizeTargetLoginIds(targetLoginIds);
  const msg = JSON.stringify({
    name: String(name || 'jobs_list_refresh'),
    payload: payload && typeof payload === 'object' ? payload : {},
    ts: Date.now(),
  });
  const line = `data: ${msg}\n\n`;
  let delivered = 0;
  for (const [res, meta] of jobsSseClients) {
    const menus = meta?.menus ?? null;
    const loginId = meta?.loginId ? String(meta.loginId).toLowerCase() : null;
    if (targetMenu && menus && !menus.has(targetMenu)) continue;
    if (targets) {
      /** login 미등록 연결은 타깃 이벤트를 받지 않음(보안·부하) */
      if (!loginId || !targets.includes(loginId)) continue;
    }
    try {
      res.write(line);
      delivered++;
    } catch {
      jobsSseClients.delete(res);
    }
  }
  if (delivered > 0 || jobsSseClients.size > 0) {
    console.info(
      `[sse:deliver] name=${name} targetMenu=${targetMenu || 'all'} targets=${targets ? targets.length : 'all'} delivered=${delivered}/${jobsSseClients.size}`,
    );
  }
}

/**
 * 워커 기동 시 Redis sub 구독 — 다른 워커가 발행한 이벤트를 로컬 클라이언트에 전달.
 */
export async function initSseBroadcastSubscriber() {
  if (sseSubInitPromise) return sseSubInitPromise;
  sseSubInitPromise = (async () => {
    const redis = await getSharedRedisClient();
    if (!redis || typeof redis.duplicate !== 'function') return;
    try {
      sseSubClient = redis.duplicate();
      sseSubClient.on('error', (err) => {
        console.warn('[sse-sub]', err?.message || err);
      });
      await sseSubClient.connect();
      await sseSubClient.subscribe(SSE_BROADCAST_CHANNEL, (message) => {
        try {
          const parsed = JSON.parse(String(message || ''));
          if (parsed?.name) {
            deliverToLocalClients(
              parsed.name,
              parsed.payload || {},
              parsed.targetMenu || null,
              parsed.targetLoginIds || null,
            );
          }
        } catch (err) {
          console.warn('[sse-sub] parse', err?.message || err);
        }
      });
      console.info('[sse-sub] subscribed', SSE_BROADCAST_CHANNEL);
    } catch (e) {
      console.warn('[sse-sub] subscribe failed', e?.message || e);
      sseSubClient = null;
    }
  })();
  return sseSubInitPromise;
}

export async function disconnectSseBroadcast() {
  const p = ssePubClient;
  const s = sseSubClient;
  ssePubClient = null;
  sseSubClient = null;
  sseSubInitPromise = null;
  await Promise.all([
    p && typeof p.quit === 'function' ? p.quit().catch(() => {}) : Promise.resolve(),
    s && typeof s.quit === 'function' ? s.quit().catch(() => {}) : Promise.resolve(),
  ]);
}

/**
 * @param {string} name
 * @param {Record<string, unknown>} [payload]
 * @param {string | null} [targetMenu]
 * @param {string[] | null} [targetLoginIds]
 */
export function broadcastJobsEvent(name, payload = {}, targetMenu = null, targetLoginIds = null) {
  const targets = normalizeTargetLoginIds(targetLoginIds);
  // 1) 로컬 클라이언트에 즉시 전달
  deliverToLocalClients(name, payload, targetMenu, targets);
  // 2) 다른 워커의 클라이언트로 Redis 팬아웃 (비동기, 실패 무시)
  void publishSseEvent(name, payload, targetMenu, targets);
}

/**
 * @param {string} [reason]
 * @param {Record<string, unknown>} [extra]
 */
export function broadcastJobsListRefresh(reason, extra = {}, targetMenu = null) {
  const clientCount = jobsSseClients.size;
  console.info(
    `[sse:broadcast] reason=${reason || 'job.change'} menu=${targetMenu || 'all'} localClients=${clientCount}`,
    extra?.jobId ? `jobId=${extra.jobId}` : '',
    extra?.action ? `action=${extra.action}` : '',
  );
  broadcastJobsEvent(
    'jobs_list_refresh',
    {
      reason: reason || 'job.change',
      ...extra,
    },
    targetMenu,
  );
}

/** 매칭내역 행 단위 push — 등록자·신청자 UI 즉시 반영 */
export function broadcastRecruitMhSync(detail = {}) {
  broadcastJobsEvent('recruit_mh_sync', detail && typeof detail === 'object' ? detail : {});
}

/** 거래·매칭 채팅 — roomKey 단위 메시지 push */
export function broadcastTradeChatUpdate(roomKey, extra = {}) {
  broadcastJobsEvent('trade_chat_update', {
    roomKey: String(roomKey || '').trim(),
    ...extra,
  });
}

/** 운영관리자 상담(messages_v2) — roomId·ownerId 단위 메시지 push */
export function broadcastMessagesV2Update(extra = {}) {
  broadcastJobsEvent('messages_v2_update', extra && typeof extra === 'object' ? extra : {});
}

/** 광고 배너(광고관리메인·페이지 슬롯) 변경 — 모바일 즉시 재조회 */
export function broadcastBannersUpdate(extra = {}) {
  broadcastJobsEvent('banners_update', extra && typeof extra === 'object' ? extra : {});
}

/**
 * @param {import('express').Express} app
 * @param {(req: import('express').Request, res: import('express').Response) => void} applyCorsOriginHeaders
 */
export function registerJobsEventsStreamRoute(app, applyCorsOriginHeaders) {
  app.get('/api/jobs/events/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    applyCorsOriginHeaders(req, res);
    res.flushHeaders?.();

    /**
     * SSE 소켓은 절대 idle-timeout 으로 끊기면 안 된다.
     * - setTimeout(0): Node 기본 소켓 idle 타임아웃 해제
     * - setKeepAlive: TCP keepalive 로 NAT(모바일 캐리어) 가 idle 로 끊는 것 방지
     * - setNoDelay: 하트비트·이벤트 즉시 전송(Nagle 지연 제거)
     * 이게 없으면 클라이언트가 주기적으로 재연결되어 "DB 연결 됐다 안됐다" 처럼 보임.
     */
    try {
      req.socket.setTimeout(0);
      req.socket.setNoDelay(true);
      req.socket.setKeepAlive(true, 5000);
      res.setTimeout?.(0);
    } catch {
      /* ignore */
    }

    const raw = String(req.query?.menu || '').trim();
    const menus = raw ? new Set(raw.split(',').map((s) => s.trim().toLowerCase())) : null;
    const loginId = String(req.query?.login || req.query?.loginId || '')
      .trim()
      .toLowerCase() || null;
    jobsSseClients.set(res, { menus, loginId });

    /** 즉시 스트림 시작 — 프록시 버퍼 플러시 + 클라 onopen 빠르게 */
    try {
      res.write(`retry: 3000\n`);
      res.write(`: connected ${Date.now()}\n\n`);
    } catch {
      /* ignore */
    }

    /** 하트비트 5s — 프록시·NAT idle drop 방지 + 다른 기기 빠른 반영 */
    const ping = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(ping);
        jobsSseClients.delete(res);
      }
    }, 5000);

    const cleanup = () => {
      clearInterval(ping);
      jobsSseClients.delete(res);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  });
}
