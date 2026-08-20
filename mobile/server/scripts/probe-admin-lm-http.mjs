#!/usr/bin/env node
/** 배포된 관리자 실시간매칭 API 를 localhost 로 호출해 기업/개인 카운트를 확인. */
import { readFileSync } from 'fs';

for (const p of ['/var/www/ilkkun-mobile/.env']) {
  try {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch {}
}

const tok = process.env.ILKKUN_ADMIN_TOKEN || '';
const port = process.env.PORT || 4000;
const url = `http://127.0.0.1:${port}/api/admin/live-matching`;

const res = await fetch(url, { headers: { Authorization: `Bearer ${tok}` } });
console.log('HTTP', res.status);
const d = await res.json();
console.log('top keys:', Object.keys(d).join(', '));

function arr(...names) {
  for (const n of names) {
    if (Array.isArray(d[n])) return d[n];
    if (d.data && Array.isArray(d.data[n])) return d.data[n];
  }
  return [];
}
const corp = arr('corporate', 'employer', 'employers');
const pers = arr('personal', 'worker', 'workers', 'seekers');
console.log('corporate =', corp.length, '  personal =', pers.length);

const dup = {};
for (const r of corp) {
  const k = String(r.listingReceiptNo || r.id || '');
  dup[k] = (dup[k] || 0) + 1;
}
const dups = Object.entries(dup).filter(([, c]) => c > 1);
console.log('corporate receipt dups:', dups.length ? JSON.stringify(dups) : 'none');
const byMenu = {};
for (const r of corp) {
  const m = String(r.matchSourcePage || r.employmentType || r.page || '?');
  byMenu[m] = (byMenu[m] || 0) + 1;
}
console.log('corporate by menu:', JSON.stringify(byMenu));
const mh = corp.filter((r) => r.isMatchHistory === true).length;
console.log('corporate rows flagged isMatchHistory:', mh);
