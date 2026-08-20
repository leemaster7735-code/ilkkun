#!/usr/bin/env node
/**
 * 특정 신청자(로그인 ID)의 구인·4메뉴 매칭내역(MH) 삭제 + 원글 모집인원·상태 복구.
 *
 *   # 미리보기 (leemaster4879)
 *   APPLICANT_LOGIN=leemaster4879 DRY_RUN=1 node server/scripts/purge-recruit-applicant-matches.mjs
 *
 *   # 실제 삭제
 *   APPLICANT_LOGIN=leemaster4879 DRY_RUN=0 CONFIRM_PURGE=applicant-matches node server/scripts/purge-recruit-applicant-matches.mjs
 *
 *   # 구인 MH 만
 *   APPLICANT_LOGIN=leemaster4879 MATCH_SOURCE=구인 DRY_RUN=0 CONFIRM_PURGE=applicant-matches node server/scripts/purge-recruit-applicant-matches.mjs
 *
 * env:
 *   APPLICANT_LOGIN (필수)
 *   APPLICANT_NAME   (선택, matchRequesterName 매칭용)
 *   MATCH_SOURCE     (선택: 구인|구직|일당|아르바이트)
 *   DRY_RUN=1|0
 *   CONFIRM_PURGE=applicant-matches  (실제 삭제 시 필수)
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { purgeRecruitMatchesForApplicant } from '../lib/recruitApplicantMatchPurge.mjs';
import {
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  readAllJobsFromPg,
  deleteJobFromPg,
  upsertJobToPg,
} from '../lib/jobsPostgresPurgeIO.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const JOBS_FILE = path.join(ROOT, 'server', 'data', 'jobs.json');

async function runFileMode(opts) {
  let list = JSON.parse(await fs.readFile(JOBS_FILE, 'utf8').catch(() => '[]'));
  if (!Array.isArray(list)) throw new Error('jobs.json is not array');

  const result = await purgeRecruitMatchesForApplicant({
    ...opts,
    readJobsList: async () => list,
    deleteJob: async (id) => {
      list = list.filter((j) => String(j?.id) !== String(id));
    },
    upsertJob: async (job) => {
      const id = String(job.id);
      const idx = list.findIndex((j) => String(j?.id) === id);
      if (idx >= 0) list[idx] = job;
      else list.push(job);
    },
  });

  if (!opts.dryRun && (result.removed > 0 || result.originsPatched > 0)) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
  }

  return { mode: 'file', ...result };
}

async function runPgMode(pool, opts) {
  const list = await readAllJobsFromPg(pool);
  const result = await purgeRecruitMatchesForApplicant({
    ...opts,
    readJobsList: async () => list,
    deleteJob: async (id) => {
      if (!opts.dryRun) await deleteJobFromPg(pool, id);
    },
    upsertJob: async (job) => {
      if (!opts.dryRun) await upsertJobToPg(pool, job);
    },
  });
  return { mode: 'postgres', ...result };
}

async function main() {
  loadServerEnv();
  const loginId = String(process.env.APPLICANT_LOGIN || '').trim();
  const userName = String(process.env.APPLICANT_NAME || '').trim();
  const matchSourcePage = String(process.env.MATCH_SOURCE || '').trim();
  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_PURGE || '').trim();

  if (!loginId) {
    throw new Error('APPLICANT_LOGIN 환경변수가 필요합니다. 예: APPLICANT_LOGIN=leemaster4879');
  }
  if (!dryRun && confirm !== 'applicant-matches') {
    throw new Error('실제 삭제 시 CONFIRM_PURGE=applicant-matches 가 필요합니다.');
  }

  const opts = {
    loginId,
    userName,
    matchSourcePage: matchSourcePage || undefined,
    dryRun,
  };
  console.log('[purge-recruit-applicant] options', opts);

  const dsn = getDbUrl();
  let result;
  if (dsn) {
    const pool = createJobsPool(dsn);
    try {
      result = await runPgMode(pool, opts);
    } finally {
      await pool.end();
    }
  } else {
    console.warn('[purge-recruit-applicant] DATABASE_URL 없음 — server/data/jobs.json 모드');
    result = await runFileMode(opts);
  }

  console.log('[purge-recruit-applicant] result', result);
  if (dryRun) {
    console.log(
      '[purge-recruit-applicant] 실제 삭제: APPLICANT_LOGIN=%s DRY_RUN=0 CONFIRM_PURGE=applicant-matches node server/scripts/purge-recruit-applicant-matches.mjs',
      loginId,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
