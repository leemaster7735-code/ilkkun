/**
 * 길찾기 공급자(TMAP·OSRM) 호출 전용 JSON 요청.
 *
 * Node 전역 `fetch`(undici)는 `router.project-osrm.org` 처럼 AAAA 를 가진 호스트에서
 * IPv6 주소를 먼저 잡는다. 운영 서버에는 IPv6 경로가 없어 SYN 이 그대로 버려지고
 * connect timeout(ETIMEDOUT) 까지 기다린 뒤 실패했다. 같은 URL 을 curl 로 부르면
 * 200 이 오는데 Node 만 100% 실패해서, 도로망 좌표(`uiRouteCoordinates`)가 한 번도
 * 만들어지지 않았고 지도에는 직선 보조선만 남았다.
 *
 * 그래서 여기서는 `family: 4` 를 명시한 `node:https` 로 직접 호출한다.
 */

import https from 'node:https';

/**
 * @typedef {{
 *   url: string,
 *   method?: 'GET' | 'POST',
 *   headers?: Record<string, string>,
 *   body?: string | null,
 *   timeoutMs?: number,
 *   family?: 4 | 6 | 0,
 * }} RouteJsonRequest
 */

/**
 * @param {RouteJsonRequest} input
 * @returns {Promise<{ ok: boolean, status: number, data: unknown } | null>}
 */
function requestRouteJsonOverHttps(input) {
  const url = String(input?.url || '').trim();
  if (!url) return Promise.resolve(null);

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return Promise.resolve(null);
  }
  if (parsed.protocol !== 'https:') return Promise.resolve(null);

  const method = input.method === 'POST' ? 'POST' : 'GET';
  const body = method === 'POST' ? String(input.body ?? '') : null;
  const timeoutMs = Number.isFinite(Number(input.timeoutMs))
    ? Math.max(1000, Number(input.timeoutMs))
    : 8000;
  const family = input.family === 6 || input.family === 0 ? input.family : 4;

  const headers = { Accept: 'application/json', ...(input.headers || {}) };
  if (body != null) headers['Content-Length'] = String(Buffer.byteLength(body));

  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        family,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const status = Number(res.statusCode) || 0;
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data = null;
          try {
            data = text ? JSON.parse(text) : null;
          } catch {
            data = null;
          }
          done({ ok: status >= 200 && status < 300, status, data });
        });
        res.on('error', () => done(null));
      },
    );

    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
    if (body != null) req.write(body);
    req.end();
  });
}

/**
 * 실제 전송 지점. 단위 테스트는 `request` 를 스텁으로 교체해 네트워크 없이 검증한다.
 */
export const routeHttpTransport = { request: requestRouteJsonOverHttps };

/**
 * @param {RouteJsonRequest} input
 * @returns {Promise<{ ok: boolean, status: number, data: unknown } | null>}
 */
export function requestRouteJson(input) {
  return routeHttpTransport.request(input);
}
