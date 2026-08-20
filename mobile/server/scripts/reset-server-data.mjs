#!/usr/bin/env node
/**
 * 일꾼 Express 서버(server/index.mjs) 데이터 초기화
 *
 * 사용:
 *   node server/scripts/reset-server-data.mjs           구인 jobs만 비움, 배너는 기본값(seed)으로 복구
 *   node server/scripts/reset-server-data.mjs --empty   jobs·배너 모두 빈 배열 (완전 백지)
 *   node server/scripts/reset-server-data.mjs --jobs-only  jobs만 비움, mobile-banners-top/bottom.json 은 건드리지 않음
 *
 * ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 있으면 PostgreSQL `jobs` 테이블도 비웁니다(파일 모드와 병행).
 *
 * 인증 코드·SMS 쿨다운 등은 메모리(Map)라 서버 재시작만으로 초기화됩니다.
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  loadServerEnv,
  getDbUrl,
  createJobsPool,
  deleteAllJobsFromPg,
} from '../lib/jobsPostgresPurgeIO.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'server', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
const BANNERS_LEGACY_FILE = path.join(DATA_DIR, 'mobile-banners.json');
const BANNERS_TOP_FILE = path.join(DATA_DIR, 'mobile-banners-top.json');
const BANNERS_BOTTOM_FILE = path.join(DATA_DIR, 'mobile-banners-bottom.json');
const DEFAULT_BANNERS = path.join(DATA_DIR, 'defaults', 'mobile-banners.json');

const args = new Set(process.argv.slice(2));
const emptyAll = args.has('--empty');
const jobsOnly = args.has('--jobs-only');

async function clearJobsPostgresIfConfigured() {
  loadServerEnv();
  const dsn = getDbUrl();
  if (!dsn) return;
  const pool = createJobsPool(dsn);
  try {
    await deleteAllJobsFromPg(pool);
    console.log('[reset] mobile jobs 저장소 전부 비움 (PostgreSQL)');
  } catch (e) {
    console.warn('[reset] PostgreSQL jobs 삭제 실패:', e?.message || e);
  } finally {
    await pool.end().catch(() => {});
  }
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  await clearJobsPostgresIfConfigured();

  await fs.writeFile(JOBS_FILE, '[]\n', 'utf8');
  console.log('[reset] jobs →', JOBS_FILE, '(빈 배열)');

  if (jobsOnly) {
    console.log('[reset] mobile-banners-top/bottom.json 은 그대로 둡니다 (--jobs-only).');
  } else if (emptyAll) {
    await fs.writeFile(BANNERS_TOP_FILE, '[]\n', 'utf8');
    await fs.writeFile(BANNERS_BOTTOM_FILE, '[]\n', 'utf8');
    console.log('[reset] banners →', BANNERS_TOP_FILE, BANNERS_BOTTOM_FILE, '(빈 배열, --empty)');
  } else {
    try {
      const raw = await fs.readFile(DEFAULT_BANNERS, 'utf8');
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.banners) ? parsed.banners : [];
      const top = arr.filter((b) => b && b.position !== 'bottom');
      const bottom = arr.filter((b) => b && b.position === 'bottom');
      await fs.writeFile(BANNERS_TOP_FILE, `${JSON.stringify(top, null, 2)}\n`, 'utf8');
      await fs.writeFile(BANNERS_BOTTOM_FILE, `${JSON.stringify(bottom, null, 2)}\n`, 'utf8');
      console.log('[reset] banners →', BANNERS_TOP_FILE, BANNERS_BOTTOM_FILE, '(defaults 복사·상·하 분리)');
    } catch (e) {
      console.error('[reset] defaults/mobile-banners.json 을 읽을 수 없습니다:', e.message);
      await fs.writeFile(BANNERS_TOP_FILE, '[]\n', 'utf8');
      await fs.writeFile(BANNERS_BOTTOM_FILE, '[]\n', 'utf8');
      console.log('[reset] banners → 빈 배열로 대체했습니다.');
    }
  }

  console.log('');
  console.log('다음 단계: node 서버를 재시작하세요 (npm run server).');
  console.log('클라이언트 배너 캐시: 브라우저에서 localStorage 키 ilkkun_banners_top_v12 / bottom_v12 삭제 또는 시크릿 창으로 확인.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
