/**
 * 심부름 목록 마감 경과 → status 미체결 (공개 목록 GET 시 fire-and-forget upsert).
 */
import {
  canExpireErrandListingToUnfilled,
  ERRAND_LISTING_UNFILLED_ERRAND_STATUS,
  ERRAND_LISTING_UNFILLED_STATUS,
} from '../../../services/errand/errandListingDeadline.mjs';

/**
 * @param {Record<string, unknown>[]} rows
 * @param {{
 *   upsertJobToPostgres?: (job: Record<string, unknown>, opts?: { menuKey?: string }) => Promise<unknown>;
 *   nowMs?: number;
 * }} deps
 * @returns {Promise<number>} upsert 시도 건수
 */
export async function expireErrandListingsPastDeadline(rows, deps = {}) {
  const upsert = deps.upsertJobToPostgres;
  if (typeof upsert !== 'function' || !Array.isArray(rows) || !rows.length) return 0;
  const nowMs = Number.isFinite(deps.nowMs) ? deps.nowMs : Date.now();
  let n = 0;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    if (!canExpireErrandListingToUnfilled(row, nowMs)) continue;
    const next = {
      ...row,
      status: ERRAND_LISTING_UNFILLED_STATUS,
      errandStatus: ERRAND_LISTING_UNFILLED_ERRAND_STATUS,
      errandListingExpiredAt: nowMs,
      updatedAt: new Date(nowMs).toISOString(),
    };
    try {
      await upsert(next, { menuKey: 'errand' });
      Object.assign(row, {
        status: ERRAND_LISTING_UNFILLED_STATUS,
        errandStatus: ERRAND_LISTING_UNFILLED_ERRAND_STATUS,
        errandListingExpiredAt: nowMs,
        updatedAt: next.updatedAt,
      });
      n += 1;
    } catch (e) {
      console.warn('[errand-expire] upsert failed', {
        id: row.id,
        error: e?.message || e,
      });
    }
  }
  return n;
}
