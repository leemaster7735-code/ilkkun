#!/usr/bin/env node
/**
 * 광고기간 종료(adEndDate 지남) 구인 원글 정리 — 서버 `mergeGuinLifecycleIntoJob` 와 동일 판정.
 *  - 무매칭(completed=0): purge(soft delete) → isDeleted + guinListPhase=purged_no_match
 *  - 매칭 있음(completed>0): archive → guinListPhase=admin_realtime_complete
 * 기본은 DRY-RUN. 실제 반영은 `--apply`.
 */
import { readFileSync } from 'fs';
import pg from 'pg';

const APPLY = process.argv.includes('--apply');

for (const p of ['/var/www/ilkkun-mobile/.env', './.env', '../.env']) {
  try {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch {}
}

const url = process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.error('no DB url'); process.exit(1); }
const pool = new pg.Pool({ connectionString: url });
const TABLE = 'mobile_jobs_recruit';

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

function isGuinPostingOrigin(j) {
  if (!j || j.isMatchHistory === true) return false;
  const page = String(j.matchSourcePage || j.page || '').trim();
  if (page !== '구인') return false;
  const t = String(j.type || '').trim();
  return t === 'posting' || t === '';
}

function adEnded(j) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(j.adEndDate || '').trim());
  if (!m) return false;
  const endMs = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
  return Number.isFinite(endMs) && Date.now() > endMs;
}

const { rows } = await pool.query(`SELECT id, body FROM ${TABLE} LIMIT 5000`);
const now = new Date().toISOString();
const nowMs = Date.now();
let purge = 0;
let archive = 0;

for (const r of rows) {
  const j = typeof r.body === 'string' ? JSON.parse(r.body) : r.body;
  if (!j || !isGuinPostingOrigin(j)) continue;
  if (j.isDeleted === true) continue;
  if (j.archivedToAdminRealtime === true) continue;
  if (!adEnded(j)) continue;
  const completed = Math.max(0, num(j.recruitCompletedCount));
  const noMatch = completed === 0;
  const patch = noMatch
    ? { isDeleted: true, deletedAt: nowMs, hideFromGuinList: true, hideFromMatchList: true, guinListPhase: 'purged_no_match', updatedAt: now }
    : { guinListPhase: 'admin_realtime_complete', archivedToAdminRealtime: true, hideFromGuinList: true, archivedAt: j.archivedAt || now, updatedAt: now };
  console.log(`${noMatch ? 'PURGE  ' : 'ARCHIVE'} id=${j.id} ad=${j.adEndDate} completed=${completed} receipt=${j.listingReceiptNo || '-'}`);
  if (noMatch) purge += 1; else archive += 1;
  if (APPLY) {
    await pool.query(
      `UPDATE ${TABLE} SET body = body || $2::jsonb, updated_at = now() WHERE id = $1`,
      [r.id, JSON.stringify(patch)],
    );
  }
}

console.log(`\n${APPLY ? '[APPLIED]' : '[DRY-RUN]'} purge=${purge} archive=${archive}`);
await pool.end();
