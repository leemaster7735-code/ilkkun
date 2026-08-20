import { getRemoteConfigPool } from '../dbUtils.mjs';

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandProposalsSchemaReady(pool = getRemoteConfigPool()) {
  if (!pool) return false;
  try {
    const { rows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'errand_proposals'
       ) AS ready`,
    );
    return rows[0]?.ready === true;
  } catch {
    return false;
  }
}

/**
 * @param {import('pg').PoolClient} client
 * @param {{ listingId: string, driverLoginId: string, priceKrw: number, meta?: object }} input
 */
export async function upsertErrandProposal(client, input) {
  const listingId = String(input.listingId || '').trim();
  const driverLoginId = String(input.driverLoginId || '').trim().toLowerCase();
  const priceKrw = Math.round(Number(input.priceKrw));
  if (!listingId || !driverLoginId || !Number.isFinite(priceKrw) || priceKrw <= 0) {
    throw new Error('invalid proposal fields');
  }

  const { rows } = await client.query(
    `INSERT INTO errand_proposals
       (errand_listing_id, driver_login_id, price_krw, status, meta, updated_at)
     VALUES ($1, $2, $3, 'pending', $4::jsonb, now())
     ON CONFLICT (errand_listing_id, driver_login_id) DO UPDATE SET
       price_krw = EXCLUDED.price_krw,
       status = CASE
         WHEN errand_proposals.status = 'accepted' THEN errand_proposals.status
         ELSE 'pending'
       END,
       meta = EXCLUDED.meta,
       updated_at = now()
     RETURNING id, errand_listing_id, driver_login_id, price_krw, status, created_at, updated_at`,
    [listingId, driverLoginId, priceKrw, JSON.stringify(input.meta || {})],
  );
  return rows[0];
}

/**
 * @param {import('pg').PoolClient} client
 * @param {string} listingId
 * @param {string} driverLoginId
 */
export async function getErrandProposalForDriver(client, listingId, driverLoginId) {
  const { rows } = await client.query(
    `SELECT id, errand_listing_id, driver_login_id, price_krw, status, created_at, updated_at
     FROM errand_proposals
     WHERE errand_listing_id = $1 AND driver_login_id = $2
     LIMIT 1`,
    [String(listingId || '').trim(), String(driverLoginId || '').trim().toLowerCase()],
  );
  return rows[0] || null;
}

/**
 * @param {import('pg').PoolClient} client
 * @param {{ listingId: string, driverLoginId: string, finalPriceKrw: number }} input
 */
export async function finalizeErrandProposals(client, input) {
  const listingId = String(input.listingId || '').trim();
  const driverLoginId = String(input.driverLoginId || '').trim().toLowerCase();
  const finalPriceKrw = Math.round(Number(input.finalPriceKrw));

  await client.query(
    `UPDATE errand_proposals
     SET status = 'accepted', price_krw = $3, updated_at = now()
     WHERE errand_listing_id = $1 AND driver_login_id = $2`,
    [listingId, driverLoginId, finalPriceKrw],
  );

  await client.query(
    `UPDATE errand_proposals
     SET status = 'rejected', updated_at = now()
     WHERE errand_listing_id = $1
       AND driver_login_id <> $2
       AND status = 'pending'`,
    [listingId, driverLoginId],
  );
}

/**
 * @param {import('pg').PoolClient} client
 * @param {string} listingId
 */
export async function findAcceptedProposal(client, listingId) {
  const { rows } = await client.query(
    `SELECT driver_login_id, price_krw, updated_at
     FROM errand_proposals
     WHERE errand_listing_id = $1 AND status = 'accepted'
     LIMIT 1`,
    [String(listingId || '').trim()],
  );
  return rows[0] || null;
}

/**
 * @param {import('pg').PoolClient} client
 * @param {{
 *   driverLoginId: string,
 *   errandListingId: string,
 *   destLat: number,
 *   destLng: number,
 *   routeWkt?: string | null,
 * }} trip
 */
export async function upsertActiveTripWithClient(client, trip) {
  const driverLoginId = String(trip.driverLoginId || '').trim().toLowerCase();
  const listingId = String(trip.errandListingId || '').trim();
  const destLat = Number(trip.destLat);
  const destLng = Number(trip.destLng);
  if (!driverLoginId || !listingId || !Number.isFinite(destLat) || !Number.isFinite(destLng)) {
    throw new Error('active trip fields required');
  }
  const routeWkt = trip.routeWkt ? String(trip.routeWkt) : null;

  const { rows } = await client.query(
    `INSERT INTO errand_driver_active_trips
       (driver_login_id, errand_listing_id, dest_lat, dest_lng, dest_geom, route_geom, route_updated_at, status)
     VALUES (
       $1, $2, $3, $4,
       ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography,
       CASE WHEN $5::text IS NOT NULL AND length($5::text) > 0
            THEN ST_GeogFromText($5::text)
            ELSE NULL END,
       CASE WHEN $5::text IS NOT NULL AND length($5::text) > 0 THEN now() ELSE NULL END,
       'in_progress'
     )
     ON CONFLICT (driver_login_id, errand_listing_id) DO UPDATE SET
       dest_lat = EXCLUDED.dest_lat,
       dest_lng = EXCLUDED.dest_lng,
       dest_geom = EXCLUDED.dest_geom,
       route_geom = COALESCE(EXCLUDED.route_geom, errand_driver_active_trips.route_geom),
       route_updated_at = COALESCE(EXCLUDED.route_updated_at, errand_driver_active_trips.route_updated_at),
       status = 'in_progress',
       started_at = COALESCE(errand_driver_active_trips.started_at, now())
     RETURNING id, driver_login_id, errand_listing_id, status, started_at`,
    [driverLoginId, listingId, destLat, destLng, routeWkt],
  );
  return rows[0];
}

/**
 * @param {import('pg').PoolClient} client
 * @param {string} driverLoginId
 */
export async function readDriverLocationWithClient(client, driverLoginId) {
  const id = String(driverLoginId || '').trim().toLowerCase();
  if (!id) return null;
  const { rows } = await client.query(
    `SELECT driver_login_id, lat, lng, is_online, updated_at
     FROM errand_driver_locations
     WHERE driver_login_id = $1`,
    [id],
  );
  return rows[0] || null;
}
