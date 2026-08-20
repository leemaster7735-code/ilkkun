import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  attachErrandUiRouteCoordinates,
  downsampleLatLngs,
  extractTmapLatLngs,
  fetchDrivingRouteForUi,
  parseUiRouteCoordinates,
  tmapAppKey,
  uiRouteFingerprint,
} from './errandUiRoute.mjs';
import { routeHttpTransport } from './errandRouteHttp.mjs';

test('parseUiRouteCoordinates accepts {lat,lng} and [lat,lng]', () => {
  const a = parseUiRouteCoordinates([
    { lat: 37.5, lng: 127.0 },
    { lat: 37.51, lng: 127.02 },
  ]);
  assert.equal(a.length, 2);
  const b = parseUiRouteCoordinates([
    [37.5, 127.0],
    [37.51, 127.02],
  ]);
  assert.equal(b.length, 2);
  assert.equal(parseUiRouteCoordinates([{ lat: 0, lng: 0 }]).length, 0);
});

test('downsampleLatLngs keeps endpoints', () => {
  const pts = Array.from({ length: 200 }, (_, i) => ({ lat: 37 + i / 1000, lng: 127 }));
  const out = downsampleLatLngs(pts, 10);
  assert.equal(out.length, 10);
  assert.equal(out[0].lat, pts[0].lat);
  assert.equal(out[9].lat, pts[199].lat);
});

test('extractTmapLatLngs from FeatureCollection LineString', () => {
  const data = {
    features: [
      {
        geometry: {
          type: 'LineString',
          coordinates: [
            [127.0, 37.5],
            [127.01, 37.51],
            [127.02, 37.52],
          ],
        },
        properties: { totalDistance: 1200, totalTime: 180 },
      },
    ],
  };
  const pts = extractTmapLatLngs(data);
  assert.equal(pts.length, 3);
  assert.equal(pts[0].lat, 37.5);
  assert.equal(pts[0].lng, 127.0);
});

test('uiRouteFingerprint is stable to 5 decimals', () => {
  assert.equal(
    uiRouteFingerprint(37.50123111, 127.00123111, 37.6, 127.1),
    uiRouteFingerprint(37.50123444, 127.00123444, 37.6, 127.1),
  );
  assert.match(uiRouteFingerprint(37.5, 127.1, 37.6, 127.2), /\|moto$/);
});

test('extractTmapLatLngs caps LineString at 80 points', () => {
  const coordinates = Array.from({ length: 240 }, (_, i) => [127 + i * 0.0001, 37.5 + i * 0.0001]);
  const pts = extractTmapLatLngs({
    features: [{ geometry: { type: 'LineString', coordinates }, properties: {} }],
  });
  assert.equal(pts.length, 80);
  assert.equal(pts[0].lng, coordinates[0][0]);
  assert.equal(pts[79].lng, coordinates[239][0]);
});

test('tmapAppKey reads TMAP_APP_KEY then SK_OPEN_API_APP_KEY', () => {
  const prevT = process.env.TMAP_APP_KEY;
  const prevS = process.env.SK_OPEN_API_APP_KEY;
  try {
    delete process.env.TMAP_APP_KEY;
    delete process.env.SK_OPEN_API_APP_KEY;
    assert.equal(tmapAppKey(), '');

    process.env.SK_OPEN_API_APP_KEY = '  sk-key  ';
    assert.equal(tmapAppKey(), 'sk-key');

    process.env.TMAP_APP_KEY = ' tmap-key ';
    assert.equal(tmapAppKey(), 'tmap-key');
  } finally {
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
    if (prevS == null) delete process.env.SK_OPEN_API_APP_KEY;
    else process.env.SK_OPEN_API_APP_KEY = prevS;
  }
});

function osrmJson(pointCount) {
  return {
    routes: [
      {
        distance: 1500,
        duration: 180,
        geometry: {
          coordinates: Array.from({ length: pointCount }, (_, i) => [127 + i * 0.0002, 37.4 + i * 0.0002]),
        },
      },
    ],
  };
}

