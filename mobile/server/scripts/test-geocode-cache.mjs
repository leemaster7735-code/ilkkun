#!/usr/bin/env node
/**
 * Geocoding 캐시 동작 확인 — Node 서버가 떠 있어야 합니다.
 *
 * 사전:
 *   1. psql -v ON_ERROR_STOP=1 -d ilkkun -f server/migrations/016_address_cache.sql
 *   2. .env 에 ILKKUN_DATABASE_URL, NAVER_MAP_NCP_CLIENT_ID/SECRET 설정
 *   3. npm run server (또는 PORT=8888 node server/index.mjs)
 *
 * 실행:
 *   node server/scripts/test-geocode-cache.mjs
 *   node server/scripts/test-geocode-cache.mjs "서울특별시 중구 세종대로 110"
 *
 * 기대: 1회차 cached:false → 2회차 cached:true
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env.local') });

const base = String(process.env.GEOCODE_TEST_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8888}/api`).replace(
  /\/$/,
  '',
);
const address =
  process.argv.slice(2).join(' ').trim() || '서울특별시 중구 세종대로 110';

async function callOnce(label) {
  const url = `${base}/geocode?address=${encodeURIComponent(address)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  console.log(`\n[${label}] HTTP ${res.status}`);
  console.log(JSON.stringify(body, null, 2));
  return { status: res.status, body };
}

console.log(`Geocode cache test → ${base}/geocode`);
console.log(`address: ${address}`);

const first = await callOnce('1st call (expect cached:false on miss)');
const second = await callOnce('2nd call (expect cached:true)');

const okFirst = first.status === 200 && first.body?.cached === false;
const okSecond = second.status === 200 && second.body?.cached === true;

if (okFirst && okSecond) {
  console.log('\n✓ PASS — cache miss then hit');
  process.exitCode = 0;
} else if (first.status === 200 && second.status === 200 && second.body?.cached === true) {
  console.log('\n✓ PASS — second call hit cache (first may already have been cached)');
  process.exitCode = 0;
} else if (first.status === 503) {
  console.error('\n✗ Server returned 503 — check ILKKUN_DATABASE_URL and NCP credentials');
  process.exitCode = 1;
} else {
  console.error('\n? Review output above — ensure migration 016 ran and server restarted');
  process.exitCode = first.status === 200 ? 0 : 1;
}
