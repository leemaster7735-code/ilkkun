#!/usr/bin/env node
/**
 * 이삼범 / 일꾼시스템 회원 가입 정보를 테스트 신원으로 통일:
 *   성명 이삼범, 주민번호 701017-1, 휴대폰 010-7735-6899
 *
 *   node server/scripts/patch-test-identity-accounts.mjs
 *   node server/scripts/patch-test-identity-accounts.mjs --apply
 *
 * 서버(.env 에 DATABASE_URL·ILKKUN_PII_ENCRYPTION_KEY)에서 실행 후 ilkkun-node 재시작 권장.
 */
import 'dotenv/config';
import pg from 'pg';
import {
  decryptProfilePiiFieldsInPlace,
  encryptProfilePiiFieldsInPlace,
} from '../piiFieldCrypto.mjs';

const APPLY = process.argv.includes('--apply');

const TARGET_NAME = '이삼범';
const TARGET_PHONE = '010-7735-6899';
const TARGET_RRN_FRONT = '701017';
const TARGET_RRN_BACK = '1';
const MATCH_NAMES = new Set(['이삼범', '일꾼시스템']);

function cloneJson(x) {
  return JSON.parse(JSON.stringify(x));
}

function ageFromRrnFrontBack(front, back0) {
  const f = String(front || '').replace(/\D/g, '').slice(0, 6);
  const b0 = String(back0 || '').replace(/\D/g, '').charAt(0);
  if (f.length !== 6 || !b0) return '';
  const yy = parseInt(f.slice(0, 2), 10);
  let century = 1900;
  if (['3', '4', '7', '8'].includes(b0)) century = 2000;
  else if (['0', '9'].includes(b0)) century = 1800;
  const yyyy = century + yy;
  const mo = Number(f.slice(2, 4)) - 1;
  const d = Number(f.slice(4, 6));
  const birth = new Date(yyyy, mo, d);
  if (Number.isNaN(birth.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const md = today.getMonth() - birth.getMonth();
  if (md < 0 || (md === 0 && today.getDate() < birth.getDate())) age -= 1;
  if (age < 0 || age > 130) return '';
  return String(age);
}

function profileMatchesTarget(p, acc) {
  const name = String(p?.name || acc?.name || '').trim();
  const biz = String(p?.business?.name || p?.tradeName || '').trim();
  return MATCH_NAMES.has(name) || MATCH_NAMES.has(biz);
}

function applyIdentity(p) {
  if (!p || typeof p !== 'object') return false;
  const before = JSON.stringify({
    name: p.name,
    phone: p.phone,
    registrationNumberFront: p.registrationNumberFront,
    registrationNumberBack: p.registrationNumberBack,
    age: p.age,
  });
  p.name = TARGET_NAME;
  p.phone = TARGET_PHONE;
  p.registrationNumberFront = TARGET_RRN_FRONT;
  p.registrationNumberBack = TARGET_RRN_BACK;
  const age = ageFromRrnFrontBack(TARGET_RRN_FRONT, TARGET_RRN_BACK);
  if (age) p.age = age;
  const after = JSON.stringify({
    name: p.name,
    phone: p.phone,
    registrationNumberFront: p.registrationNumberFront,
    registrationNumberBack: p.registrationNumberBack,
    age: p.age,
  });
  return before !== after;
}

function patchAccountsBody(body) {
  if (!body || typeof body !== 'object' || !body.users || typeof body.users !== 'object') {
    return { hits: [], next: body };
  }
  const next = cloneJson(body);
  const hits = [];
  for (const [loginId, acc] of Object.entries(next.users)) {
    if (!acc || typeof acc !== 'object') continue;
    if (!acc.profile || typeof acc.profile !== 'object') acc.profile = {};
    decryptProfilePiiFieldsInPlace(acc.profile);
    if (!profileMatchesTarget(acc.profile, acc)) {
      encryptProfilePiiFieldsInPlace(acc.profile);
      continue;
    }
    const changed = applyIdentity(acc.profile);
    if (typeof acc.name === 'string' && MATCH_NAMES.has(acc.name.trim())) {
      acc.name = TARGET_NAME;
    }
    encryptProfilePiiFieldsInPlace(acc.profile);
    hits.push({ loginId, role: acc.role || acc.profile.role || '', changed });
  }
  return { hits, next };
}

function patchPendingBody(body) {
  if (!Array.isArray(body)) return { hits: [], next: body };
  const next = cloneJson(body);
  const hits = [];
  for (let i = 0; i < next.length; i++) {
    const row = next[i];
    if (!row || typeof row !== 'object') continue;
    if (!row.profile || typeof row.profile !== 'object') continue;
    decryptProfilePiiFieldsInPlace(row.profile);
    if (!profileMatchesTarget(row.profile, row)) {
      encryptProfilePiiFieldsInPlace(row.profile);
      continue;
    }
    const changed = applyIdentity(row.profile);
    encryptProfilePiiFieldsInPlace(row.profile);
    hits.push({ loginId: row.loginId || row.profile.id || `pending#${i}`, status: row.status, changed });
  }
  return { hits, next };
}

async function main() {
  const url = process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL;
  if (!url || !String(url).trim()) {
    console.error('[patch-identity] DATABASE_URL 또는 ILKKUN_DATABASE_URL 이 필요합니다.');
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: url });
  try {
    for (const docKey of ['accounts', 'pending']) {
      const { rows } = await pool.query('SELECT body FROM registration_docs WHERE doc_key = $1', [docKey]);
      if (!rows[0]) {
        console.log(`[patch-identity] ${docKey}: row 없음 — 스킵`);
        continue;
      }
      let body = rows[0].body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          console.error(`[patch-identity] ${docKey}: body JSON 파싱 실패`);
          continue;
        }
      }
      const { hits, next } = docKey === 'accounts' ? patchAccountsBody(body) : patchPendingBody(body);
      console.log(`[patch-identity] ${docKey}: 대상 ${hits.length}건 (${APPLY ? '적용' : '드라이런'})`);
      for (const h of hits) {
        console.log(`  - ${h.loginId} role=${h.role || h.status || ''} changed=${h.changed}`);
      }
      if (APPLY && hits.some((h) => h.changed)) {
        await pool.query(
          `INSERT INTO registration_docs (doc_key, body, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
          [docKey, JSON.stringify(next)],
        );
        console.log(`[patch-identity] ${docKey}: UPDATE 완료`);
      } else if (APPLY && hits.length > 0) {
        console.log(`[patch-identity] ${docKey}: 이미 동일 정보 — 쓰기 생략`);
      }
    }
  } finally {
    await pool.end();
  }
  if (!APPLY) {
    console.log('[patch-identity] 적용하려면 --apply 를 붙이세요.');
  }
}

main().catch((e) => {
  console.error('[patch-identity] failed', e);
  process.exit(1);
});
