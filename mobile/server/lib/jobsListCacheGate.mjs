/**
 * Ticket 2 + 3 — GET 목록 sig/body Redis 게이트 (304·unchanged·ETag·If-None-Match).
 */
import { computeListSigV1 } from '../../services/jobs/listSigV1.mjs';
import {
  normalizeJobsListWantType,
  resolveJobsListCacheScopeFromRoute,
  resolveJobsListCacheScopeFromWantType,
  jobsListSigRedisKey,
  jobsListBodyRedisKey,
} from '../../services/jobs/jobsListCacheKeys.mjs';
import { getSharedRedisClient, isJobsListCacheEnabled } from './redisShared.mjs';
import { prepareJobsListForPublicCache } from './jobsBodyPipeline.mjs';
import {
  parseListConditionals,
  listSigMatchesCondition,
  setListSigAndEtag,
  finishListUnchanged,
} from './jobsListEtag.mjs';

const SIG_TTL_SEC = Math.max(1, Number(process.env.JOBS_LIST_SIG_TTL_SEC || 2) || 2);
const BODY_TTL_SEC = Math.max(SIG_TTL_SEC, Number(process.env.JOBS_LIST_BODY_TTL_SEC || 3) || 3);

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {(typeFilter: string) => Promise<object[]>} buildPublicJobsList
 * @param {{ wantType?: string, menuSegment?: 'guin'|'auction'|'errand'|'match' }} [routeOpts]
 * @returns {Promise<boolean>} true = 응답 완료
 */
export async function handleJobsListGetWithCache(req, res, buildPublicJobsList, routeOpts = {}) {
  if (!isJobsListCacheEnabled()) return false;

  const cond = parseListConditionals(req);
  const hasConditional = !!(cond.ifSig || cond.ifNoneMatch.length);
  const routeWant = routeOpts.wantType !== undefined ? String(routeOpts.wantType || '').trim() : '';
  const menuSegment = routeOpts.menuSegment;
  const queryWant = normalizeJobsListWantType(req.query?.type);
  const scope = menuSegment
    ? resolveJobsListCacheScopeFromRoute(menuSegment, routeWant || req.query?.type)
    : resolveJobsListCacheScopeFromWantType(queryWant);
  const { menuKey, wantType: wt } = scope;
  const sigKey = jobsListSigRedisKey(menuKey, wt);
  const bodyKey = jobsListBodyRedisKey(menuKey, wt);
  const typeFilter =
    routeWant ||
    (queryWant === '_full' ? '' : queryWant === 'seeker' ? 'seeker' : queryWant === 'posting' ? 'posting' : '');

  try {
    const redis = await getSharedRedisClient();

    if (hasConditional && redis) {
      const cachedSig = await redis.get(sigKey);
      if (cachedSig && listSigMatchesCondition(cachedSig, cond)) {
        res.set('X-Cache-Hit', 'SIG_HIT');
        return finishListUnchanged(res, cachedSig);
      }
    }

    if (redis) {
      const [bodyRaw, cachedSig] = await Promise.all([redis.get(bodyKey), redis.get(sigKey)]);
      if (bodyRaw && cachedSig) {
        if (hasConditional && listSigMatchesCondition(cachedSig, cond)) {
          res.set('X-Cache-Hit', 'SIG_HIT');
          return finishListUnchanged(res, cachedSig);
        }
        if (!hasConditional) {
          const payload = JSON.parse(bodyRaw);
          setListSigAndEtag(res, cachedSig);
          res.set('X-Cache-Hit', 'BODY_HIT');
          if (String(process.env.JOBS_LIST_CACHE_DEBUG || '').trim() === '1') {
            console.info('[jobs-list-cache] BODY_HIT', bodyKey, Array.isArray(payload) ? payload.length : 0);
          }
          res.status(200).json(payload);
          return true;
        }
      }
    }

    const enriched = await buildPublicJobsList(typeFilter);
    const publicRows = prepareJobsListForPublicCache(enriched);
    const newSig = computeListSigV1(publicRows);

    if (redis) {
      const multi = redis.multi();
      multi.set(sigKey, newSig, { EX: SIG_TTL_SEC });
      multi.set(bodyKey, JSON.stringify(publicRows), { EX: BODY_TTL_SEC });
      await multi.exec();
      if (String(process.env.JOBS_LIST_CACHE_DEBUG || '').trim() === '1') {
        console.info('[jobs-list-cache] WRITE_THROUGH', sigKey, bodyKey, newSig, publicRows.length);
      }
    }

    if (hasConditional && listSigMatchesCondition(newSig, cond)) {
      res.set('X-Cache-Hit', 'POST_PIPELINE_SIG_MATCH');
      return finishListUnchanged(res, newSig);
    }

    setListSigAndEtag(res, newSig);
    res.set('X-Cache-Hit', 'MISS');
    res.status(200).json(publicRows);
    return true;
  } catch (e) {
    console.warn('[jobs-list-cache-gate]', e?.message || e);
    return false;
  }
}

/**
 * Redis 게이트 미사용·폴백 — ETag·X-List-Sig·조건부 304.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {object[]} payload enrich 완료 목록
 */
export function respondPublicJobsListWithEtag(req, res, payload) {
  const publicRows = prepareJobsListForPublicCache(payload);
  const newSig = computeListSigV1(publicRows);
  const cond = parseListConditionals(req);
  if (listSigMatchesCondition(newSig, cond)) {
    finishListUnchanged(res, newSig);
    return;
  }
  setListSigAndEtag(res, newSig);
  res.status(200).json(publicRows);
}

/** @deprecated use handleJobsListGetWithCache */
export async function tryRespondJobsListSigGate(req, res, deps) {
  const cond = parseListConditionals(req);
  if (!cond.ifSig && !cond.ifNoneMatch.length) return false;
  return handleJobsListGetWithCache(req, res, (typeFilter) => deps.buildPublicJobsList(typeFilter));
}
