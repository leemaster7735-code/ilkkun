#!/usr/bin/env node
/**
 * 이름(또는 title) 일치로 jobs 행을 강제 삭제합니다.
 *
 * 사용 예 (mobile 루트):
 *   # 운영 DB(PG): .env 에 ILKKUN_DATABASE_URL 또는 DATABASE_URL 가 있으면 자동으로 PG 모드
 *   node server/scripts/purge-job-by-name.mjs --name "일꾼시스템"
 *
 *   # dry-run (실제 삭제 안 함, 매칭 결과만 출력)
 *   node server/scripts/purge-job-by-name.mjs --name "일꾼시스템" --dry-run
 *
 *   # 부분 일치(기본은 정확 일치). 공백/특수문자는 정규화 후 비교.
 *   node server/scripts/purge-job-by-name.mjs --name "일꾼" --contains
 *
 * 옵션:
 *   --name <text>       이름 또는 title 매치 문자열 (필수)
 *   --contains          포함 매칭(미지정 시 정확 일치)
 *   --dry-run           삭제 없이 매칭 결과만 출력
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const JOBS_FILE = path.join(ROOT, 'server', 'data', 'jobs.json');

function parseArgs(argv) {
  /** PowerShell 등에서 한글 인자가 깨질 수 있어 env 값을 우선합니다. */
  const out = {
    name: String(process.env.JOB_NAME || '').trim(),
    contains: String(process.env.JOB_CONTAINS || '').trim() === '1',
    dryRun: String(process.env.DRY_RUN || '').trim() === '1',
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--name') out.name = String(argv[++i] || '').trim();
    else if (a === '--contains') out.contains = true;
    else if (a === '--dry-run' || a === '--dryRun') out.dryRun = true;
  }
  return out;
}

function norm(s) {
  return String(s ?? '').replace(/\s+/g, '').trim();
}

function matches(job, needle, contains) {
  if (!job || typeof job !== 'object') return false;
  const n = norm(needle);
  if (!n) return false;
  const cands = [job.name, job.title, job.storeName, job.businessName, job.tradeName];
  for (const c of cands) {
    const v = norm(c);
    if (!v) continue;
    if (contains ? v.includes(n) : v === n) return true;
  }
  return false;
}

async function runFileMode({ name, contains, dryRun }) {
  const raw = await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]');
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');
  const targets = list.filter((j) => matches(j, name, contains));
  const removeIds = new Set(targets.map((j) => String(j.id)));
  const next = list.filter((j) => !removeIds.has(String(j?.id)));
  if (!dryRun && targets.length > 0) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
  }
  return {
    mode: 'file',
    totalBefore: list.length,
    removed: targets.length,
    totalAfter: dryRun ? list.length : next.length,
    sample: targets.slice(0, 20).map((j) => ({ id: j.id, name: j.name, title: j.title, category: j.category, type: j.type })),
  };
}

async function runPgMode(pool, { name, contains, dryRun }) {
  const { rows } = await pool.query('SELECT id, body FROM jobs');
  const targets = [];
  for (const row of rows) {
    const b = row.body && typeof row.body === 'object' ? row.body : null;
    if (!b) continue;
    if (matches(b, name, contains)) targets.push({ rowId: row.id, body: b });
  }
  if (!dryRun && targets.length > 0) {
    const ids = targets.map((t) => String(t.rowId));
    await pool.query('DELETE FROM jobs WHERE id::text = ANY($1::text[])', [ids]);
  }
  return {
    mode: 'postgres',
    totalBefore: rows.length,
    removed: targets.length,
    totalAfter: dryRun ? rows.length : rows.length - targets.length,
    sample: targets.slice(0, 20).map((t) => ({
      id: t.body.id,
      name: t.body.name,
      title: t.body.title,
      category: t.body.category,
      type: t.body.type,
    })),
  };
}

async function main() {
  const opts = parseArgs(process.argv);
  if (!opts.name) {
    console.error('사용법: node server/scripts/purge-job-by-name.mjs --name "이름" [--contains] [--dry-run]');
    process.exit(2);
  }
  console.log('[purge-job-by-name] options', opts);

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
  console.log('[purge-job-by-name] result', result);
}

main().catch((e) => {
  console.error('[purge-job-by-name] failed', e);
  process.exit(1);
});
