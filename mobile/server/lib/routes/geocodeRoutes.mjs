import express from 'express';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { resolveGeocodeCoords } from '../geocode/addressGeocodeCache.mjs';
import { readNaverGeocodeCredentials } from '../geocode/naverGeocodeServer.mjs';
import { isGeocodeDevMockEnabled } from '../geocode/devMockGeocode.mjs';
import { normalizeAddressForGeocode, isGeocodableAddressNormalized } from '../geocode/addressGeocodeNormalize.mjs';

const router = express.Router();

function readAddressFromRequest(req) {
  const fromQuery = String(req.query?.address || req.query?.q || '').trim();
  if (fromQuery) return fromQuery;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  return String(body.address || body.query || '').trim();
}

async function handleGeocode(req, res) {
  const address = readAddressFromRequest(req);
  if (!address) {
    return res.status(400).json({ message: 'address required' });
  }
  const normalized = normalizeAddressForGeocode(address);
  if (!normalized || !isGeocodableAddressNormalized(address)) {
    return res.status(400).json({ message: 'address empty or not geocodable after normalization', fallback: 'client-sdk' });
  }
  if (!isRemoteConfigPostgres()) {
    return res.status(503).json({
      message: 'PostgreSQL(ILKKUN_DATABASE_URL) required for geocode cache',
      fallback: 'client-sdk',
    });
  }
  if (!readNaverGeocodeCredentials() && !isGeocodeDevMockEnabled()) {
    return res.status(503).json({
      message: 'NAVER_MAP_NCP_CLIENT_ID/NAVER_MAP_NCP_CLIENT_SECRET not configured (or set GEOCODE_DEV_MOCK=1 for local test)',
      fallback: 'client-sdk',
    });
  }

  try {
    const pool = getRemoteConfigPool();
    const result = await resolveGeocodeCoords(pool, address);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.json({
      lat: result.lat,
      lng: result.lng,
      cached: result.cached,
      verified: !result.mock,
      mock: Boolean(result.mock),
      query: result.query,
      normalized,
    });
  } catch (e) {
    console.error('[GET /api/geocode]', e);
    return res.status(502).json({
      message: e instanceof Error ? e.message : 'Geocode failed',
      fallback: 'client-sdk',
    });
  }
}

router.get('/geocode', wrapAsyncRoute(handleGeocode));
router.post('/geocode', express.json(), wrapAsyncRoute(handleGeocode));

export default router;
