/**
 * GPS 근처 재배차 listing 스로틀 — Redis SET NX EX, 없으면 프로세스 메모리.
 */

import { getSharedRedisClient } from '../redisShared.mjs';
import { ERRAND_REDISPATCH_THROTTLE_MS } from './errandDispatchConstants.mjs';

/** @type {Map<string, number>} */
const memoryAtByListing = new Map();

/**
 * @param {string} listingId
 * @param {number} [ttlMs]
 * @returns {Promise<boolean>} true = 지금 재배차 허용
 */
export async function tryAcquireRedispatchSlot(listingId, ttlMs = ERRAND_REDISPATCH_THROTTLE_MS) {
  const id = String(listingId || '').trim();
  if (!id) return false;
  const ttlSec = Math.max(5, Math.ceil((Number(ttlMs) || ERRAND_REDISPATCH_THROTTLE_MS) / 1000));
  const key = `errand:redispatch:${id}`;

  try {
    const redis = await getSharedRedisClient();
    if (redis && typeof redis.set === 'function') {
      const ok = await redis.set(key, String(Date.now()), { NX: true, EX: ttlSec });
      return ok === 'OK' || ok === true;
    }
  } catch (e) {
    console.warn(
      '[errand-redispatch] redis throttle failed, memory fallback',
      e instanceof Error ? e.message : e,
    );
  }

  const now = Date.now();
  const last = memoryAtByListing.get(id) || 0;
  if (now - last < (Number(ttlMs) || ERRAND_REDISPATCH_THROTTLE_MS)) return false;
  memoryAtByListing.set(id, now);
  if (memoryAtByListing.size > 500) {
    for (const [k, at] of memoryAtByListing) {
      if (now - at > (Number(ttlMs) || ERRAND_REDISPATCH_THROTTLE_MS) * 10) {
        memoryAtByListing.delete(k);
      }
    }
  }
  return true;
}

/** @type {Map<string, number>} */
const locationPostAtByLogin = new Map();

/**
 * 기사 GPS POST rate limit
 * @param {string} loginId
 * @param {number} minIntervalMs
 * @returns {boolean} true = 허용
 */
export function tryAcquireDriverLocationSlot(loginId, minIntervalMs) {
  const login = String(loginId || '').trim().toLowerCase();
  if (!login) return false;
  const minMs = Math.max(5_000, Number(minIntervalMs) || 15_000);
  const now = Date.now();
  const last = locationPostAtByLogin.get(login) || 0;
  if (now - last < minMs) return false;
  locationPostAtByLogin.set(login, now);
  if (locationPostAtByLogin.size > 2000) {
    for (const [k, at] of locationPostAtByLogin) {
      if (now - at > minMs * 20) locationPostAtByLogin.delete(k);
    }
  }
  return true;
}
