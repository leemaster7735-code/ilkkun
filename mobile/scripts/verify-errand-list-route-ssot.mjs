#!/usr/bin/env node
/**
 * GET /api/errand — 심부름 전용 handleErrandPublicListGet 강제 (다른 메뉴 공용 핸들러 금지).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const errandRoutes = fs.readFileSync(
  path.join(__dirname, '../server/lib/routes/errandRoutes.mjs'),
  'utf8',
);

const errors = [];
if (/handlePublicJobsListRoute/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must not use handlePublicJobsListRoute (menu isolation)');
}
if (/handlePostJobsCreate/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must not use shared handlePostJobsCreate');
}
if (/patchJobHandler/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must not use shared patchJobHandler');
}
if (/deleteJobHandler/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must not use shared deleteJobHandler');
}
if (!/handleErrandPublicListGet/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must use handleErrandPublicListGet');
}
if (!/handleErrandMatchListGet/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must use handleErrandMatchListGet');
}
if (!/bindErrandMatchCreate/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must use bindErrandMatchCreate');
}
if (!/bindErrandMatchPatch/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must use bindErrandMatchPatch');
}

const handlerPath = path.join(__dirname, '../server/lib/errand/handleErrandPublicListGet.mjs');
if (!fs.existsSync(handlerPath)) {
  errors.push('missing server/lib/errand/handleErrandPublicListGet.mjs');
}

if (errors.length) {
  console.error('[verify-errand-list-route-ssot] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('[verify-errand-list-route-ssot] OK');
