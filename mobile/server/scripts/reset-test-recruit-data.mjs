#!/usr/bin/env node
/**
 * 반복 테스트용 — 구인·4메뉴·매칭내역 DB 초기화 (운영 PG 전체 테이블 반영).
 *
 *   # 미리보기 (기본: 구인·구직·일당·아르바이트 원글+MH 전부)
 *   DRY_RUN=1 node server/scripts/reset-test-recruit-data.mjs
 *
 *   # 실제 삭제
 *   DRY_RUN=0 CONFIRM_RESET=test-recruit node server/scripts/reset-test-recruit-data.mjs
 *
 *   # 매칭내역(MH)만 지우기
 *   SCOPE=mh DRY_RUN=0 CONFIRM_RESET=test-recruit node server/scripts/reset-test-recruit-data.mjs
 *
 * env: ILKKUN_DATABASE_URL 또는 DATABASE_URL (.env / server/.env)
 * 이후: sudo systemctl restart ilkkun-node
 * 앱: 매칭내역·구인 탭 나갔다 들어가기 (APK는 앱 데이터 삭제 또는 재설치 권장)
 */
import fs from 'fs/promises';
import path from 'path';
import {
  REPO_ROOT,
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  describeJobsStorage,
  deleteAllJobsFromPg,
  countMatchHistoryInPg,
} from '../lib/jobsPostgresPurgeIO.mjs';
import { purgeRecruitTestData } from '../lib/purgeRecruitTestData.mjs';

const JOBS_FILE = path.join(REPO_ROOT, 'server', 'data', 'jobs.json');

async function resetJobsJsonFile() {
  const tmp = `${JOBS_FILE}.tmp`;
  await fs.writeFile(tmp, '[]\n', 'utf8');
  await fs.rename(tmp, JOBS_FILE);
}

async function main() {
  loadServerEnv();
  const dryRun = String(process.env.DRY_RUN ?? '1').trim() !== '0';
  const confirm = String(process.env.CONFIRM_RESET || '').trim();
  const scope = String(process.env.SCOPE || 'recruit').trim();

  if (!dryRun && confirm !== 'test-recruit') {
    throw new Error(
      '실제 삭제: DRY_RUN=0 CONFIRM_RESET=test-recruit node server/scripts/reset-test-recruit-data.mjs',
    );
  }

  const dbUrl = getDbUrl();
  console.log('[reset-test-recruit] options', { dryRun, scope, pg: !!dbUrl });

  if (!dbUrl) {
    if (!dryRun) await resetJobsJsonFile();
    console.warn(
      '[reset-test-recruit] ILKKUN_DATABASE_URL / DATABASE_URL 없음 — server/data/jobs.json 만 대상 (운영 PostgreSQL 아님)',
    );
    console.warn(
      '[reset-test-recruit] 운영 DB: 서버 .env 에 URL 있음 → PC에서 .\\deploy\\reset-test-recruit-data-from-pc.ps1',
    );
    return;
  }

  const pool = createJobsPool(dbUrl);
  try {
    const storage = await describeJobsStorage(pool);
    console.log('[reset-test-recruit] storage', storage);

    if (scope === 'all-jobs') {
      if (!dryRun) await deleteAllJobsFromPg(pool);
      console.log('[reset-test-recruit] all jobs tables cleared');
      return;
    }

    const result = await purgeRecruitTestData({ pool, dryRun, scope });
    console.log('[reset-test-recruit] result', JSON.stringify(result, null, 2));

    if (!dryRun) {
      const mhLeft = await countMatchHistoryInPg(pool);
      console.log('[reset-test-recruit] verify mh remaining in DB', mhLeft);
    }
  } finally {
    await pool.end();
  }

  if (!dryRun) {
    await resetJobsJsonFile().catch(() => {});
    console.log('\n완료. sudo systemctl restart ilkkun-node 후 앱 새로고침.');
  } else {
    console.log('\n실제 삭제: DRY_RUN=0 CONFIRM_RESET=test-recruit node server/scripts/reset-test-recruit-data.mjs');
  }
}

main().catch((e) => {
  console.error('[reset-test-recruit] failed', e);
  process.exit(1);
});
