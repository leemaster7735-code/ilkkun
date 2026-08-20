/**
 * 운영 통합 점검 — 모바일·PC 관리자·메뉴 분리 API
 *
 *   node scripts/verify-production-integration.mjs
 *   ILKKUN_VERIFY_PUBLIC_BASE=https://ilkkun.store node scripts/verify-production-integration.mjs
 *   ILKKUN_ADMIN_TOKEN=... node scripts/verify-production-integration.mjs
 */
const publicBase = String(process.env.ILKKUN_VERIFY_PUBLIC_BASE || 'https://ilkkun.store').replace(
  /\/$/,
  '',
);
const adminBase = String(process.env.ILKKUN_VERIFY_ADMIN_BASE || 'https://admin.ilkkun.store').replace(
  /\/$/,
  '',
);
const apiRoot = `${publicBase}/api`;
const adminToken = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();

async function probe(label, url, init = {}) {
  const headers = { Accept: 'application/json', ...(init.headers || {}) };
  if (adminToken && String(url).includes('/admin/')) {
    headers.Authorization = `Bearer ${adminToken}`;
    headers['X-Ilkkun-Admin-Token'] = adminToken;
  }
  try {
    const r = await fetch(url, { ...init, headers });
    const text = await r.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = { _raw: text.slice(0, 120) };
    }
    return { label, url, status: r.status, ok: r.ok, json };
  } catch (e) {
    return { label, url, status: 0, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function mark(r) {
  if (r.status === 0) return '✗';
  if (r.status === 502 || r.status === 503) return '✗';
  if (r.status >= 200 && r.status < 300) return '✓';
  if (r.status === 401 || r.status === 400) return '○';
  if (r.status === 404) return '?';
  return '?';
}

async function main() {
  console.log('=== Ilkkun production integration ===\n');
  console.log('Public API:', apiRoot);
  console.log('Admin host:', adminBase);
  console.log('');

  const checks = [
    ['Node health', `${apiRoot}/health`, { method: 'GET' }],
    ['Mobile login path', `${apiRoot}/registrations/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'probe', password: 'x' }),
    }],
    ['Guin list (Node PG)', `${apiRoot}/guin`, { method: 'GET' }],
    ['Daily list (menu isolation)', `${apiRoot}/daily`, { method: 'GET' }],
    ['Alba list (menu isolation)', `${apiRoot}/alba`, { method: 'GET' }],
    ['Auction list', `${apiRoot}/auction`, { method: 'GET' }],
    ['Errand list', `${apiRoot}/errand`, { method: 'GET' }],
    ['Store-transfer list', `${apiRoot}/store-transfer`, { method: 'GET' }],
    ['Match history', `${apiRoot}/jobs/matches`, { method: 'GET' }],
    ['Spring jobs list (legacy)', `${apiRoot}/jobs?type=posting`, { method: 'GET' }],
    ['Menu probe (Node only)', `${apiRoot}/_menu_api_probe`, { method: 'GET' }],
    ['Admin registrations', `${apiRoot}/admin/registrations`, { method: 'GET' }],
    ['Admin subdomain API', `${adminBase}/api/health`, { method: 'GET' }],
  ];

  for (const [label, url, init] of checks) {
    const r = await probe(label, url, init);
    const icon = mark(r);
    const extra =
      r.status === 0
        ? r.error
        : Array.isArray(r.json)
          ? `rows=${r.json.length}`
          : r.json?.rev
            ? `rev=${r.json.rev}`
            : r.json?.message || r.json?.error || '';
    console.log(`${icon} ${label}: HTTP ${r.status || 'ERR'} ${extra ? `— ${extra}` : ''}`);
    if (r.status === 502 || r.status === 503) {
      console.log('   → Node(8888) 미기동: sudo systemctl restart ilkkun-node && ss -tlnp | grep 8888');
    }
    if (label.includes('Alba') && r.status === 404) {
      console.log('   → nginx에 ^~ /api/alba → Node 블록 추가 후 reload 필요');
    }
    if (label.includes('Daily') && r.status === 404) {
      console.log('   → /api/daily 가 Spring(9090)으로 감 — nginx에 ^~ /api/daily → Node(8888) 추가 후 reload');
      console.log('   → deploy/snippets/ilkkun-five-menu-api.conf 또는 ilkkun-menu-segment-api.conf 반영');
    }
    if (label.includes('Menu probe') && r.status === 404) {
      console.log('   → 요청이 Spring(9090)으로 감 — Node 라우트·nginx 순서 확인');
    }
  }

  console.log('\n--- 기대 정합 ---');
  console.log('· 로그인·가입·알림·매칭·/guin·/alba → Node 8888');
  console.log('· 모바일·PC 관리자 목록 → 동일 Node 경로 (VITE_USE_NODE_SPLIT_JOBS_API=1)');
  console.log('· PC 관리자 Bearer = 서버 ILKKUN_ADMIN_TOKEN');
  console.log('· DB: ILKKUN_DATABASE_URL → registration_docs + mobile_jobs_*');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
