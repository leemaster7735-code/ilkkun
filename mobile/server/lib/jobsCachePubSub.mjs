/**
 * 다중 Node — jobs:cache:invalidate Pub/Sub 수신 (로컬 hot cache 확장용 훅).
 */
import { getSharedRedisClient } from './redisShared.mjs';
import { JOBS_CACHE_INVALIDATE_CHANNEL } from './jobsCacheInvalidator.mjs';
import { broadcastJobsListRefresh } from './jobsEventsSse.mjs';

/** @type {import('redis').RedisClientType | null} */
let subClient = null;
let subInitPromise;

/** 프로세스 내 선택적 hot cache — Ticket 3+ 확장 시 사용 */
const localHotSig = new Map();

export function clearLocalJobsListHotCache(keys) {
  if (!Array.isArray(keys)) return;
  for (const k of keys) {
    localHotSig.delete(k);
  }
}

/**
 * 서버 기동 시 1회 호출 (Redis URL 있을 때만).
 */
export function initJobsCachePubSubListener() {
  if (subInitPromise) return subInitPromise;
  subInitPromise = (async () => {
    const redis = await getSharedRedisClient();
    if (!redis || typeof redis.duplicate !== 'function') return;

    try {
      subClient = redis.duplicate();
      subClient.on('error', (err) => {
        console.warn('[jobs-cache-pubsub]', err?.message || err);
      });
      await subClient.connect();
      await subClient.subscribe(JOBS_CACHE_INVALIDATE_CHANNEL, (message) => {
        try {
          const payload = JSON.parse(String(message || ''));
          if (payload?.op === 'invalidate' && Array.isArray(payload.keys)) {
            clearLocalJobsListHotCache(payload.keys);
            broadcastJobsListRefresh(payload.reason || 'job.change', { keys: payload.keys });
            if (String(process.env.JOBS_LIST_CACHE_DEBUG || '').trim() === '1') {
              console.info(
                `[jobs-cache-pubsub] recv ${payload.reason || 'invalidate'} keys=${payload.keys.length}`,
              );
            }
          }
        } catch (err) {
          console.warn('[jobs-cache-pubsub] parse', err?.message || err);
        }
      });
      console.info('[jobs-cache-pubsub] subscribed', JOBS_CACHE_INVALIDATE_CHANNEL);
    } catch (e) {
      console.warn('[jobs-cache-pubsub] subscribe failed', e?.message || e);
      subClient = null;
    }
  })();
  return subInitPromise;
}

export async function disconnectJobsCachePubSub() {
  const c = subClient;
  subClient = null;
  subInitPromise = undefined;
  if (c && typeof c.quit === 'function') {
    try {
      await c.quit();
    } catch {
      /* ignore */
    }
  }
}
