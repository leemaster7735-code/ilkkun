/**
 * 심부름 매칭내역 — mobile_jobs_errand_match 전용 upsert (정규화 컬럼 포함).
 */
import { getRemoteConfigPool } from '../dbUtils.mjs';
import {
  errandMatchGeoColumnsReady,
  projectErrandMatchColumns,
} from './errandMatchGeoColumns.mjs';

const TABLE = 'mobile_jobs_errand_match';

/**
 * @param {string} id
 * @param {Record<string, unknown>} body
 */
export async function upsertErrandMatch(id, body) {
  const sid = String(id || '').trim();
  if (!sid) throw new Error('[errandMatchWrite] id 없음');
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[errandMatchWrite] PostgreSQL pool 없음');
  const row = body && typeof body === 'object' ? { ...body, id: sid, isMatchHistory: true } : { id: sid, isMatchHistory: true };
  const bodyJson = JSON.stringify(row);

  if (await errandMatchGeoColumnsReady(pool)) {
    const g = projectErrandMatchColumns(row);
    await pool.query(
      `INSERT INTO ${TABLE} (
         id, body, updated_at,
         origin_id, requester_login_id, poster_login_id,
         status_enum, errand_status,
         dep_lat, dep_lng, dest_lat, dest_lng,
         listing_deadline_at, hide_from_match_list,
         dep_geom, dest_geom
       ) VALUES (
         $1, $2::jsonb, now(),
         $3, $4, $5,
         $6, $7,
         $8, $9, $10, $11,
         $12, $13,
         CASE WHEN $8::float8 IS NOT NULL AND $9::float8 IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($9::float8, $8::float8), 4326)::geography
           ELSE NULL END,
         CASE WHEN $10::float8 IS NOT NULL AND $11::float8 IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($11::float8, $10::float8), 4326)::geography
           ELSE NULL END
       )
       ON CONFLICT (id) DO UPDATE SET
         body = EXCLUDED.body,
         updated_at = now(),
         origin_id = EXCLUDED.origin_id,
         requester_login_id = EXCLUDED.requester_login_id,
         poster_login_id = EXCLUDED.poster_login_id,
         status_enum = EXCLUDED.status_enum,
         errand_status = EXCLUDED.errand_status,
         dep_lat = EXCLUDED.dep_lat,
         dep_lng = EXCLUDED.dep_lng,
         dest_lat = EXCLUDED.dest_lat,
         dest_lng = EXCLUDED.dest_lng,
         listing_deadline_at = EXCLUDED.listing_deadline_at,
         hide_from_match_list = EXCLUDED.hide_from_match_list,
         dep_geom = EXCLUDED.dep_geom,
         dest_geom = EXCLUDED.dest_geom`,
      [
        sid,
        bodyJson,
        g.originId,
        g.requesterLoginId,
        g.posterLoginId,
        g.statusEnum,
        g.errandStatus,
        g.depLat,
        g.depLng,
        g.destLat,
        g.destLng,
        g.listingDeadlineAt,
        g.hideFromMatchList,
      ],
    );
    return row;
  }

  await pool.query(
    `INSERT INTO ${TABLE} (id, body, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET
       body = EXCLUDED.body,
       updated_at = GREATEST(${TABLE}.updated_at, EXCLUDED.updated_at)`,
    [sid, bodyJson],
  );
  return row;
}
