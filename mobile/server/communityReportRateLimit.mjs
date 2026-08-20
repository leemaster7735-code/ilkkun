/**
 * 커뮤니티 신고 — 회원별 분당 횟수 제한
 * ILKKUN_REDIS_URL 또는 REDIS_URL 이 있으면 Redis(sorted set 슬라이딩 윈도우), 없거나 실패 시 프로세스 메모리 Map.
 */
import crypto from 'crypto';

const WINDOW_MS = 60000;

function maxPerMinuteFromEnv() {
  return Math.min(60, Math.max(5, Number(process.env.ILKKUN_COMMUNITY_REPORT_MAX_PER_MIN || 15)));
}

const memoryBuckets = new Map(); // loginId -> timestamps[]

/** @type {unknown} Redis 클라이언트 또는 null(미사용·실패), undefined = 미초기화 */
let redisCached;
let redisInitPromise;

function redisConnectionUrl() {
  return String(process.env.ILKKUN_REDIS_URL || process.env.REDIS_URL || '').trim();
}

async function getRedisClient() {
  if (redisCached !== undefined) return redisCached;
  const url = redisConnectionUrl();
  if (!url) {
    redisCached = null;
    return null;
  }
  if (!redisInitPromise) {
    redisInitPromise = (async () => {
      try {
        const { createClient } = await import('redis');
        const client = createClient({
          url,
          socket: { connectTimeout: 4000 },
        });
        client.on('error', (err) => {
          console.warn('[community-report-rl][redis]', err?.message || err);
        });
        await client.connect();
        redisCached = client;
      } catch (e) {
        console.warn('[community-report-rl] Redis 연결 실패, 메모리 제한 사용:', e?.message || e);
        redisCached = null;
      }
    })();
  }
  await redisInitPromise;
  return redisCached;
}

async function consumeRedisSlot(loginIdLower, maxPerMin, now) {
  const client = await getRedisClient();
  if (!client) return null;

  const key = `ilkkun:community:report:rl:${loginIdLower}`;
  const minScore = now - WINDOW_MS;
  const member = `${now}:${crypto.randomUUID()}`;

  await client.zRemRangeByScore(key, '-inf', minScore);
  const n = await client.zCard(key);
  if (n >= maxPerMin) {
    return { ok: false, message: '신고 접수가 너무 잦습니다. 잠시 후 다시 시도해 주세요.' };
  }
  await client.zAdd(key, { score: now, value: member });
  await client.expire(key, Math.ceil(WINDOW_MS / 1000) + 15);
  return { ok: true };
}

function consumeMemorySlot(loginIdLower, maxPerMin, now) {
  const arr = (memoryBuckets.get(loginIdLower) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= maxPerMin) {
    return { ok: false, message: '신고 접수가 너무 잦습니다. 잠시 후 다시 시도해 주세요.' };
  }
  arr.push(now);
  memoryBuckets.set(loginIdLower, arr);
  return { ok: true };
}

/**
 * 신고 1건 슬롯 소비(허용 시 ok). Redis 우선, 오류·미설정 시 메모리.
 * @param {string} loginId
 */
export async function consumeCommunityReportRateSlot(loginId) {
  const lid = String(loginId || '').trim().toLowerCase();
  if (!lid) return { ok: false, message: '로그인이 필요합니다.' };

  const maxPerMin = maxPerMinuteFromEnv();
  const now = Date.now();

  try {
    const redisOut = await consumeRedisSlot(lid, maxPerMin, now);
    if (redisOut) return redisOut;
  } catch (e) {
    console.warn('[community-report-rl] Redis 처리 오류, 메모리로 재시도:', e?.message || e);
  }

  return consumeMemorySlot(lid, maxPerMin, now);
}

let disconnectDone = false;

/** 프로세스 종료(systemctl·SIGTERM 등) 시 Redis 연결 정리 — 미연결·메모리만 사용 시 무연산 */
export async function disconnectCommunityReportRedis() {
  if (disconnectDone) return;
  disconnectDone = true;
  try {
    if (redisInitPromise) {
      await redisInitPromise.catch(() => {});
    }
  } catch {
    /* ignore */
  }
  const c = redisCached;
  if (!c || typeof c.quit !== 'function') return;
  try {
    await c.quit();
  } catch (e) {
    console.warn('[community-report-rl] Redis quit 실패, disconnect 시도:', e?.message || e);
    try {
      if (typeof c.disconnect === 'function') await c.disconnect();
    } catch {
      /* ignore */
    }
  }
}
