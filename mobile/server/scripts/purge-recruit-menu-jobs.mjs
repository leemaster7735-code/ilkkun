#!/usr/bin/env node
/**
 * 구인·구직·일당·아르바이트 관련 jobs 행 DB 일괄 삭제 (원글 + 매칭내역 MH).
 * 운영 PG: mobile_jobs_* 격리·by_menu·legacy 전부 반영.
 *
 *   DRY_RUN=1 node server/scripts/purge-recruit-menu-jobs.mjs
 *   DRY_RUN=0 CONFIRM_PURGE=recruit-menu node server/scripts/purge-recruit-menu-jobs.mjs
 *
 * 옵션(env): BEFORE=<ISO> 해당 시각 이전 createdAt 만
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { isRecruitTestJob } from '../lib/purgeRecruitTestData.mjs';
import {
  REPO_ROOT,
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  readAllJobsFromPg,
  deleteJobFromPg,
  describeJobsStorage,
} from '../lib/jobsPostgresPurgeIO.mjs';

const JOBS_FILE = path.join(REPO_ROOT, 'server', 'data', 'jobs.json');

function beforeOk(body, beforeMs) {
  if (!Number.isFinite(beforeMs)) return true;
  const createdMs = new Date(String(body.createdAt || body.date || '')).getTime();
  return Number.isFinite(createdMs) && createdMs < beforeMs;
}

async function runFileMode(opts) {
  const raw = await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]');
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');
  const targets = list.filter(
    (j) => isRecruitTestJob(j) && beforeOk(j, opts.beforeMs),
  );
  const removeSet = new Set(targets.map((j) => String(j.id)));
  const next = list.filter((j) => !removeSet.has(String(j?.id)));
  if (!opts.dryRun && targets.length > 0) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
  }
  return {
    totalBefore: list.length,
    removed: targets.length,
    totalAfter: opts.dryRun ? list.length : next.length,
    sample: targets.slice(0, 15),
  };
}

async function runPgMode(pool, opts) {
  const list = await readAllJobsFromPg(pool);
  const targets = list.filter(
    (j) => isRecruitTestJob(j) && beforeOk(j, opts.beforeMs),
  );
  if (!opts.dryRun) {
    for (const j of targets) {
      await deleteJobFromPg(pool, String(j.id));
    }
  }
  return {
    totalBefore: list.length,
    removed: targets.length,
    totalAfter: opts.dryRun ? list.length : list.length - targets.length,
    sample: targets.slice(0, 15).map((j) => ({
      id: j.id,
      category: j.category,
      isMatchHistory: j.isMatchHistory,
      matchOriginId: j.matchOriginId,
      status: j.status,
      createdAt: j.createdAt,
    })),
  };
}

async function main() {
  loadServerEnv();
  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_PURGE || '').trim();
  const beforeRaw = String(process.env.BEFORE || '').trim();
  const beforeMs = beforeRaw ? new Date(beforeRaw).getTime() : NaN;
  if (beforeRaw && !Number.isFinite(beforeMs)) {
    throw new Error('BEFORE must be ISO date');
  }
  if (!dryRun && confirm !== 'recruit-menu') {
    throw new Error('실제 삭제 시 CONFIRM_PURGE=recruit-menu 가 필요합니다.');
  }
  const opts = { dryRun, beforeMs };
  console.log('[purge-recruit-menu] options', { dryRun, beforeRaw: beforeRaw || '(all)' });

  const dsn = getDbUrl();
  let result;
  if (dsn) {
    const pool = createJobsPool(dsn);
    try {
      console.log('[purge-recruit-menu] storage', await describeJobsStorage(pool));
      result = await runPgMode(pool, opts);
    } finally {
      await pool.end();
    }
  } else {
    console.warn('[purge-recruit-menu] DATABASE_URL 없음 — server/data/jobs.json 모드');
    result = await runFileMode(opts);
  }
  console.log('[purge-recruit-menu] result', result);
  if (dryRun) {
    console.log(
      '[purge-recruit-menu] 실제 삭제: DRY_RUN=0 CONFIRM_PURGE=recruit-menu node server/scripts/purge-recruit-menu-jobs.mjs',
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
