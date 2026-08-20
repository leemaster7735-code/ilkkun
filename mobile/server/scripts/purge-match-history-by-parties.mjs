#!/usr/bin/env node
/**
 * 등록자·신청자로 특정 매칭내역(MH)만 삭제 (운영 PG 전체 테이블).
 *
 *   OWNER_NAME="일꾼시스템" APPLICANT_NAME="이삼범" DRY_RUN=1 node server/scripts/purge-match-history-by-parties.mjs
 *   OWNER_NAME="일꾼시스템" APPLICANT_NAME="이삼범" DRY_RUN=0 CONFIRM_PURGE=by-parties node server/scripts/purge-match-history-by-parties.mjs
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { purgeMatchHistoryByParties } from '../lib/purgeMatchHistoryByParties.mjs';
import {
  REPO_ROOT,
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  readAllJobsFromPg,
  deleteJobFromPg,
  upsertJobToPg,
} from '../lib/jobsPostgresPurgeIO.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JOBS_FILE = path.join(REPO_ROOT, 'server', 'data', 'jobs.json');

async function readJobsFileLocal() {
  const raw = await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]');
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');
  return list;
}

async function writeJobsFileLocal(list) {
  const tmp = `${JOBS_FILE}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, JOBS_FILE);
}

async function run(opts) {
  const dbUrl = getDbUrl();
  const purgeOpts = {
    ownerName: opts.ownerName,
    ownerLogin: opts.ownerLogin,
    applicantName: opts.applicantName,
    applicantLogin: opts.applicantLogin,
    dryRun: opts.dryRun,
  };

  if (dbUrl) {
    const pool = createJobsPool(dbUrl);
    try {
      const list = await readAllJobsFromPg(pool);
      const result = await purgeMatchHistoryByParties({
        ...purgeOpts,
        readJobsList: async () => list,
        deleteJob: async (id) => {
          if (!opts.dryRun) await deleteJobFromPg(pool, id);
        },
        upsertJob: async (job) => {
          if (!opts.dryRun) await upsertJobToPg(pool, job);
        },
      });
      return { storage: 'postgres', ...result };
    } finally {
      await pool.end();
    }
  }

  console.warn('[purge-by-parties] DATABASE_URL 없음 — jobs.json 모드');
  let list = await readJobsFileLocal();
  const result = await purgeMatchHistoryByParties({
    ...purgeOpts,
    readJobsList: async () => list,
    deleteJob: async (id) => {
      list = list.filter((j) => String(j?.id) !== String(id));
    },
    upsertJob: async (job) => {
      const id = String(job.id);
      const idx = list.findIndex((j) => String(j?.id) === id);
      if (idx >= 0) list[idx] = job;
    },
  });
  if (!opts.dryRun && result.removed > 0) await writeJobsFileLocal(list);
  return { storage: 'jobs.json', ...result };
}

async function main() {
  loadServerEnv();
  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_PURGE || '').trim();
  if (!dryRun && confirm !== 'by-parties') {
    throw new Error(
      '실제 삭제: DRY_RUN=0 CONFIRM_PURGE=by-parties node server/scripts/purge-match-history-by-parties.mjs',
    );
  }

  const opts = {
    ownerName: String(process.env.OWNER_NAME || '').trim(),
    ownerLogin: String(process.env.OWNER_LOGIN || '').trim(),
    applicantName: String(process.env.APPLICANT_NAME || '').trim(),
    applicantLogin: String(process.env.APPLICANT_LOGIN || '').trim(),
    dryRun,
  };

  console.log('[purge-by-parties] options', { ...opts, pg: !!getDbUrl() });
  const result = await run(opts);
  console.log('[purge-by-parties] result', JSON.stringify(result, null, 2));

  if (dryRun) {
    console.log(
      '\n실제 삭제 후: sudo systemctl restart ilkkun-node\n  DRY_RUN=0 CONFIRM_PURGE=by-parties OWNER_NAME=... APPLICANT_NAME=... node server/scripts/purge-match-history-by-parties.mjs',
    );
    if (result.removed === 0) {
      console.warn('매칭 0건 — OWNER/APPLICANT 철자·로그인 ID 확인');
    }
  } else if (result.removed === 0) {
    process.exitCode = 2;
  }
}

main().catch((e) => {
  console.error('[purge-by-parties] failed', e);
  process.exit(1);
});
