/**
 * jobToMenuKey — 메뉴별 물리 테이블 라우팅 (원글·매칭내역 분리).
 * 캐노니컬 id: guin · gujik · daily · alba · store · auction · errand
 */
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';
import { canonicalizeMenuId, canonicalSpec, MENU_CANONICAL } from './menuCanonical.mjs';

/** 원글(목록) 메뉴 키 — 캐노니컬 + 레거시 별칭 */
export const MOBILE_JOB_ORIGIN_MENU_KEYS = [
  'guin',
  'gujik',
  'daily',
  'alba',
  'store',
  'auction',
  'errand',
  'recruit',
  'search',
  'storeTransfer',
  'closeout',
];

/** 매칭내역(MH) 메뉴 키 */
export const MOBILE_JOB_MATCH_MENU_KEYS = [
  'guin_match',
  'gujik_match',
  'daily_match',
  'alba_match',
  'errand_match',
  'auction_match',
  'store_match',
  'recruit_match',
  'search_match',
  'closeout_match',
  'storeTransfer_match',
];

/** @deprecated 레거시 공용 MH 테이블 — 마이그레이션 후 읽기 폴백만 */
export const LEGACY_MATCH_MENU_KEY = 'match';

export const MOBILE_JOB_MENU_KEYS = [
  ...MOBILE_JOB_ORIGIN_MENU_KEYS,
  ...MOBILE_JOB_MATCH_MENU_KEYS,
  LEGACY_MATCH_MENU_KEY,
];

const ORIGIN_TO_MATCH = {
  guin: 'guin_match',
  recruit: 'guin_match',
  gujik: 'gujik_match',
  search: 'gujik_match',
  daily: 'daily_match',
  alba: 'alba_match',
  errand: 'errand_match',
  auction: 'auction_match',
  closeout: 'auction_match',
  store: 'store_match',
  storeTransfer: 'store_match',
};

export function matchMenuKeyForOriginMenuKey(originMenuKey) {
  const k = String(originMenuKey || '').trim();
  return ORIGIN_TO_MATCH[k] || LEGACY_MATCH_MENU_KEY;
}

export function matchMenuKeyForSourcePage(sourcePage) {
  return matchMenuKeyForOriginMenuKey(originMenuKeyFromPageLabel(sourcePage));
}

export function isMatchMenuKey(menuKey) {
  const k = String(menuKey || '').trim();
  if (k === LEGACY_MATCH_MENU_KEY) return true;
  return MOBILE_JOB_MATCH_MENU_KEYS.includes(k) || k.endsWith('_match');
}

export function originMenuKeyFromPageLabel(pageLabel) {
  const c = String(pageLabel || '').trim();
  if (c === '구인') return 'guin';
  if (c === '구직') return 'gujik';
  if (c === '일당') return 'daily';
  if (c === '아르바이트') return 'alba';
  if (c === '심부름' || c === '심부룸') return 'errand';
  if (c === '부동산' || c === '매장 양도양수') return 'store';
  if (c === '폐업제품' || c === '상품판매' || c === '상품경매') return 'auction';
  if (c === '상점임대' || c === '점포임대' || c === '상가임대') return 'store';
  return '';
}

export function resolveOriginMenuKey(job) {
  if (!job || typeof job !== 'object') return 'guin';

  const page = String(job.page || '').trim();
  const matchSourcePage = String(job.matchSourcePage || '').trim();
  const employmentType = String(job.employmentType || '').trim();
  for (const c of [matchSourcePage, page, employmentType]) {
    const mk = originMenuKeyFromPageLabel(c);
    if (mk) return mk;
  }

  const category = String(job.category || '').trim();
  const catMk = originMenuKeyFromPageLabel(category);
  if (catMk) return catMk;
  if (isErrandCategoryRow(job)) return 'errand';

  if (String(job.type || '') === 'seeker') return 'gujik';

  const pageLower = page.toLowerCase();
  const canon = canonicalizeMenuId(pageLower);
  if (MENU_CANONICAL[canon]) return canon;
  if (MOBILE_JOB_ORIGIN_MENU_KEYS.includes(pageLower)) return canonicalizeMenuId(pageLower) || pageLower;

  return 'guin';
}

export function jobToMenuKey(job) {
  if (job?.isMatchHistory === true) {
    return matchMenuKeyForOriginMenuKey(resolveOriginMenuKey(job));
  }
  const category = String(job?.category || '').trim();
  if (category === '진행내역' || category === '매칭내역') {
    return matchMenuKeyForOriginMenuKey(resolveOriginMenuKey(job));
  }
  return resolveOriginMenuKey(job);
}

const ALLOWED_JOB_MENU_KEYS = new Set(MOBILE_JOB_MENU_KEYS);

export function menuTableName(menuKey) {
  const raw = String(menuKey || 'guin').trim();
  const spec = canonicalSpec(raw);
  if (spec) {
    const canon = canonicalizeMenuId(raw);
    if (canon.endsWith('_match')) return spec.matchTable;
    return spec.originTable;
  }
  if (raw === 'storeTransfer') return 'mobile_jobs_store';
  if (raw === 'storeTransfer_match') return 'mobile_jobs_store_match';
  if (!ALLOWED_JOB_MENU_KEYS.has(raw) || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(raw)) {
    if (raw && raw !== 'guin' && raw !== 'recruit') {
      console.warn('[menuTableName] rejected menuKey → mobile_jobs_guin:', raw.slice(0, 48));
    }
    return 'mobile_jobs_guin';
  }
  return `mobile_jobs_${raw}`;
}

export function assertJobsIsolationTable(tableName) {
  const tn = String(tableName || '').trim();
  const allowed = new Set();
  for (const spec of Object.values(MENU_CANONICAL)) {
    allowed.add(spec.originTable);
    allowed.add(spec.matchTable);
    if (spec.originTableLegacy) allowed.add(spec.originTableLegacy);
    if (spec.matchTableLegacy) allowed.add(spec.matchTableLegacy);
  }
  allowed.add(menuTableName(LEGACY_MATCH_MENU_KEY));
  if (!allowed.has(tn)) {
    throw new Error(`[sql] disallowed table: ${tn.slice(0, 64)}`);
  }
  return tn;
}

export function allMatchIsolationTables() {
  const out = [];
  for (const spec of Object.values(MENU_CANONICAL)) {
    out.push(spec.matchTable);
    if (spec.matchTableLegacy) out.push(spec.matchTableLegacy);
  }
  out.push(menuTableName(LEGACY_MATCH_MENU_KEY));
  return [...new Set(out)];
}

/** 원글+MH 격리 테이블 — 캐노니컬·레거시 모두 (존재하지 않는 이름은 쿼리 시 스킵) */
export function allJobsIsolationTables() {
  const out = [];
  for (const spec of Object.values(MENU_CANONICAL)) {
    out.push(spec.originTable, spec.matchTable);
    if (spec.originTableLegacy) out.push(spec.originTableLegacy);
    if (spec.matchTableLegacy) out.push(spec.matchTableLegacy);
  }
  out.push(menuTableName(LEGACY_MATCH_MENU_KEY));
  return [...new Set(out)];
}
