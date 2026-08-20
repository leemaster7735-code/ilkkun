/**
 * Ticket 4 — jobs:list sig/body 동시 DEL + Redis Pub/Sub (다중 Node).
 */
import { jobsListSigRedisKey, jobsListBodyRedisKey } from '../../services/jobs/jobsListCacheKeys.mjs';
import {
  jobToMenuKey,
  matchMenuKeyForOriginMenuKey,
  isMatchMenuKey,
  MOBILE_JOB_MATCH_MENU_KEYS,
} from './jobToMenuKey.mjs';
import { getSharedRedisClient, isJobsListCacheEnabled } from './redisShared.mjs';
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';
import { broadcastJobsListRefresh } from './jobsEventsSse.mjs';

export const JOBS_CACHE_INVALIDATE_CHANNEL = 'jobs:cache:invalidate';

const COMPOUND_MENU_KEYS = new Set(['daily', 'alba']);

/**
 * @param {string} menuKey
 * @param {string} wantType posting | seeker | _full
 * @param {Array<{menuKey: string, wantType: string}>} out
 */
function pushScope(menuKey, wantType, out) {
  const mk = String(menuKey || '').trim() || 'recruit';
  let wt = String(wantType || '').trim();
  if (wt !== 'seeker' && wt !== '_full') wt = 'posting';
  const key = `${mk}\0${wt}`;
  if (!out._seen) out._seen = new Set();
  if (out._seen.has(key)) return;
  out._seen.add(key);
  out.push({ menuKey: mk, wantType: wt });
}

/**
 * @param {Record<string, unknown> | null | undefined} job
 * @param {'CUD' | 'MATCH'} [eventType]
 * @returns {Array<{ menuKey: string, wantType: string }>}
 */
export function resolveFanout(job, eventType = 'CUD') {
  /** @type {Array<{ menuKey: string, wantType: string }> & { _seen?: Set<string> }} */
  const targets = [];

  const addMatchFull = (mk) => pushScope(mk || 'match', '_full', targets);
  const addRecruitSeekerPair = () => {
    pushScope('recruit', 'posting', targets);
    pushScope('guin', 'posting', targets);
    pushScope('search', 'seeker', targets);
    pushScope('gujik', 'seeker', targets);
  };

  if (eventType === 'MATCH') {
    const mhKey = job ? jobToMenuKey({ ...job, isMatchHistory: true }) : 'match';
    addMatchFull(mhKey);
    if (job && isErrandCategoryRow(job)) {
      pushScope('errand', 'posting', targets);
    } else {
      addRecruitSeekerPair();
    }
    delete targets._seen;
    return targets;
  }

  if (!job || typeof job !== 'object') {
    addMatchFull('match');
    addRecruitSeekerPair();
    delete targets._seen;
    return targets;
  }

  const menuKey = jobToMenuKey(job);
  if (job.isMatchHistory === true || String(menuKey).endsWith('_match') || menuKey === 'match') {
    addMatchFull(menuKey);
  } else if (COMPOUND_MENU_KEYS.has(menuKey)) {
    /** 일당·아르바이트 목록 API는 posting+seeker 통합(`_full`) 캐시 키 사용 */
    pushScope(menuKey, '_full', targets);
  } else {
    const wt = String(job.type || '') === 'seeker' ? 'seeker' : 'posting';
    pushScope(menuKey, wt, targets);
  }

  if (!isMatchMenuKey(menuKey)) {
    addMatchFull(matchMenuKeyForOriginMenuKey(menuKey));
  }

  if (COMPOUND_MENU_KEYS.has(menuKey)) {
    addRecruitSeekerPair();
  }

  if (menuKey === 'errand') {
    pushScope('errand', 'posting', targets);
  }

  delete targets._seen;
  return targets;
}

/**
 * @param {Array<{ menuKey: string, wantType: string }>} scopes
 * @returns {string[]}
 */
export function redisKeysForScopes(scopes) {
  const keys = [];
  for (const { menuKey, wantType } of scopes) {
    keys.push(jobsListSigRedisKey(menuKey, wantType));
    keys.push(jobsListBodyRedisKey(menuKey, wantType));
  }
  return keys;
}

export function isJobsListInvalidateEnabled() {
  if (!isJobsListCacheEnabled()) return false;
  return String(process.env.JOBS_LIST_CACHE_INVALIDATE || '1').trim() !== '0';
}

function isDeleteLikeReason(reason) {
  const r = String(reason || '');
  /** 매칭 취소는 원글 구인중 복귀 — 등록 삭제(ilkkun_job_removed) 와 구분 */
  if (/match[-.]cancel/i.test(r)) return false;
  return r.includes('delete') || r.includes('purge') || r.includes('cancel');
}

/**
 * SSE payload — 삭제·취소 시 jobId·menuKey·originId·action 을 항상 채움(캐시 스킵 경로 포함).
 * @param {Record<string, unknown> | null | undefined} job
 * @param {'CUD' | 'MATCH'} eventType
 * @param {string} reason
 * @param {{ cacheSkipped?: boolean }} [opts]
 */
