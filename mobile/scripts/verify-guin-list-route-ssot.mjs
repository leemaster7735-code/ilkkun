#!/usr/bin/env node
/**
 * GET /api/guin — 구인 전용 handleGuinPublicListGet 강제 (공용 jobsRoutes 목록 금지).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const guinRoutes = fs.readFileSync(
  path.join(__dirname, '../server/lib/routes/guinRoutes.mjs'),
  'utf8',
);

const errors = [];
if (/handlePublicJobsListRoute/.test(guinRoutes)) {
  errors.push('guinRoutes.mjs must not use handlePublicJobsListRoute (menu isolation)');
}
if (!/handleGuinPublicListGet/.test(guinRoutes)) {
  errors.push('guinRoutes.mjs must use handleGuinPublicListGet');
}

const handlerPath = path.join(__dirname, '../server/lib/guin/handleGuinPublicListGet.mjs');
if (!fs.existsSync(handlerPath)) {
  errors.push('missing server/lib/guin/handleGuinPublicListGet.mjs');
} else {
  const handler = fs.readFileSync(handlerPath, 'utf8');
  if (/readRecruitMenuLiveListSsot/.test(handler)) {
    errors.push('handleGuinPublicListGet must not scan 4-menu live SSOT');
  }
  if (/readJobsFile/.test(handler)) {
    errors.push('handleGuinPublicListGet must not fall back to readJobsFile');
  }
  if (!/readGuinJobsList/.test(handler)) {
    errors.push('handleGuinPublicListGet must read via readGuinJobsList');
  }
}

const dbOps = fs.readFileSync(
  path.join(__dirname, '../server/lib/guin/guinDbOps.mjs'),
  'utf8',
);
if (!/mobile_jobs_guin/.test(dbOps)) {
  errors.push('guinDbOps must query mobile_jobs_guin');
}
if (/mobile_jobs_search|mobile_jobs_daily|mobile_jobs_alba|mobile_jobs_errand/.test(dbOps)) {
  errors.push('guinDbOps must not query other menu tables');
}

if (errors.length) {
  console.error('[verify-guin-list-route-ssot] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('[verify-guin-list-route-ssot] OK');