function tmapJson(pointCount) {
  return {
    features: [
      {
        geometry: {
          type: 'LineString',
          coordinates: Array.from({ length: pointCount }, (_, i) => [126.9 + i * 0.0002, 37.48 + i * 0.0002]),
        },
        properties: { totalDistance: 2100, totalTime: 240 },
      },
    ],
  };
}

test('no TMAP key does not call SK API and falls back to OSRM under 80 points', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  const prevS = process.env.SK_OPEN_API_APP_KEY;
  delete process.env.TMAP_APP_KEY;
  delete process.env.SK_OPEN_API_APP_KEY;
  const urls = [];
  const orig = routeHttpTransport.request;
  routeHttpTransport.request = async ({ url }) => {
    urls.push(String(url));
    return { ok: true, status: 200, data: osrmJson(160) };
  };
  try {
    const r = await fetchDrivingRouteForUi(37.401, 126.901, 37.411, 126.911);
    assert.ok(r);
    assert.equal(r.provider, 'osrm-driving');
    assert.ok(urls.every((u) => !u.includes('openapi.sk.com')));
    assert.ok(urls.some((u) => u.includes('/route/v1/driving/')));
    assert.ok(r.coordinates.length <= 80);
    assert.equal(r.coordinates.length, 80);
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
    if (prevS == null) delete process.env.SK_OPEN_API_APP_KEY;
    else process.env.SK_OPEN_API_APP_KEY = prevS;
  }
});

test('TMAP success uses appKey header and skips OSRM', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  const prevS = process.env.SK_OPEN_API_APP_KEY;
  process.env.TMAP_APP_KEY = 'unit-tmap-key';
  delete process.env.SK_OPEN_API_APP_KEY;
  const orig = routeHttpTransport.request;
  let sawAppKey = '';
  let sawBody = '';
  routeHttpTransport.request = async ({ url, headers, body }) => {
    const u = String(url);
    if (u.includes('openapi.sk.com')) {
      sawAppKey = String(headers?.appKey || '');
      sawBody = String(body || '');
      assert.ok(u.includes('/tmap/routes'), 'must use road routes API');
      assert.ok(!u.includes('pedestrian'), 'must not use pedestrian API');
      return { ok: true, status: 200, data: tmapJson(200) };
    }
    throw new Error(`OSRM should not run: ${u}`);
  };
  try {
    const r = await fetchDrivingRouteForUi(37.421, 126.921, 37.431, 126.931);
    assert.ok(r);
    assert.equal(r.provider, 'tmap-moto');
    assert.equal(sawAppKey, 'unit-tmap-key');
    assert.equal(r.coordinates.length, 80);
    assert.match(sawBody, /carType=7/);
    assert.match(sawBody, /searchOption=12/);
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
    if (prevS == null) delete process.env.SK_OPEN_API_APP_KEY;
    else process.env.SK_OPEN_API_APP_KEY = prevS;
  }
});

test('TMAP HTTP failure falls back to OSRM', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  process.env.TMAP_APP_KEY = 'bad-key';
  const orig = routeHttpTransport.request;
  const urls = [];
  routeHttpTransport.request = async ({ url }) => {
    const u = String(url);
    urls.push(u);
    if (u.includes('openapi.sk.com')) return { ok: false, status: 401, data: {} };
    return { ok: true, status: 200, data: osrmJson(12) };
  };
  try {
    const r = await fetchDrivingRouteForUi(37.441, 126.941, 37.451, 126.951);
    assert.ok(r);
    assert.equal(r.provider, 'osrm-driving');
    assert.equal(r.coordinates.length, 12);
    assert.ok(urls.some((u) => u.includes('openapi.sk.com')));
    assert.ok(urls.some((u) => u.includes('/route/v1/driving/')));
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
  }
});

