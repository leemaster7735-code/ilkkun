/**
 * errand_dispatch_offers — 서버 주도 AI 제안(웨이브)
 */

import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import {
  ERRAND_DISPATCH_OFFER_STATUS,
  ERRAND_DISPATCH_OFFER_WAVE_SIZE,
  ERRAND_DISPATCH_REJECT_COOLDOWN_MS,
} from './errandDispatchConstants.mjs';
import { queryErrandJobRowWithGeo } from './errandJobsGeoColumns.mjs';

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandDispatchOffersReady(pool = getRemoteConfigPool()) {
  if (!pool) return false;
  try {
    const { rows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'errand_dispatch_offers'
       ) AS ready`,
    );
    return rows[0]?.ready === true;
  } catch {
    return false;
  }
}

/**
 * 만료된 offered → expired
 * @param {import('pg').Pool | import('pg').PoolClient} db
 * @param {string} [listingId]
 */
export async function expireStaleOffers(db, listingId) {
  const id = String(listingId || '').trim();
  if (id) {
    await db.query(
      `UPDATE errand_dispatch_offers
       SET status = $2, responded_at = COALESCE(responded_at, now())
       WHERE errand_listing_id = $1
         AND status = $3
         AND expires_at <= now()`,
      [id, ERRAND_DISPATCH_OFFER_STATUS.EXPIRED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
    );
    return;
  }
  await db.query(
    `UPDATE errand_dispatch_offers
     SET status = $1, responded_at = COALESCE(responded_at, now())
     WHERE status = $2
       AND expires_at <= now()`,
    [ERRAND_DISPATCH_OFFER_STATUS.EXPIRED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
}

/**
 * 엔진 재실행 시 이전 제안을 무효화
 * @param {import('pg').PoolClient} client
 * @param {string} listingId
 */
export async function supersedeOpenOffersForListing(client, listingId) {
  const id = String(listingId || '').trim();
  if (!id) return;
  await client.query(
    `UPDATE errand_dispatch_offers
     SET status = $2, responded_at = COALESCE(responded_at, now())
     WHERE errand_listing_id = $1
       AND status = $3`,
    [id, ERRAND_DISPATCH_OFFER_STATUS.SUPERSEDED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
}

/**
 * @param {import('pg').Pool | import('pg').PoolClient} db
 * @param {string} listingId
 */
export async function listingHasAcceptedDispatch(db, listingId) {
  const id = String(listingId || '').trim();
  if (!id) return false;
  try {
    const { rows } = await db.query(
      `SELECT 1 FROM errand_dispatch_acceptances
       WHERE errand_listing_id = $1 AND status = 'accepted'
       LIMIT 1`,
      [id],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * @param {import('pg').Pool | import('pg').PoolClient} db
 * @param {string} listingId
 */
export async function countActiveOfferedForListing(db, listingId) {
  const id = String(listingId || '').trim();
  if (!id) return 0;
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS n
     FROM errand_dispatch_offers
     WHERE errand_listing_id = $1
       AND status = $2
       AND expires_at > now()`,
    [id, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
  return Number(rows[0]?.n) || 0;
}

/**
 * 아직 제안하지 않은 후보를 점수순으로 waveSize 명 선택 후 INSERT
 * @param {{
 *   runId: number,
 *   listingId: string,
 *   candidates: Array<{ driverLoginId: string, score: number }>,
 *   timeoutSec: number,
 *   waveSize?: number,
 * }} input
 */
export async function createOfferWave(input) {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, reason: 'no_pg_pool', offers: [] };
  if (!(await errandDispatchOffersReady(pool))) {
    return { ok: false, reason: 'offers_schema_not_ready', offers: [] };
  }

  const listingId = String(input.listingId || '').trim();
  const runId = Number(input.runId);
  const timeoutSec = Math.max(10, Math.min(180, Number(input.timeoutSec) || 30));
  const waveSize = Math.min(
    10,
    Math.max(1, Number(input.waveSize) || ERRAND_DISPATCH_OFFER_WAVE_SIZE),
  );
  if (!listingId || !Number.isFinite(runId)) {
    return { ok: false, reason: 'invalid_input', offers: [] };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireStaleOffers(client, listingId);

    if (await listingHasAcceptedDispatch(client, listingId)) {
      await client.query('COMMIT');
      return { ok: true, skipped: true, reason: 'already_accepted', offers: [], wave: 0 };
    }

    const active = await countActiveOfferedForListing(client, listingId);
    if (active > 0) {
      await client.query('COMMIT');
      return { ok: true, skipped: true, reason: 'wave_still_active', offers: [], wave: 0 };
    }

    const { rows: waveRows } = await client.query(
      `SELECT COALESCE(MAX(wave), 0)::int AS max_wave
       FROM errand_dispatch_offers
       WHERE run_id = $1 AND errand_listing_id = $2`,
      [runId, listingId],
    );
    const nextWave = (Number(waveRows[0]?.max_wave) || 0) + 1;

    /**
     * 재배차 시 run_id 가 재사용된다(listing UNIQUE).
     * superseded 는 재제안 가능.
     * 거절·무시(TTL expired)·활성 offered/accepted 는 쿨다운/상태 제외
     * (클라이언트 ERRAND_AI_REJECT_REDISPATCH_MS 와 동일 창).
     */
    const rejectCooldownMs = Math.max(1_000, Number(ERRAND_DISPATCH_REJECT_COOLDOWN_MS) || 120_000);
    const { rows: used } = await client.query(
      `SELECT LOWER(driver_login_id) AS driver_login_id
       FROM errand_dispatch_offers
       WHERE run_id = $1
         AND errand_listing_id = $2
         AND (
           status IN ($3, $4)
           OR (
             status IN ($5, $6)
             AND COALESCE(responded_at, offered_at, expires_at) > now() - ($7::bigint * interval '1 millisecond')
           )
         )`,
      [
        runId,
        listingId,
        ERRAND_DISPATCH_OFFER_STATUS.OFFERED,
        ERRAND_DISPATCH_OFFER_STATUS.ACCEPTED,
        ERRAND_DISPATCH_OFFER_STATUS.REJECTED,
        ERRAND_DISPATCH_OFFER_STATUS.EXPIRED,
        rejectCooldownMs,
      ],
    );
    const usedSet = new Set(used.map((r) => String(r.driver_login_id || '').toLowerCase()).filter(Boolean));

    const sorted = [...(input.candidates || [])]
      .map((c) => ({
        driverLoginId: String(c.driverLoginId || '').trim().toLowerCase(),
        score: Number(c.score) || 0,
      }))
      .filter((c) => c.driverLoginId && !usedSet.has(c.driverLoginId))
      .sort((a, b) => b.score - a.score)
      .slice(0, waveSize);

    if (!sorted.length) {
      await client.query('COMMIT');
      return { ok: true, skipped: true, reason: 'no_more_candidates', offers: [], wave: nextWave };
    }

    const offers = [];
    for (const c of sorted) {
      const ins = await client.query(
        `INSERT INTO errand_dispatch_offers
           (run_id, errand_listing_id, driver_login_id, wave, status, score, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() + ($7::int * interval '1 second'))
         RETURNING id, run_id, errand_listing_id, driver_login_id, wave, status, score,
                   offered_at, expires_at`,
        [
          runId,
          listingId,
          c.driverLoginId,
          nextWave,
          ERRAND_DISPATCH_OFFER_STATUS.OFFERED,
          c.score,
          timeoutSec,
        ],
      );
      if (ins.rows[0]) offers.push(ins.rows[0]);
    }

    await client.query('COMMIT');
    return { ok: true, wave: nextWave, offers, timeoutSec };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

/**
 * @param {string} driverLoginId
 */
export async function getActiveOfferForDriver(driverLoginId) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  if (!(await errandDispatchOffersReady(pool))) return null;
  const login = String(driverLoginId || '').trim().toLowerCase();
  if (!login) return null;

  await expireStaleOffers(pool);

  const { rows } = await pool.query(
    `SELECT id, run_id, errand_listing_id, driver_login_id, wave, status, score,
            offered_at, expires_at, meta
     FROM errand_dispatch_offers
     WHERE LOWER(driver_login_id) = $1
       AND status = $2
       AND expires_at > now()
     ORDER BY expires_at ASC
     LIMIT 1`,
    [login, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
  return rows[0] || null;
}

/**
 * @param {{ listingId?: string, offerId?: number|string, driverLoginId: string }} input
 */
export async function rejectOfferForDriver(input) {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, status: 503, message: 'DB 연결이 필요합니다.' };
  if (!(await errandDispatchOffersReady(pool))) {
    return { ok: false, status: 503, message: '배차 제안 스키마(023)가 적용되지 않았습니다.' };
  }

  const login = String(input.driverLoginId || '').trim().toLowerCase();
  const listingId = String(input.listingId || '').trim();
  const offerId = Number(input.offerId);
  if (!login) return { ok: false, status: 401, message: '로그인이 필요합니다.' };

  await expireStaleOffers(pool, listingId || undefined);

  const { rows } = await pool.query(
    Number.isFinite(offerId) && offerId > 0
      ? `UPDATE errand_dispatch_offers
         SET status = $3, responded_at = now()
         WHERE id = $1
           AND LOWER(driver_login_id) = $2
           AND status = $4
           AND expires_at > now()
         RETURNING id, errand_listing_id, run_id, wave`
      : `UPDATE errand_dispatch_offers
         SET status = $3, responded_at = now()
         WHERE errand_listing_id = $1
           AND LOWER(driver_login_id) = $2
           AND status = $4
           AND expires_at > now()
         RETURNING id, errand_listing_id, run_id, wave`,
    Number.isFinite(offerId) && offerId > 0
      ? [offerId, login, ERRAND_DISPATCH_OFFER_STATUS.REJECTED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED]
      : [
          listingId,
          login,
          ERRAND_DISPATCH_OFFER_STATUS.REJECTED,
          ERRAND_DISPATCH_OFFER_STATUS.OFFERED,
        ],
  );

  if (!rows.length) {
    return { ok: false, status: 404, message: '거절할 활성 제안이 없습니다.' };
  }
  return {
    ok: true,
    offer: rows[0],
    listingId: String(rows[0].errand_listing_id || listingId),
    runId: rows[0].run_id,
  };
}

/**
 * 수락 성공 후 — 해당 기사 offer accepted, 나머지 offered → superseded
 * @param {import('pg').PoolClient} client
 */
export async function markOffersAcceptedForListing(client, listingId, driverLoginId) {
  const id = String(listingId || '').trim();
  const login = String(driverLoginId || '').trim().toLowerCase();
  if (!id || !login) return;

  await client.query(
    `UPDATE errand_dispatch_offers
     SET status = $3, responded_at = now()
     WHERE errand_listing_id = $1
       AND LOWER(driver_login_id) = $2
       AND status = $4`,
    [id, login, ERRAND_DISPATCH_OFFER_STATUS.ACCEPTED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
  await client.query(
    `UPDATE errand_dispatch_offers
     SET status = $2, responded_at = COALESCE(responded_at, now())
     WHERE errand_listing_id = $1
       AND status = $3`,
    [id, ERRAND_DISPATCH_OFFER_STATUS.SUPERSEDED, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
}

/**
 * 기사가 해당 listing 에 미만료 offered 인지
 * @param {import('pg').PoolClient} client
 */
export async function driverHasActiveOffer(client, listingId, driverLoginId) {
  const id = String(listingId || '').trim();
  const login = String(driverLoginId || '').trim().toLowerCase();
  if (!id || !login) return false;
  await expireStaleOffers(client, id);
  const { rows } = await client.query(
    `SELECT 1 FROM errand_dispatch_offers
     WHERE errand_listing_id = $1
       AND LOWER(driver_login_id) = $2
       AND status = $3
       AND expires_at > now()
     LIMIT 1`,
    [id, login, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
  return rows.length > 0;
}

/**
 * inbox — active offered listingIds (+ 요약)
 * @param {string} driverLoginId
 */
export async function listActiveOffersForDriver(driverLoginId) {
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  if (!(await errandDispatchOffersReady(pool))) return [];
  const login = String(driverLoginId || '').trim().toLowerCase();
  if (!login) return [];

  await expireStaleOffers(pool);

  const { rows } = await pool.query(
    `SELECT id, run_id, errand_listing_id, wave, score, expires_at, offered_at
     FROM errand_dispatch_offers
     WHERE LOWER(driver_login_id) = $1
       AND status = $2
       AND expires_at > now()
     ORDER BY expires_at ASC`,
    [login, ERRAND_DISPATCH_OFFER_STATUS.OFFERED],
  );
  return rows;
}

/**
 * 원글 body 조회 (제안 모달 DTO)
 * @param {string} listingId
 */
export async function fetchErrandListingJob(listingId) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const id = String(listingId || '').trim();
  if (!id) return null;

  try {
    const row = await queryErrandJobRowWithGeo(pool, 'mobile_jobs_errand', id);
    if (row) return jobFromPgRow(row);
  } catch {
    /* try by_menu */
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, body FROM mobile_jobs_by_menu
       WHERE menu_key = 'errand' AND id = $1 LIMIT 1`,
      [id],
    );
    if (rows[0]) {
      return jobFromPgRow(rows[0]);
    }
  } catch {
    /* ignore */
  }
  return null;
}
