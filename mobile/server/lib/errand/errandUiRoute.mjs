/**
 * 심부름·배달 상세 지도용 도로망 좌표 — 서버가 TMAP(또는 OSRM)을 한 번 계산해
 * `uiRouteCoordinates` 로 JSON 에 실어 보낸다. 모바일은 길찾기 API 를 찌르지 않는다.
 */

import { fetchOsrmDrivingRoute } from './errandOsrmRoute.mjs';
import { projectErrandJobGeoColumns } from './errandJobsGeoColumns.mjs';
import { requestRouteJson } from './errandRouteHttp.mjs';

const MAX_POINTS = 80;
const MEM_CACHE_MAX = 240;
const MEM_TTL_MS = 30 * 60 * 1000;
const TMAP_TIMEOUT_MS = 7000;
/** 두 공급자 모두 실패한 좌표쌍 — 이 시간 동안 재호출하지 않는다(외부 API 폭주 방지) */
const FAIL_TTL_MS = 60 * 1000;
const INFLIGHT_MAX = 400;

/** @type {Map<string, { at: number, coordinates: { lat: number, lng: number }[], provider: string, distanceM: number, durationS: number }>} */
const memCache = new Map();
/** 같은 좌표쌍 동시 요청 합류 — 상세 GET N개가 TMAP/OSRM 을 N번 찌르지 않게 한다 */
/** @type {Map<string, Promise<unknown>>} */
const routeInflight = new Map();
/** @type {Map<string, number>} */
const routeFailedAt = new Map();
/** @type {Map<string, Promise<unknown>>} */
const persistInflight = new Map();

/**
 * key 단위 in-flight 합류. 동일 key 요청은 진행 중 Promise 를 공유한다.
 * @template T
 * @param {Map<string, Promise<T>>} store
 * @param {string} key
 * @param {() => Promise<T>} factory
 * @returns {Promise<T>}
 */
function coalesce(store, key, factory) {
  const running = store.get(key);
  if (running) return running;
  if (store.size >= INFLIGHT_MAX) return factory();
  const p = (async () => factory())().finally(() => {
    store.delete(key);
  });
  store.set(key, p);
  return p;
}

function markRouteFailed(key) {
  if (routeFailedAt.size >= INFLIGHT_MAX) routeFailedAt.clear();
  routeFailedAt.set(key, Date.now());
}

function routeRecentlyFailed(key) {
  const at = routeFailedAt.get(key);
  if (!at) return false;
  if (Date.now() - at > FAIL_TTL_MS) {
    routeFailedAt.delete(key);
    return false;
  }
  return true;
}

export function tmapAppKey() {
  return String(process.env.TMAP_APP_KEY || process.env.SK_OPEN_API_APP_KEY || '').trim();
}

/**
 * @param {unknown} raw
 * @returns {{ lat: number, lng: number }[]}
 */
export function parseUiRouteCoordinates(raw) {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const out = [];
  for (const p of raw) {
    if (Array.isArray(p) && p.length >= 2) {
      const a = Number(p[0]);
      const b = Number(p[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        if (Math.abs(a) <= 90 && Math.abs(b) <= 180) out.push({ lat: a, lng: b });
        else if (Math.abs(b) <= 90 && Math.abs(a) <= 180) out.push({ lat: b, lng: a });
      }
      continue;
    }
    if (p && typeof p === 'object') {
      const lat = Number(p.lat ?? p.latitude ?? p.y);
      const lng = Number(p.lng ?? p.lon ?? p.longitude ?? p.x);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        out.push({ lat, lng });
      }
    }
  }
  return out.length >= 2 ? out : [];
}

/**
 * @param {{ lat: number, lng: number }[]} points
 * @param {number} [maxPoints]
 */
export function downsampleLatLngs(points, maxPoints = MAX_POINTS) {
  if (!Array.isArray(points) || points.length <= maxPoints) return points || [];
  const cap = Math.max(2, maxPoints);
  const last = points.length - 1;
  const out = [];
  for (let i = 0; i < cap; i++) {
    const idx = i === cap - 1 ? last : Math.round((i * last) / (cap - 1));
    out.push(points[idx]);
  }
  return out;
}

/**
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 */
/** 심부름 동선은 이륜(퀵) 프로파일. 지문 변경 시 보행·승용 캐시를 버린다. */
export const ERRAND_UI_ROUTE_PROFILE = 'moto';

export function uiRouteFingerprint(lat1, lng1, lat2, lng2) {
  const r = (n) => Number(n).toFixed(5);
  return `${r(lat1)},${r(lng1)}|${r(lat2)},${r(lng2)}|${ERRAND_UI_ROUTE_PROFILE}`;
}