function buildJobsRefreshExtra(job, eventType, reason, opts = {}) {
  const isDeleteLike = isDeleteLikeReason(reason);
  const menuKey = job && typeof job === 'object' ? jobToMenuKey(job) : undefined;
  const jobId = job?.id != null ? String(job.id) : undefined;
  const originId =
    job && typeof job === 'object'
      ? job.isMatchHistory === true
        ? String(job.matchOriginId || '').trim() || undefined
        : jobId
      : undefined;
  return {
    eventType,
    jobId,
    menuKey,
    originId,
    action: isDeleteLike ? 'delete' : 'refresh',
    ...(opts.cacheSkipped ? { cacheSkipped: true } : {}),
  };
}

/**
 * @param {Record<string, unknown> | null | undefined} job
 * @param {'CUD' | 'MATCH'} [eventType]
 * @param {{ reason?: string }} [opts]
 */
export async function invalidateJobsCache(job, eventType = 'CUD', opts = {}) {
  const reason = opts.reason || `job.${eventType.toLowerCase()}`;

  if (!isJobsListInvalidateEnabled()) {
    const extra = buildJobsRefreshExtra(job, eventType, reason, { cacheSkipped: true });
    broadcastJobsListRefresh(reason, extra, extra.menuKey || null);
    return { skipped: true, keys: [] };
  }

  const redis = await getSharedRedisClient();
  if (!redis) {
    const extra = buildJobsRefreshExtra(job, eventType, reason, { cacheSkipped: true });
    broadcastJobsListRefresh(reason, extra, extra.menuKey || null);
    return { skipped: true, keys: [] };
  }

  try {
    const scopes = resolveFanout(job, eventType);
    const keys = redisKeysForScopes(scopes);
    if (keys.length === 0) return { skipped: true, keys: [] };

    const multi = redis.multi();
    for (const k of keys) {
      multi.del(k);
    }
    await multi.exec();
    console.info(`[jobs-cache-invalidate] Redis DEL ${keys.length} keys`, keys.slice(0, 4).join(', '));

    const payload = {
      v: 1,
      op: 'invalidate',
      keys,
      reason,
      at: new Date().toISOString(),
    };
    await redis.publish(JOBS_CACHE_INVALIDATE_CHANNEL, JSON.stringify(payload));
    console.info(`[jobs-cache-invalidate] Redis published ${JOBS_CACHE_INVALIDATE_CHANNEL} reason=${reason}`);

    for (const { menuKey } of scopes) {
      const extra = buildJobsRefreshExtra(job, eventType, payload.reason);
      console.info(`[jobs-cache-invalidate] broadcast menuKey=${menuKey} reason=${payload.reason}`);
      broadcastJobsListRefresh(payload.reason, { ...extra, menuKey }, menuKey);
    }

    return { skipped: false, keys, scopes };
  } catch (e) {
    console.warn('[jobs-cache-invalidate] error', e?.message || e);
    const extra = buildJobsRefreshExtra(job, eventType, reason, { cacheSkipped: true });
    broadcastJobsListRefresh(reason, extra, extra.menuKey || null);
    return { skipped: true, keys: [], error: e };
  }
}

/** 대량 purge — 알려진 Phase 0 스코프 전부 sig+body DEL */
export async function invalidateAllJobsListCacheScopes() {
  const scopes = [
    { menuKey: 'recruit', wantType: 'posting' },
    { menuKey: 'guin', wantType: 'posting' },
    { menuKey: 'search', wantType: 'seeker' },
    { menuKey: 'gujik', wantType: 'seeker' },
    ...MOBILE_JOB_MATCH_MENU_KEYS.map((menuKey) => ({ menuKey, wantType: '_full' })),
    { menuKey: 'match', wantType: '_full' },
    { menuKey: 'errand', wantType: 'posting' },
    { menuKey: 'daily', wantType: '_full' },
    { menuKey: 'alba', wantType: '_full' },
    { menuKey: 'storeTransfer', wantType: 'posting' },
    { menuKey: 'store', wantType: 'posting' },
    { menuKey: 'closeout', wantType: 'posting' },
    { menuKey: 'auction', wantType: 'posting' },
  ];
  const broadcastAll = () => {
    for (const { menuKey } of scopes) {
      broadcastJobsListRefresh('job.purge_all', { eventType: 'CUD', menuKey, action: 'refresh' }, menuKey);
    }
  };
  if (!isJobsListInvalidateEnabled()) {
    broadcastAll();
    return;
  }
  const redis = await getSharedRedisClient();
  if (!redis) {
    broadcastAll();
    return;
  }
  const keys = redisKeysForScopes(scopes);
  const multi = redis.multi();
  for (const k of keys) multi.del(k);
  await multi.exec();
  await redis.publish(
    JOBS_CACHE_INVALIDATE_CHANNEL,
    JSON.stringify({
      v: 1,
      op: 'invalidate',
      keys,
      reason: 'job.purge_all',
      at: new Date().toISOString(),
    }),
  );
  for (const { menuKey } of scopes) {
    broadcastJobsListRefresh('job.purge_all', { eventType: 'CUD', menuKey }, menuKey);
  }
}
