/**
 * PC 관리자 로그인 2FA OTP — cluster 워커 간 공유 (Redis 우선, 없으면 프로세스 메모리).
 */
import { getSharedRedisClient } from './redisShared.mjs';

const REDIS_KEY_PREFIX = 'pc-admin-2fa:';

/** @type {Map<string, { exp: number; code: string; loginIdLower: string; session: object }>} */
const memoryStore = new Map();

function ttlSeconds(ttlMs) {
  return Math.max(1, Math.ceil(Number(ttlMs) / 1000));
}

/**
 * @param {string} challengeId
 * @param {{ exp: number; code: string; loginIdLower: string; session: object }} payload
 * @param {number} ttlMs
 */
export async function setPcAdminLogin2faChallenge(challengeId, payload, ttlMs) {
  const id = String(challengeId || '').trim();
  if (!id) return;
  const redis = await getSharedRedisClient();
  if (redis) {
    await redis.set(`${REDIS_KEY_PREFIX}${id}`, JSON.stringify(payload), { EX: ttlSeconds(ttlMs) });
    return;
  }
  memoryStore.set(id, payload);
}

/**
 * @param {string} challengeId
 * @returns {Promise<{ exp: number; code: string; loginIdLower: string; session: object } | null>}
 */
export async function getPcAdminLogin2faChallenge(challengeId) {
  const id = String(challengeId || '').trim();
  if (!id) return null;
  const redis = await getSharedRedisClient();
  if (redis) {
    const raw = await redis.get(`${REDIS_KEY_PREFIX}${id}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return memoryStore.get(id) ?? null;
}

/** @param {string} challengeId */
export async function deletePcAdminLogin2faChallenge(challengeId) {
  const id = String(challengeId || '').trim();
  if (!id) return;
  const redis = await getSharedRedisClient();
  if (redis) {
    await redis.del(`${REDIS_KEY_PREFIX}${id}`);
    return;
  }
  memoryStore.delete(id);
}