function remember(key, value) {
  if (memCache.size >= MEM_CACHE_MAX) {
    const first = memCache.keys().next().value;
    if (first) memCache.delete(first);
  }
  memCache.set(key, { ...value, at: Date.now() });
}

function recall(key) {
  const hit = memCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > MEM_TTL_MS) {
    memCache.delete(key);
    return null;
  }
  return hit;
}

/**
 * TMAP GeoJSON FeatureCollection → lat/lng 배열
 * @param {unknown} data
 */
export function extractTmapLatLngs(data) {
  const features = data?.features;
  if (!Array.isArray(features)) return [];
  /** @type {{ lat: number, lng: number }[]} */
  const pts = [];
  for (const f of features) {
    const geom = f?.geometry;
    const coords = geom?.coordinates;
    if (!Array.isArray(coords)) continue;
    const type = String(geom?.type || '');
    const rings = type === 'LineString' ? [coords] : type === 'MultiLineString' ? coords : [];
    for (const line of rings) {
      if (!Array.isArray(line)) continue;
      for (const c of line) {
        if (!Array.isArray(c) || c.length < 2) continue;
        const lng = Number(c[0]);
        const lat = Number(c[1]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng });
      }
    }
  }
  return downsampleLatLngs(pts);
}

/**
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @param {string} searchOption
 * @returns {Promise<{ coordinates: { lat: number, lng: number }[], provider: string, distanceM: number, durationS: number } | null>}
 */
async function requestTmapMotoRoute(lat1, lng1, lat2, lng2, searchOption) {
  const appKey = tmapAppKey();
  if (!appKey) return null;
  const url = 'https://apis.openapi.sk.com/tmap/routes?version=1&format=json';
  const body = new URLSearchParams({
    startX: String(lng1),
    startY: String(lat1),
    endX: String(lng2),
    endY: String(lat2),
    reqCoordType: 'WGS84GEO',
    resCoordType: 'WGS84GEO',
    startName: 'origin',
    endName: 'destination',
    searchOption: String(searchOption),
    carType: '7',
  });
  const res = await requestRouteJson({
    url,
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      appKey,
    },
    body: body.toString(),
    timeoutMs: TMAP_TIMEOUT_MS,
  });
  if (!res) {
    console.warn('[errandUiRoute] TMAP request failed (network/timeout)');
    return null;
  }
  if (!res.ok) {
    console.warn('[errandUiRoute] TMAP HTTP', res.status, 'searchOption', searchOption);
    return null;
  }
  const data = res.data;
  const coordinates = extractTmapLatLngs(data);
  if (coordinates.length < 2) return null;
  const props = data?.features?.[0]?.properties || {};
  return {
    coordinates,
    provider: 'tmap-moto',
    distanceM: Number(props.totalDistance) || 0,
    durationS: Number(props.totalTime) || 0,
  };
}

/**
 * 이륜(퀵) 도로망. 보행자 API 사용 금지(횡단보도).
 */
export async function fetchTmapDrivingRoute(lat1, lng1, lat2, lng2) {
  if (!tmapAppKey()) return null;
  try {
    /** 12 = 이륜차도로우선 */
    const motoFirst = await requestTmapMotoRoute(lat1, lng1, lat2, lng2, '12');
    if (motoFirst) return motoFirst;
    /** 키/옵션 미지원 시 이륜 차종만 유지한 채 교통최적 */
    return await requestTmapMotoRoute(lat1, lng1, lat2, lng2, '0');
  } catch (e) {
    console.warn('[errandUiRoute] TMAP failed', e?.message || e);
    return null;
  }
}

