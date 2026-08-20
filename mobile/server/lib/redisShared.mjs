/**
 * ILKKUN_REDIS_URL / REDIS_URL 공용 클라이언트 (신고 RL · jobs list sig 캐시).
 */

/** @type {import('redis').RedisClientType | null | undefined} */
let redisCached;
/** @type {Promise<void> | undefined} */
let redisInitPromise;

export function redisConnectionUrl() {
  return String(process.env.ILKKUN_REDIS_URL || process.env.REDIS_URL || '').trim();
}

export function isJobsListCacheEnabled() {
  return String(process.env.JOBS_LIST_CACHE_ENABLED || '1').trim() !== '0';
}

export async function getSharedRedisClient() {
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
          console.warn('[redis-shared]', err?.message || err);
        });
        await client.connect();
        redisCached = client;
      } catch (e) {
        console.warn('[redis-shared] connect failed:', e?.message || e);
        redisCached = null;
      }
    })();
  }
  await redisInitPromise;
  return redisCached;
}

export async function disconnectSharedRedis() {
  const c = redisCached;
  redisCached = null;
  redisInitPromise = undefined;
  if (c && typeof c.quit === 'function') {
    try {
      await c.quit();
    } catch {
      /* ignore */
    }
  }
}
