#!/usr/bin/env node
/**
 * 배포 독립 진단 — 구인/구직/일당/아르바이트 원글의 기업/개인·노출 분류를 raw DB 로 계산.
 * 새 서버 모듈에 의존하지 않도록 SSOT 로직을 인라인 복제했습니다.
 */
import { readFileSync } from 'fs';
import pg from 'pg';

function loadEnv() {
  for (const p of ['/var/www/ilkkun-mobile/.env', './.env', '../.env']) {
    try {
      for (const line of readFileSync(p, 'utf8').split('\n')) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
      }
    } catch {}
  }
}
loadEnv();

const url = process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('no DB url');
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url });

const ACTIVE = new Set(['매칭중', '확정대기', '구인매칭진행', '구직매칭진행', '일당매칭진행', '아르바이트매칭진행', '일정협의중', '매칭확정']);
const DONE = new Set(['매칭완료', '매칭확정']);
const PHASE_HIDDEN = new Set(['admin_realtime_complete', 'purged_no_match']);

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

function isChannel(j) {
  const labels = new Set(['구인', '구직', '일당', '아르바이트']);
  return labels.has(String(j.matchSourcePage || '').trim()) ||
    labels.has(String(j.employmentType || '').trim()) ||
    labels.has(String(j.category || '').trim());
}

function originVisible(j) {
  if (!j || j.isMatchHistory === true) return false;
  if (j.isDeleted === true || j.archivedToAdminRealtime === true) return false;
  if (!isChannel(j)) return false;
  const st = String(j.status || '').trim();
  if (j.isMatching === true) return true;
  if (Math.max(0, num(j.recruitCurrent)) > 0) return true;
  if (ACTIVE.has(st) || st === '매칭중') return true;
  if (['구인중', '대기중', '구직중', ''].includes(st)) return true;
  const created = new Date(String(j.createdAt || j.date || 0)).getTime();
  if (Number.isFinite(created) && created > 0 && Date.now() - created < 30 * 60 * 1000) return true;
  return false;
}

function originDone(j) {
  const st = String(j.status || '').trim();
  if (DONE.has(st)) return true;
  const t = String(j.type || '').trim();
  const isPosting = t === 'posting' || t === '';
  const totalRaw = num(j.recruitTotal);
  const total = isPosting && totalRaw < 1 ? 1 : Math.max(0, totalRaw);
  if (total <= 0) return false;
  const completed = Math.max(0, num(j.recruitCompletedCount));
  const current = Math.max(0, num(j.recruitCurrent));
  return completed + current >= total && completed >= total;
}

function phaseHidden(j) {
  return [j.guinListPhase, j.gujikListPhase, j.dailyListPhase, j.albaListPhase]
    .some((p) => PHASE_HIDDEN.has(String(p || '').trim()));
}

function adEnded(j) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(j.adEndDate || '').trim());
  if (!m) return false;
  const endMs = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
  return Number.isFinite(endMs) && Date.now() > endMs;
}

function listVisible(j) {
  if (!originVisible(j)) return false;
  if (originDone(j)) return false;
  if (adEnded(j)) return false;
  if (phaseHidden(j)) return false;
  if (j.hideFromGuinList === true || j.hideFromGujikList === true ||
      j.hideFromDailyList === true || j.hideFromAlbaList === true) return false;
  return true;
}

function memberUpper(j) {
  for (const v of [j.memberNo, j.authorMemberNo, j.sellerMemberNo, j.employerMemberNo,
    j.enterpriseMemberNo, j.personalMemberNo, j.memberNumber, j.authorMemberNumber, j.userMemberNo]) {
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s.toUpperCase();
  }
  return '';
}

function isEmployer(j, pageTitle) {
  const typ = String(j.type || '').trim();
  if (typ === 'seeker') return false;
  const page = String(pageTitle || j.matchSourcePage || j.page || '').trim();
  if (page === '구인') return true;
  const mid = memberUpper(j);
  if (mid.startsWith('IL-')) return false;
  if (mid.startsWith('UN-')) return true;
  const aat = String(j.authorAccountType || '').trim().toUpperCase();
  if (['PERSONAL', 'WORKER', 'INDIVIDUAL'].includes(aat)) return false;
  if (['CORPORATE', 'COMPANY', 'ENTERPRISE'].includes(aat) || aat.includes('EMPLOY')) return true;
  if (typ === 'posting' && page !== '구직') return true;
  return !!(j.storeName || j.tradeName || j.businessName);
}

const TABLES = [
  ['recruit', 'mobile_jobs_recruit'],
  ['search', 'mobile_jobs_search'],
  ['daily', 'mobile_jobs_daily'],
  ['alba', 'mobile_jobs_alba'],
];

let totalVisibleCorp = 0;
const seenReceipt = new Set();

for (const [menu, table] of TABLES) {
  let rows;
  try {
    const q = await pool.query(`SELECT id, body FROM ${table} LIMIT 2000`);
    rows = q.rows.map((r) => (typeof r.body === 'string' ? JSON.parse(r.body) : r.body)).filter(Boolean);
  } catch (e) {
    console.log(`\n[${menu}] ${table} — read error: ${e.message}`);
    continue;
  }
  const origins = rows.filter((j) => j && j.isMatchHistory !== true && j.isDeleted !== true);
  const visible = origins.filter(listVisible);
  const visCorp = visible.filter((j) => isEmployer(j));
  totalVisibleCorp += visCorp.length;
  console.log(`\n=== ${menu} (${table}) ===`);
  console.log(`rows=${rows.length} origins=${origins.length} visible=${visible.length} visibleCorp=${visCorp.length}`);
  const endOfDay = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
  };
  for (const j of visCorp) {
    const receipt = String(j.listingReceiptNo || '').trim();
    const dup = receipt && seenReceipt.has(receipt) ? ' [DUP-RECEIPT]' : '';
    if (receipt) seenReceipt.add(receipt);
    const endMs = endOfDay(j.adEndDate);
    const adEnded = endMs != null && Date.now() > endMs;
    console.log(`  - id=${j.id} status=${j.status || ''} cur/total=${num(j.recruitCurrent)}/${num(j.recruitTotal)} completed=${num(j.recruitCompletedCount)} ad=${j.adStartDate || '-'}~${j.adEndDate || '-'}${adEnded ? ' [AD-ENDED]' : ''} created=${new Date(num(j.createdAt) || Date.parse(j.createdAt) || 0).toISOString().slice(0, 10)} receipt=${receipt || '-'}${dup}`);
  }
}

console.log(`\n>>> mobile-like visible CORPORATE total = ${totalVisibleCorp}`);
await pool.end();