/**
 * TMAP 우선, 실패 시 OSRM. 클라이언트는 호출하지 않음.
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 */
export async function fetchDrivingRouteForUi(lat1, lng1, lat2, lng2) {
  const key = uiRouteFingerprint(lat1, lng1, lat2, lng2);
  const cached = recall(key);
  if (cached) {
    return {
      coordinates: cached.coordinates,
      provider: cached.provider,
      distanceM: cached.distanceM,
      durationS: cached.durationS,
    };
  }
  if (routeRecentlyFailed(key)) return null;

  return coalesce(routeInflight, key, async () => {
    const again = recall(key);
    if (again) {
      return {
        coordinates: again.coordinates,
        provider: again.provider,
        distanceM: again.distanceM,
        durationS: again.durationS,
      };
    }

    const tmap = await fetchTmapDrivingRoute(lat1, lng1, lat2, lng2);
    if (tmap) {
      remember(key, tmap);
      return tmap;
    }

    const osrm = await fetchOsrmDrivingRoute(lat1, lng1, lat2, lng2);
    if (!osrm) {
      markRouteFailed(key);
      return null;
    }
    const coordinates = downsampleLatLngs(
      osrm.coordinates.map(([lat, lng]) => ({ lat, lng })),
    );
    const packed = {
      coordinates,
      provider: 'osrm-driving',
      distanceM: osrm.distanceM,
      durationS: osrm.durationS,
    };
    remember(key, packed);
    return packed;
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * listing/MH JSON 에 `uiRouteCoordinates` 부착. 대기 한도를 넘으면 원본을 바로 반환하고
 * 계산은 백그라운드에서 이어 가 다음 GET 에 쓴다.
 *
 * @param {Record<string, unknown> | null | undefined} job
 * @param {{ persist?: (row: Record<string, unknown>) => Promise<unknown>, waitMs?: number }} [opts]
 */
export async function attachErrandUiRouteCoordinates(job, opts = {}) {
  if (!job || typeof job !== 'object') return job;
  const geo = projectErrandJobGeoColumns(job);
  if (
    geo.depLat == null ||
    geo.depLng == null ||
    geo.destLat == null ||
    geo.destLng == null
  ) {
    return job;
  }

  const fp = uiRouteFingerprint(geo.depLat, geo.depLng, geo.destLat, geo.destLng);
  const existing = downsampleLatLngs(parseUiRouteCoordinates(job.uiRouteCoordinates));
  const matched =
    String(job.errandStatus || '').toLowerCase() === 'matched' ||
    String(job.status || '') === '매칭확정' ||
    String(job.status || '') === '매칭완료';
  const liveProfileOk = String(job.uiRouteProvider || '').includes('moto');
  if (matched && job.uiRouteLive === true && existing.length >= 2 && liveProfileOk) {
    return { ...job, uiRouteCoordinates: existing };
  }
  if (existing.length >= 2 && String(job.uiRouteFingerprint || '') === fp) {
    return { ...job, uiRouteCoordinates: existing, uiRouteFingerprint: fp };
  }

  /** TMAP 타임아웃(7s) 보다 짧게 자르면 상세가 직선만 내려간다 */
  const waitMs = Number.isFinite(Number(opts.waitMs)) ? Math.max(0, Number(opts.waitMs)) : 8500;
  const persist = typeof opts.persist === 'function' ? opts.persist : null;

  const compute = (async () => {
    const route = await fetchDrivingRouteForUi(geo.depLat, geo.depLng, geo.destLat, geo.destLng);
    if (!route) return null;
    const next = {
      ...job,
      uiRouteCoordinates: downsampleLatLngs(route.coordinates),
      uiRouteFingerprint: fp,
      uiRouteProvider: route.provider,
      uiRouteDistanceM: route.distanceM,
      uiRouteDurationS: route.durationS,
      uiRouteComputedAt: new Date().toISOString(),
    };
    if (persist) {
      /** 같은 글에 대한 동시 GET 이 같은 행을 여러 번 upsert 하지 않게 합류 */
      const persistKey = `${String(job.id || '')}|${fp}`;
      try {
        await coalesce(persistInflight, persistKey, () => Promise.resolve(persist(next)));
      } catch (e) {
        console.warn('[errandUiRoute] persist failed', e?.message || e);
      }
    }
    return next;
  })();

  const raced = await Promise.race([compute, sleep(waitMs).then(() => null)]);
  if (raced) return raced;
  /** 대기 초과여도 기존 이륜 polyline 은 유지 — 빈 응답이면 클라가 직선만 그림 */
  if (existing.length >= 2) {
    return { ...job, uiRouteCoordinates: existing };
  }
  return job;
}

/**
 * 오퍼 발행 시 미리 계산 — 모바일 상세/제안 화면이 GET 할 때 이미 붙어 있게.
 * @param {string} listingId
 */
export function prefetchErrandUiRouteForListing(listingId) {
  const id = String(listingId || '').trim();
  if (!id) return;
  void (async () => {
    try {
      const { fetchErrandListingJob } = await import('./errandDispatchOfferDb.mjs');
      const listing = await fetchErrandListingJob(id);
      if (!listing) return;
      await attachErrandUiRouteCoordinates(listing, {
        waitMs: 8000,
        persist: async (row) => {
          const { upsertJobToPostgres } = await import('../jobsDbOps.mjs');
          const { normalizeJob } = await import('../jobUtils.mjs');
          await upsertJobToPostgres(normalizeJob(row), { menuKey: 'errand' });
        },
      });
    } catch (e) {
      console.warn('[errandUiRoute] prefetch failed', e?.message || e);
    }
  })();
}
