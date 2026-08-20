/**
 * GET /api/store-transfer · /api/store — 부동산 전용 공개 목록. mobile_jobs_store.
 */
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin, normalizeJob } from '../jobUtils.mjs';
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';
import { withGeneratedListingReceiptNo } from '../listingReceiptNo.mjs';
import { upsertJobToPostgres } from '../jobsDbOps.mjs';
import { readStoreJobsList } from './storeDbOps.mjs';
import { filterStorePublicListRows } from './storePublicListFilter.mjs';

function enrichStoreListingReceiptNos(rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const out = [];
  const persistQueue = [];
  for (const row of rows) {
    const { row: next, changed } = withGeneratedListingReceiptNo(row);
    out.push(next);
    if (changed) persistQueue.push(next);
  }
  if (persistQueue.length) {
    void (async () => {
      for (const job of persistQueue) {
        try {
          await upsertJobToPostgres(normalizeJob(job), { menuKey: 'store' });
        } catch (e) {
          console.warn('[GET /api/store] listingReceiptNo backfill failed', job?.id, e?.message || e);
        }
      }
    })();
  }
  return out;
}

export function createHandleStorePublicListGet(deps) {
  const { registrationApi } = deps;

  async function buildStorePublicList() {
    let list = [];
    try {
      list = await readStoreJobsList();
    } catch (readErr) {
      console.error('[GET /api/store] readStoreJobsList failed', readErr);
      list = [];
    }
    let out = filterStorePublicListRows(list);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/store] member join failed', enrichErr?.message || enrichErr);
    }
    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'store_match',
          logTag: 'GET /api/store',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/store] active MH enrich failed', mhErr?.message || mhErr);
    }
    return enrichStoreListingReceiptNos(out);
  }

  return async function handleStorePublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildStorePublicList, {
        wantType: 'posting',
        menuSegment: 'storeTransfer',
      });
      if (cacheHandled) return;
      respondPublicJobsListWithEtag(req, res, await buildStorePublicList());
    } catch (e) {
      console.error('[GET /api/store] fatal', e);
      return res.json([]);
    }
  };
}

export const createHandleStoreTransferPublicListGet = createHandleStorePublicListGet;
