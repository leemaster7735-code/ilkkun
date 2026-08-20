/**
 * API 기동 여부 빠른 점검 (기본: http://127.0.0.1:8888/api)
 * 사용: node scripts/verify-api-health.mjs
 *       ILKKUN_VERIFY_API_BASE=http://192.168.0.5:8888/api node scripts/verify-api-health.mjs
 *       관리자 토큰 검사: ILKKUN_ADMIN_TOKEN=비밀값 node scripts/verify-api-health.mjs
 *       OTP 스모크 번호(기본 01000001234): ILKKUN_VERIFY_PHONE=01012345678 node scripts/verify-api-health.mjs
 */
const base = (process.env.ILKKUN_VERIFY_API_BASE || 'http://127.0.0.1:8888/api').replace(/\/$/, '');

const adminToken = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();

async function get(path, headers = {}) {
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const h = { ...headers };
  if (adminToken) {
    h.Authorization = `Bearer ${adminToken}`;
    h['X-Ilkkun-Admin-Token'] = adminToken;
  }
  const r = await fetch(url, { method: 'GET', headers: h });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text.slice(0, 200) };
  }
  return { url, status: r.status, json };
}

async function postJson(path, body, headers = {}) {
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const h = { 'Content-Type': 'application/json', ...headers };
  if (adminToken) {
    h.Authorization = `Bearer ${adminToken}`;
    h['X-Ilkkun-Admin-Token'] = adminToken;
  }
  const r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify(body ?? {}) });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text.slice(0, 200) };
  }
  return { url, status: r.status, json };
}

async function main() {
  console.log('Base:', base);
  const health = await get('/health');
  console.log(health.status === 200 ? '✓' : '✗', 'GET /health', health.status, health.json?.ok ?? health.json);

  const loginProbe = await postJson('/registrations/login', { username: 'health_probe', password: 'x' });
  if (loginProbe.status === 401 || loginProbe.status === 400) {
    console.log('✓', 'POST /registrations/login →', loginProbe.status, '(Node 로그인 경로 도달)');
  } else if (loginProbe.status === 502 || loginProbe.status === 503) {
    console.log('✗', 'POST /registrations/login →', loginProbe.status, '(nginx OK, Node upstream 다운)');
  } else {
    console.log('?', 'POST /registrations/login', loginProbe.status, loginProbe.json?.message ?? loginProbe.json);
  }

  for (const path of ['/guin', '/alba', '/store-transfer']) {
    const list = await get(path);
    const icon = list.status === 200 ? '✓' : list.status === 502 ? '✗' : '?';
    console.log(icon, `GET ${path} →`, list.status, Array.isArray(list.json) ? `rows=${list.json.length}` : '');
  }

  const reg = await get('/admin/registrations');
  if (reg.status === 401) {
    console.log('✓', 'GET /admin/registrations → 401 (ILKKUN_ADMIN_TOKEN 설정됨, 인증 필요)');
  } else if (reg.status === 200) {
    console.log('✓', 'GET /admin/registrations → 200 (토큰 미설정 또는 공개)');
  } else {
    console.log('?', 'GET /admin/registrations', reg.status, reg.json);
  }

  const mapBundle = await get('/admin/realtime-monitoring/map-bundle');
  if (mapBundle.status === 200) {
    const s = mapBundle.json?.stores?.length ?? 0;
    const m = mapBundle.json?.members?.length ?? 0;
    const l = mapBundle.json?.lines?.length ?? 0;
    console.log('✓', 'GET /admin/realtime-monitoring/map-bundle → 200', {
      stores: s,
      members: m,
      lines: l,
      serverTime: mapBundle.json?.serverTime,
    });
  } else if (mapBundle.status === 401) {
    console.log(
      '✓',
      'GET /admin/realtime-monitoring/map-bundle → 401 (ILKKUN_ADMIN_TOKEN 설정됨 — 스크립트에 동일 env로 재실행)',
    );
  } else {
    console.log('?', 'GET /admin/realtime-monitoring/map-bundle', mapBundle.status, mapBundle.json?.message ?? mapBundle.json);
  }

  const smokePhone = String(process.env.ILKKUN_VERIFY_PHONE || '01000001234').replace(/\D/g, '');
  const sendOtp = await postJson('/registrations/phone/send', { phone: smokePhone });
  if (sendOtp.status === 200 && sendOtp.json?.ok) {
    console.log('✓', 'POST /registrations/phone/send → 200', { phone: smokePhone.slice(0, 3) + '****' });
    const devCode = sendOtp.json?.devCode;
    if (devCode) {
      const verify = await postJson('/registrations/phone/verify', { phone: smokePhone, code: String(devCode) });
      if (verify.status === 200 && verify.json?.ok) {
        console.log('✓', 'POST /registrations/phone/verify → 200 (devCode 경로)');
      } else {
        console.log('✗', 'POST /registrations/phone/verify', verify.status, verify.json?.message ?? verify.json);
      }
    } else {
      console.log('○', 'POST /registrations/phone/verify 생략 (NODE_ENV=production 등 — devCode 없음)');
    }
  } else if (sendOtp.status === 404) {
    console.log('?', 'POST /registrations/phone/send → 404 (nginx에서 Node upstream 미설정 가능)');
  } else {
    console.log('?', 'POST /registrations/phone/send', sendOtp.status, sendOtp.json?.message ?? sendOtp.json);
  }

  console.log('');
  console.log('수동 확인: 회원가입(모바일) → PC pc-registration-admin.html → 승인 → 로그인');
  console.log('관제 번들: 브라우저 Network에서 위 map-bundle 요청 또는 ILKKUN_ADMIN_TOKEN=... node scripts/verify-api-health.mjs');
}

main().catch((e) => {
  const cause = e && e.cause;
  const refused =
    cause &&
    (cause.code === 'ECONNREFUSED' ||
      (typeof e.message === 'string' && e.message.includes('ECONNREFUSED')));
  if (refused) {
    console.error('');
    console.error(`연결 거부: 대상이 꺼져 있거나 포트가 다릅니다 (${base}).`);
    console.error('- 다른 터미널에서 서버를 켠 뒤 이 스크립트를 다시 실행하세요:  npm run server');
    console.error('- .env 의 PORT 가 8888 이 아니면:  $env:ILKKUN_VERIFY_API_BASE = "http://127.0.0.1:<PORT>/api"');
    console.error('');
  }
  console.error(e);
  process.exit(1);
});
