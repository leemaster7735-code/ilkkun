#!/usr/bin/env node
/**
 * 메뉴 매칭 HTTP — MATCH_JOBS / JOBS.MATCH_* / 레거시 /jobs/match* 경로 금지.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const services = path.join(__dirname, '../services');
const MENUS = ['guin', 'gujik', 'daily', 'alba', 'errand', 'auction', 'storeTransfer'];

const FORBIDDEN = [
  { re: /ENDPOINTS\.MATCH_JOBS/, label: 'ENDPOINTS.MATCH_JOBS' },
  { re: /ENDPOINTS\.JOBS\.MATCH_/, label: 'ENDPOINTS.JOBS.MATCH_*' },
  { re: /['"`]\/jobs\/matches/, label: "quoted /jobs/matches" },
  { re: /['"`]\/jobs\/match-/, label: "quoted /jobs/match-*" },
  { re: /['"`]\/jobs\/store-match/, label: "quoted /jobs/store-match*" },
  { re: /postMatchWithPathFallback/, label: 'postMatchWithPathFallback' },
  { re: /postRecruitMatchWithPathFallback/, label: 'postRecruitMatchWithPathFallback' },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) walk(fp, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(fp);
  }
  return out;
}

const errors = [];
for (const menu of MENUS) {
  for (const fp of walk(path.join(services, menu))) {
    const rel = path.relative(path.join(__dirname, '..'), fp).replace(/\\/g, '/');
    const text = fs.readFileSync(fp, 'utf8');
    for (const { re, label } of FORBIDDEN) {
      if (re.test(text)) errors.push(`${rel}: forbidden ${label}`);
    }
  }
}

const errandRoutes = fs.readFileSync(
  path.join(__dirname, '../server/lib/routes/errandRoutes.mjs'),
  'utf8',
);
if (!/bindErrandMatchCancel/.test(errandRoutes)) {
  errors.push('errandRoutes.mjs must mount bindErrandMatchCancel');
}
const storeRoutes = fs.readFileSync(
  path.join(__dirname, '../server/lib/routes/storeTransferRoutes.mjs'),
  'utf8',
);
if (!/createStoreMatchActionRouter/.test(storeRoutes)) {
  errors.push('storeTransferRoutes.mjs must mount createStoreMatchActionRouter');
}

if (errors.length) {
  console.error('[verify-menu-match-http-isolation] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('[verify-menu-match-http-isolation] OK — menu match POST uses dedicated paths only');
