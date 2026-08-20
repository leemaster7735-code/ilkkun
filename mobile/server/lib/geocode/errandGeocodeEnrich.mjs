import { isErrandCategoryRow } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { jobToMenuKey } from '../jobToMenuKey.mjs';
import { resolveGeocodeCoords } from './addressGeocodeCache.mjs';
import { readNaverGeocodeCredentials } from './naverGeocodeServer.mjs';
import { shouldPreferFreshGeocodeForAddress } from './addressGeocodeNormalize.mjs';

/**
 * 지오코딩은 도로명(행정구역 포함)만 — 상세(호수·층)는 Naver 오탐 유발.
 * @param {string | undefined} road
 */
function buildErrandGeocodeLine(road) {
  return String(road || '')
    .replace(/^\[\d{4,5}\]\s*/, '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {Record<string, unknown>} job
 * @param {string} latKey
 * @param {string} lngKey
 */
function hasValidCoords(job, latKey, lngKey) {
  const lat = Number(job[latKey]);
  const lng = Number(job[lngKey]);
  return Number.isFinite(lat) && Number.isFinite(lng);
}

/**
 * 심부름 등록·수정 시 출발/도착 좌표가 없으면 address_cache → Naver REST 로 채웁니다.
 * 배차 엔진(`errandDispatchEngine`)은 이후 DB job body 좌표만 읽습니다.
 *
 * @param {Record<string, unknown>} job
 * @returns {Promise<Record<string, unknown>>}
 */
export async function enrichErrandJobGeocode(job) {
  if (!job || typeof job !== 'object') return job;
  if (job.isMatchHistory === true) return job;
  if (jobToMenuKey(job) !== 'errand' && !isErrandCategoryRow(job)) return job;
  /** Naver REST 키 없어도 address_cache 조회는 시도 — 키 없을 때 early return 하면 DB 좌표 보강·배차가 영구 스킵됨 */
  if (!isRemoteConfigPostgres()) return job;

  const pool = getRemoteConfigPool();
  if (!pool) return job;

  const hasNaverCreds = !!readNaverGeocodeCredentials();

  /** @type {Record<string, unknown>} */
  const out = { ...job };
  let changed = false;

  const depLine = buildErrandGeocodeLine(out.errandDepartureGeocodeLine || out.errandDepartureRoad);
  const depNeedsFresh =
    !!depLine &&
    (!hasValidCoords(out, 'errandDepartureLat', 'errandDepartureLng') ||
      shouldPreferFreshGeocodeForAddress(depLine));
  if (depNeedsFresh) {
    try {
      const r = await resolveGeocodeCoords(pool, depLine);
      out.errandDepartureLat = r.lat;
      out.errandDepartureLng = r.lng;
      changed = true;
    } catch (e) {
      console.warn('[errand-geocode] departure failed', {
        id: out.id,
        line: depLine.slice(0, 80),
        hasNaverCreds,
        error: e?.message || e,
      });
    }
  }

  const destLine = buildErrandGeocodeLine(out.errandDestinationGeocodeLine || out.errandDestinationRoad);
  const destNeedsFresh =
    !!destLine &&
    (!hasValidCoords(out, 'errandDestinationLat', 'errandDestinationLng') ||
      shouldPreferFreshGeocodeForAddress(destLine));
  if (destNeedsFresh) {
    try {
      const r = await resolveGeocodeCoords(pool, destLine);
      out.errandDestinationLat = r.lat;
      out.errandDestinationLng = r.lng;
      changed = true;
    } catch (e) {
      console.warn('[errand-geocode] destination failed', {
        id: out.id,
        line: destLine.slice(0, 80),
        hasNaverCreds,
        error: e?.message || e,
      });
    }
  }

  if (hasValidCoords(out, 'errandDepartureLat', 'errandDepartureLng')) {
    if (!hasValidCoords(out, 'latitude', 'longitude')) {
      out.latitude = Number(out.errandDepartureLat);
      out.longitude = Number(out.errandDepartureLng);
      changed = true;
    }
  }

  const depOk = hasValidCoords(out, 'errandDepartureLat', 'errandDepartureLng');
  if (changed || depNeedsFresh || destNeedsFresh) {
    console.log('[errand-geocode] result', {
      id: out.id,
      changed,
      depOk,
      depLat: depOk ? Number(out.errandDepartureLat) : null,
      depLng: depOk ? Number(out.errandDepartureLng) : null,
      hasNaverCreds,
    });
  }

  return changed ? out : job;
}
