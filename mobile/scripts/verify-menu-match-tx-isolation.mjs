#!/usr/bin/env node
/**
 * 매칭 PG 트랜잭션 — 메뉴 폴더 전용. 공용 match*TxCore / jobToMenuKey 테이블 라우팅 금지.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const lib = path.join(__dirname, '../server/lib');

const FORBIDDEN_CORES = [
  'match/matchConfirmTxCore.mjs',
  'match/matchCancelTxCore.mjs',
  'match/matchFinalizeTxCore.mjs',
  'match/tradeListingMatchCancelTxCore.mjs',
];

const MENU_TX = [
  {
    id: 'guin',
    files: ['guin/guinMatchConfirmPg.mjs', 'guin/guinMatchCancelPg.mjs', 'guin/guinMatchFinalizePg.mjs'],
    tables: ['mobile_jobs_guin', 'mobile_jobs_guin_match'],
  },
  {
    id: 'gujik',
    files: ['gujik/gujikMatchConfirmPg.mjs', 'gujik/gujikMatchCancelPg.mjs', 'gujik/gujikMatchFinalizePg.mjs'],
    tables: ['mobile_jobs_gujik', 'mobile_jobs_gujik_match'],
  },
  {
    id: 'daily',
    files: ['daily/dailyMatchConfirmPg.mjs', 'daily/dailyMatchCancelPg.mjs', 'daily/dailyMatchFinalizePg.mjs'],
    tables: ['mobile_jobs_daily', 'mobile_jobs_daily_match'],
  },
  {
    id: 'alba',
    files: ['alba/albaMatchConfirmPg.mjs', 'alba/albaMatchCancelPg.mjs', 'alba/albaMatchFinalizePg.mjs'],
    tables: ['mobile_jobs_alba', 'mobile_jobs_alba_match'],
  },
  {
    id: 'store',
    files: [
      'store/storeMatchConfirmPg.mjs',
      'store/storeMatchCancelPg.mjs',
      'store/storeMatchCompletePg.mjs',
    ],
    tables: ['mobile_jobs_store', 'mobile_jobs_store_match'],
  },
  {
    id: 'errand',
    files: ['errand/errandJobTxStorage.mjs', 'errand/errandMatchCancelPg.mjs', 'errand/errandListingDb.mjs'],
    tables: ['mobile_jobs_errand', 'mobile_jobs_errand_match'],
  },
];

const FORBIDDEN_IMPORT = /match\/match(Confirm|Cancel|Finalize)TxCore|tradeListingMatchCancelTxCore/;
const FORBIDDEN_FIELD_ROUTE = /jobToMenuKey\s*\(/;

const errors = [];

for (const rel of FORBIDDEN_CORES) {
  if (fs.existsSync(path.join(lib, rel))) {
    errors.push(`${rel} must be removed (menu match Tx cores are split)`);
  }
}

for (const m of MENU_TX) {
  for (const rel of m.files) {
    const fp = path.join(lib, rel);
    if (!fs.existsSync(fp)) {
      errors.push(`${m.id}: missing ${rel}`);
      continue;
    }
    const src = fs.readFileSync(fp, 'utf8');
    if (FORBIDDEN_IMPORT.test(src)) {
      errors.push(`${rel}: must not import shared match*TxCore`);
    }
    if (FORBIDDEN_FIELD_ROUTE.test(src)) {
      errors.push(`${rel}: must not call jobToMenuKey (table routing)`);
    }
    if (m.id === 'errand' && rel.includes('errandListingDb') && /guinMatchConfirmPg/.test(src)) {
      errors.push(`${rel}: must not import guinMatchConfirmPg`);
    }
    if (rel.includes('errandMatchCancelPg') && !/errandJobTx/.test(src)) {
      errors.push(`${rel}: must use errandJobTx`);
    }
    const bakesTables =
      /Match(Confirm|Cancel|Finalize|Complete)Pg/.test(rel) || rel.includes('JobTxStorage');
    if (bakesTables && m.id !== 'errand') {
      for (const table of m.tables) {
        if (!src.includes(table)) {
          errors.push(`${rel}: must bake table ${table}`);
        }
      }
    }
    if (rel.includes('JobTxStorage')) {
      for (const table of m.tables) {
        if (!src.includes(table)) {
          errors.push(`${rel}: must bake table ${table}`);
        }
      }
    }
  }
}

if (errors.length) {
  console.error('[verify-menu-match-tx-isolation] FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('[verify-menu-match-tx-isolation] OK — match Tx uses baked menu tables only');
