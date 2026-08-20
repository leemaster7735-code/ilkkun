#!/usr/bin/env node
/**
 * 접수번호(listingReceiptNo) 기준 — 해당 원글 + 연결 MH·동일 접수번호 행 DB 완전 삭제.
 *
 *   LISTING_RECEIPT_NO=20260518-GTCYD6 DRY_RUN=1 node server/scripts/purge-job-by-receipt.mjs
 *   LISTING_RECEIPT_NO=20260518-GTCYD6 DRY_RUN=0 CONFIRM_PURGE=by-receipt node server/scripts/purge-job-by-receipt.mjs
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const JOBS_FILE = path.join(ROOT, 'server', 'data', 'jobs.json');

function parseReceipt() {
  const fromEnv = String(process.env.LISTING_RECEIPT_NO || '').trim();
  if (fromEnv) return fromEnv;
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--receipt') return String(process.argv[++i] || '').trim();
  }
  return '';
}

function normReceipt(s) {
  return String(s || '')
    .trim()
    .toUpperCase();
}

function collectDeleteTargets(list, receiptNorm) {
  const seedOriginIds = new Set();
  for (const j of list) {
    if (!j || typeof j !== 'object') continue;
    if (normReceipt(j.listingReceiptNo) === receiptNorm) {
      seedOriginIds.add(String(j.id ?? '').trim());
    }
  }

  const targets = [];
  const deleteIds = new Set();
  for (const j of list) {
    if (!j || typeof j !== 'object') continue;
    const id = String(j.id ?? '').trim();
    const oid = String(j.matchOriginId || '').trim();
    const rc = normReceipt(j.listingReceiptNo);
    const hit =
      rc === receiptNorm ||
      (id && seedOriginIds.has(id)) ||
      (oid && seedOriginIds.has(oid));
    if (!hit || !id || deleteIds.has(id)) continue;
    deleteIds.add(id);
    targets.push(j);
  }
  return targets;
}

async function deleteIdsFromPg(pool, ids) {
  if (!ids.length) return;
  const idText = ids.map((v) => String(v));
  await pool.query('DELETE FROM mobile_jobs_by_menu WHERE id::text = ANY($1::text[])', [idText]);
  await pool.query('DELETE FROM jobs WHERE id::text = ANY($1::text[])', [idText]);
}

async function runFileMode(opts) {
  const raw = await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]');
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');
  const targets = collectDeleteTargets(list, opts.receiptNorm);
  const removeSet = new Set(targets.map((j) => String(j.id)));
  const next = list.filter((j) => !removeSet.has(String(j?.id)));
  if (!opts.dryRun && targets.length > 0) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
  }
  return {
    mode: 'file',
    totalBefore: list.length,
    removed: targets.length,
    totalAfter: opts.dryRun ? list.length : next.length,
    sample: targets.map((j) => ({
      id: j.id,
      listingReceiptNo: j.listingReceiptNo,
      isMatchHistory: j.isMatchHistory,
      matchOriginId: j.matchOriginId,
      status: j.status,
      name: j.name,
    })),
  };
}

async function runPgMode(pool, opts) {
  const { rows } = await pool.query('SELECT id, body FROM jobs');
  const list = rows.map((r) => {
    const b = r.body && typeof r.body === 'object' ? r.body : {};
    return { ...b, id: b.id ?? r.id };
  });
  const targets = collectDeleteTargets(list, opts.receiptNorm);
  if (!opts.dryRun && targets.length > 0) {
    await deleteIdsFromPg(
      pool,
      targets.map((t) => String(t.id)),
    );
  }
  return {
    mode: 'postgres',
    totalBefore: list.length,
    removed: targets.length,
    totalAfter: opts.dryRun ? list.length : list.length - targets.length,
    sample: targets.map((j) => ({
      id: j.id,
      listingReceiptNo: j.listingReceiptNo,
      isMatchHistory: j.isMatchHistory,
      matchOriginId: j.matchOriginId,
      status: j.status,
      name: j.name,
    })),
  };
}

async function main() {
  const receipt = parseReceipt();
  const receiptNorm = normReceipt(receipt);
  if (!receiptNorm) {
    console.error(
      '사용법: LISTING_RECEIPT_NO=20260518-GTCYD6 DRY_RUN=1 node server/scripts/purge-job-by-receipt.mjs',
    );
    process.exit(2);
  }
  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_PURGE || '').trim();
  if (!dryRun && confirm !== 'by-receipt') {
    throw new Error('실제 삭제 시 CONFIRM_PURGE=by-receipt 가 필요합니다.');
  }
  const opts = { receiptNorm, dryRun };
  console.log('[purge-job-by-receipt] options', { listingReceiptNo: receipt, dryRun });

  const dsn = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  let result;
  if (dsn) {
    const pool = new pg.Pool({ connectionString: dsn, max: 3 });
    try {
      result = await runPgMode(pool, opts);
    } finally {
      await pool.end();
    }
  } else {
    console.warn('[purge-job-by-receipt] DATABASE_URL 없음 — server/data/jobs.json 모드');
    result = await runFileMode(opts);
  }
  console.log('[purge-job-by-receipt] result', result);
  if (dryRun) {
    console.log(
      '[purge-job-by-receipt] 실제 삭제: LISTING_RECEIPT_NO=%s DRY_RUN=0 CONFIRM_PURGE=by-receipt node server/scripts/purge-job-by-receipt.mjs',
      receipt,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
