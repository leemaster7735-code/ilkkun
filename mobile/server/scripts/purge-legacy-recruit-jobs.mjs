#!/usr/bin/env node
/**
 * 레거시 구인 글(소유자 ID 누락)을 일괄 정리합니다.
 *
 * 사용 예:
 *   # 미리보기
 *   DRY_RUN=1 BEFORE=2026-04-29T00:00:00+09:00 node server/scripts/purge-legacy-recruit-jobs.mjs
 *
 *   # 실제 삭제
 *   BEFORE=2026-04-29T00:00:00+09:00 node server/scripts/purge-legacy-recruit-jobs.mjs
 *
 * 옵션(env):
 *   DRY_RUN=1               미리보기
 *   BEFORE=<ISO_DATE>       해당 시각 이전만 대상
 *   INCLUDE_ERRAND=1        심부름 카테고리도 포함
 *   ONLY_MISSING_OWNER=0    소유자 누락 제한 해제(주의)
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'server', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');

function hasText(v) {
  return String(v ?? '').trim() !== '';
}

function isTarget(job, { beforeMs, includeErrand, onlyMissingOwner }) {
  if (!job || typeof job !== 'object') return false;
  if (String(job.type || 'posting') !== 'posting') return false;
  if (!includeErrand && isErrandCategoryRow(job)) return false;
  if (onlyMissingOwner && (hasText(job.userId) || hasText(job.authorUserId))) return false;
  if (Number.isFinite(beforeMs)) {
    const createdMs = new Date(String(job.createdAt || job.date || '')).getTime();
    if (!Number.isFinite(createdMs) || createdMs >= beforeMs) return false;
  }
  return true;
}

async function runFileMode(opts) {
  const raw = await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]');
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');
  const targets = list.filter((j) => isTarget(j, opts));
  const removeSet = new Set(targets.map((j) => String(j.id)));
  const next = list.filter((j) => !removeSet.has(String(j?.id)));
  if (!opts.dryRun && targets.length > 0) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
  }
  return { totalBefore: list.length, removed: targets.length, totalAfter: opts.dryRun ? list.length : next.length, sample: targets.slice(0, 20) };
}

async function runPgMode(pool, opts) {
  const { rows } = await pool.query('SELECT id, body FROM jobs ORDER BY updated_at DESC NULLS LAST, id DESC');
  const targets = [];
  for (const row of rows) {
    const b = row.body && typeof row.body === 'object' ? row.body : null;
    if (!b) continue;
    if (isTarget(b, opts)) targets.push({ rowId: row.id, body: b });
  }
  if (!opts.dryRun && targets.length > 0) {
    const ids = targets.map((t) => t.rowId);
    await pool.query('DELETE FROM jobs WHERE id::text = ANY($1::text[])', [ids.map((v) => String(v))]);
  }
  return {
    totalBefore: rows.length,
    removed: targets.length,
    totalAfter: opts.dryRun ? rows.length : rows.length - targets.length,
    sample: targets.slice(0, 20).map((t) => t.body),
  };
}

async function main() {
  const dryRun = String(process.env.DRY_RUN || '').trim() === '1';
  const includeErrand = String(process.env.INCLUDE_ERRAND || '').trim() === '1';
  const onlyMissingOwner = String(process.env.ONLY_MISSING_OWNER || '1').trim() !== '0';
  const beforeRaw = String(process.env.BEFORE || '').trim();
  const beforeMs = beforeRaw ? new Date(beforeRaw).getTime() : NaN;
  if (beforeRaw && !Number.isFinite(beforeMs)) {
    throw new Error('BEFORE must be ISO date');
  }
  const opts = { dryRun, includeErrand, onlyMissingOwner, beforeMs };
  console.log('[purge-legacy-recruit] options', { ...opts, beforeRaw });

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
    result = await runFileMode(opts);
  }

  console.log('[purge-legacy-recruit] result', {
    ...result,
    sample: result.sample.map((j) => ({
      id: j.id,
      category: j.category,
      userId: j.userId ?? null,
      authorUserId: j.authorUserId ?? null,
      createdAt: j.createdAt ?? null,
    })),
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

