#!/usr/bin/env node
/**
 * 매칭내역(MH) 행 전부 DB 삭제 + 연결 원글 모집·매칭 상태 초기화.
 * 운영 PG: mobile_jobs_unified_v / mobile_jobs_by_menu / 격리 테이블 전부 반영.
 *
 *   DRY_RUN=1 node server/scripts/purge-match-history-all.mjs
 *   DRY_RUN=0 CONFIRM_PURGE=match-history-all node server/scripts/purge-match-history-all.mjs
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { purgeAllMatchHistory } from '../lib/purgeAllMatchHistory.mjs';
import {
  REPO_ROOT,
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  readAllJobsFromPg,
  deleteJobFromPg,
  upsertJobToPg,
  countMatchHistoryInPg,
  describeJobsStorage,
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

async function runFileMode(opts) {
  const list = await readJobsFileLocal();
  const mhBefore = list.filter((j) => j?.isMatchHistory === true).length;
  const result = await purgeAllMatchHistory({
    dryRun: opts.dryRun,
    readJobsList: async () => list,
    deleteJob: async (id) => {
      const idx = list.findIndex((j) => String(j?.id) === String(id));
      if (idx >= 0) list.splice(idx, 1);
    },
    upsertJob: async (job) => {
      const id = String(job.id);
      const idx = list.findIndex((j) => String(j?.id) === id);
      if (idx >= 0) list[idx] = { ...list[idx], ...job };
    },
  });
  if (!opts.dryRun) await writeJobsFileLocal(list);
  const mhAfter = list.filter((j) => j?.isMatchHistory === true).length;
  return {
    ...result,
    storage: 'jobs.json',
    mhBefore,
    mhAfter,
    totalJobs: list.length,
  };
}

async function runPgMode(pool, opts) {
  const storage = await describeJobsStorage(pool);
  const mhBefore = await countMatchHistoryInPg(pool);
  const list = await readAllJobsFromPg(pool);

  const result = await purgeAllMatchHistory({
    dryRun: opts.dryRun,
    readJobsList: async () => list,
    deleteJob: async (id) => {
      if (!opts.dryRun) await deleteJobFromPg(pool, id);
    },
    upsertJob: async (job) => {
      if (!opts.dryRun) await upsertJobToPg(pool, job);
    },
  });

  const mhAfter = opts.dryRun ? mhBefore - result.removed : await countMatchHistoryInPg(pool);

  return {
    ...result,
    storage,
    mhBefore,
    mhAfter,
    totalJobs: opts.dryRun ? list.length : list.length - result.removed,
  };
}

async function main() {
  loadServerEnv();

  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_PURGE || '').trim();
  if (!dryRun && confirm !== 'match-history-all') {
    throw new Error(
      '실제 삭제: DRY_RUN=0 CONFIRM_PURGE=match-history-all node server/scripts/purge-match-history-all.mjs',
    );
  }

  const dbUrl = getDbUrl();
  console.log('[purge-match-history-all] options', {
    dryRun,
    pg: !!dbUrl,
    cwd: process.cwd(),
    envLoadedFrom: REPO_ROOT,
  });

  let result;
  if (dbUrl) {
    const pool = createJobsPool(dbUrl);
    try {
      result = await runPgMode(pool, { dryRun });
    } finally {
      await pool.end();
    }
  } else {
    console.warn(
      '[purge-match-history-all] DATABASE_URL/ILKKUN_DATABASE_URL 없음 — server/data/jobs.json 만 대상 (운영 DB 아님)',
    );
    result = await runFileMode({ dryRun });
  }

  console.log('[purge-match-history-all] result', JSON.stringify(result, null, 2));

  if (dryRun) {
    console.log(
      '\n실제 삭제:\n  DRY_RUN=0 CONFIRM_PURGE=match-history-all node server/scripts/purge-match-history-all.mjs\n  sudo systemctl restart ilkkun-node',
    );
  } else if (result.mhAfter > 0) {
    console.warn(
      `\n경고: 삭제 후에도 MH ${result.mhAfter}건 남음 — storage 설정·다른 DB URL 확인`,
    );
    process.exitCode = 2;
  } else {
    console.log('\n완료: 매칭내역(MH) 0건. sudo systemctl restart ilkkun-node 후 앱 새로고침.');
  }
}

main().catch((e) => {
  console.error('[purge-match-history-all] failed', e);
  process.exit(1);
});
