/**
 * CORS 헬퍼 — 허용 오리진 계산 및 응답 헤더 설정.
 */

function buildAllowedCorsOrigins() {
  const extras = String(process.env.ILKKUN_CORS_ORIGINS || '')
    .split(/[,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const defaults = [
    'https://ilkkun.store',
    'https://www.ilkkun.store',
    'https://admin.ilkkun.store',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
  ];
  return new Set([...defaults, ...extras]);
}

export function isAllowedCorsOrigin(origin) {
  if (!origin) return true;
  if (String(process.env.ILKKUN_CORS_ALLOW_ANY || '').trim() === '1') return true;
  if (buildAllowedCorsOrigins().has(origin)) return true;
  try {
    const u = new URL(origin);
    const { hostname, protocol } = u;
    if (hostname === 'ilkkun.store' || hostname.endsWith('.ilkkun.store')) return true;
    if (protocol === 'capacitor:' || protocol === 'ionic:') return true;
    if (
      (hostname === 'localhost' || hostname === '127.0.0.1') &&
      (protocol === 'http:' || protocol === 'https:')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

/** EventSource 등 cors 미들웨어가 덜 타는 경로용 */
export function applyCorsOriginHeaders(req, res) {
  const origin = req.headers.origin;
  if (!origin || !isAllowedCorsOrigin(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Vary', 'Origin');
}