test('attachErrandUiRouteCoordinates puts uiRouteCoordinates (<=80) on listing JSON', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  const prevS = process.env.SK_OPEN_API_APP_KEY;
  delete process.env.TMAP_APP_KEY;
  delete process.env.SK_OPEN_API_APP_KEY;
  const orig = routeHttpTransport.request;
  routeHttpTransport.request = async () => ({ ok: true, status: 200, data: osrmJson(90) });
  try {
    const job = {
      id: 'errand_ui_route_unit',
      errandDepartureLat: 37.461,
      errandDepartureLng: 126.961,
      errandDestinationLat: 37.471,
      errandDestinationLng: 126.971,
    };
    const out = await attachErrandUiRouteCoordinates(job, { waitMs: 8000 });
    assert.ok(Array.isArray(out.uiRouteCoordinates));
    assert.ok(out.uiRouteCoordinates.length >= 2);
    assert.ok(out.uiRouteCoordinates.length <= 80);
    assert.equal(out.uiRouteProvider, 'osrm-driving');
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
    if (prevS == null) delete process.env.SK_OPEN_API_APP_KEY;
    else process.env.SK_OPEN_API_APP_KEY = prevS;
  }
});

test('동시 요청은 외부 길찾기 API 를 1회만 호출한다', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  const prevS = process.env.SK_OPEN_API_APP_KEY;
  delete process.env.TMAP_APP_KEY;
  delete process.env.SK_OPEN_API_APP_KEY;
  const orig = routeHttpTransport.request;
  let calls = 0;
  routeHttpTransport.request = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 30));
    return { ok: true, status: 200, data: osrmJson(20) };
  };
  try {
    const results = await Promise.all(
      Array.from({ length: 8 }, () => fetchDrivingRouteForUi(37.481, 126.981, 37.491, 126.991)),
    );
    assert.equal(calls, 1);
    assert.ok(results.every((r) => r && r.coordinates.length === 20));
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
    if (prevS == null) delete process.env.SK_OPEN_API_APP_KEY;
    else process.env.SK_OPEN_API_APP_KEY = prevS;
  }
});

test('두 공급자 모두 실패하면 잠시 재호출하지 않는다(음수 캐시)', async () => {
  const prevT = process.env.TMAP_APP_KEY;
  delete process.env.TMAP_APP_KEY;
  const orig = routeHttpTransport.request;
  let calls = 0;
  routeHttpTransport.request = async () => {
    calls += 1;
    return { ok: false, status: 500, data: {} };
  };
  try {
    const first = await fetchDrivingRouteForUi(38.101, 127.501, 38.201, 127.601);
    assert.equal(first, null);
    const callsAfterFirst = calls;
    assert.ok(callsAfterFirst >= 1);
    const second = await fetchDrivingRouteForUi(38.101, 127.501, 38.201, 127.601);
    assert.equal(second, null);
    assert.equal(calls, callsAfterFirst);
  } finally {
    routeHttpTransport.request = orig;
    if (prevT == null) delete process.env.TMAP_APP_KEY;
    else process.env.TMAP_APP_KEY = prevT;
  }
});

test('attach keeps existing car polyline when waitMs races to 0', async () => {
  const existing = [
    { lat: 37.5, lng: 127.1 },
    { lat: 37.51, lng: 127.11 },
    { lat: 37.52, lng: 127.12 },
  ];
  const job = {
    id: 'errand_keep_existing',
    errandDepartureLat: 37.5,
    errandDepartureLng: 127.1,
    errandDestinationLat: 37.52,
    errandDestinationLng: 127.12,
    uiRouteCoordinates: existing,
  };
  const out = await attachErrandUiRouteCoordinates(job, { waitMs: 0 });
  assert.equal(out.uiRouteCoordinates.length, 3);
  assert.equal(out.uiRouteCoordinates[1].lat, 37.51);
});

test('attach downsamples persisted polyline over 80 points', async () => {
  const fat = Array.from({ length: 150 }, (_, i) => ({ lat: 37.5 + i * 0.0001, lng: 127.1 }));
  const job = {
    id: 'errand_fat_route',
    errandDepartureLat: 37.5,
    errandDepartureLng: 127.1,
    errandDestinationLat: 37.5149,
    errandDestinationLng: 127.1,
    uiRouteFingerprint: uiRouteFingerprint(37.5, 127.1, 37.5149, 127.1),
    uiRouteCoordinates: fat,
  };
  const out = await attachErrandUiRouteCoordinates(job, { waitMs: 0 });
  assert.equal(out.uiRouteCoordinates.length, 80);
});
