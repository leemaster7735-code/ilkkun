#!/usr/bin/env node
/**
 * `recruitUiCanonical.ts` ↔ `mobile/services/recruitMenu/recruitUiCanonical.mjs` 문자열·Set 동기화 검증.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getMonorepoRoot } from './lib/contractArrayKeys.mjs';

const root = getMonorepoRoot();
const tsPath = path.join(root, 'packages', 'ilkkun-api', 'src', 'contract', 'recruitUiCanonical.ts');
const mjsPath = path.join(root, 'mobile', 'services', 'recruitMenu', 'recruitUiCanonical.mjs');

function extractStringConsts(src, names) {
  const out = {};
  for (const name of names) {
    const re = new RegExp(`${name}:\\s*'([^']*)'`, 'g');
    let m;
    const vals = [];
    while ((m = re.exec(src)) !== null) vals.push(m[1]);
    if (vals.length) out[name] = vals;
  }
  return out;
}

function extractSetBlock(src, constName) {
  const start = src.indexOf(`export const ${constName}`);
  if (start < 0) return null;
  const slice = src.slice(start, start + 1200);
  const m = slice.match(/new Set\(\[([\s\S]*?)\]\)/);
  if (!m) return null;
  return m[1]
    .replace(/RECRUIT_DB_STATUS\.\w+/g, (tok) => {
      const key = tok.replace('RECRUIT_DB_STATUS.', '');
      const km = src.match(new RegExp(`${key}:\\s*'([^']*)'`));
      return km ? `'${km[1]}'` : tok;
    })
    .replace(/\.\.\.RECRUIT_MATCH_PROGRESS_STATUS_SET/g, '')
    .split(',')
    .map((s) => s.replace(/['"\s]/g, ''))
    .filter(Boolean);
}

try {
  const ts = fs.readFileSync(tsPath, 'utf8');
  const mjs = fs.readFileSync(mjsPath, 'utf8');

  const keys = [
    'ORIGIN_GUIN_IDLE',
    'ORIGIN_SEEKER_IDLE',
    'ORIGIN_MATCHING',
    'MH_GUIN_PROGRESS',
    'MH_SEEKER_PROGRESS',
  ];
  const tsStatus = extractStringConsts(ts, keys);
  const mjsStatus = extractStringConsts(mjs, keys);
  for (const k of keys) {
    if (tsStatus[k]?.[0] !== mjsStatus[k]?.[0]) {
      console.error(`[verify-recruit-ui-contract] RECRUIT_DB_STATUS.${k} 불일치`);
      console.error('  ts:', tsStatus[k]?.[0], 'mjs:', mjsStatus[k]?.[0]);
      process.exit(1);
    }
  }

  if (!ts.includes("GUIN: '구인'") || !mjs.includes("GUIN: '구인'")) {
    console.error('[verify-recruit-ui-contract] RECRUIT_PAGE_TITLE.GUIN 누락');
    process.exit(1);
  }

  const tsLive = extractSetBlock(ts, 'RECRUIT_LIVE_MATCH_ACTIVE_STATUSES');
  const mjsLive = extractSetBlock(mjs, 'RECRUIT_LIVE_MATCH_ACTIVE_STATUSES');
  if (tsLive && mjsLive) {
    const a = [...tsLive].sort().join('|');
    const b = [...mjsLive].sort().join('|');
    if (a !== b) {
      console.error('[verify-recruit-ui-contract] RECRUIT_LIVE_MATCH_ACTIVE_STATUSES 불일치');
      process.exit(1);
    }
  }

  if (!mjs.includes('export function adminRecruitLiveDisplayStatus')) {
    console.error('[verify-recruit-ui-contract] mjs 에 adminRecruitLiveDisplayStatus 없음');
    process.exit(1);
  }

  if (!mjs.includes('export function isRecruitAdminLiveMatchingListVisible')) {
    console.error('[verify-recruit-ui-contract] mjs 에 isRecruitAdminLiveMatchingListVisible 없음');
    process.exit(1);
  }

  if (!mjs.includes('export function isRecruitOriginDoneForLiveList')) {
    console.error('[verify-recruit-ui-contract] mjs 에 isRecruitOriginDoneForLiveList 없음');
    process.exit(1);
  }

  console.log('[verify-recruit-ui-contract] OK');
} catch (e) {
  console.error('[verify-recruit-ui-contract]', e instanceof Error ? e.message : e);
  process.exit(1);
}
