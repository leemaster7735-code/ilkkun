/**
 * 모바일 메뉴 식별자 SSOT.
 * UI 한글명 · 코드 id · DB 테이블 · API 경로를 같은 id 로 맞춘다.
 * 레거시 키(recruit/search/closeout/storeTransfer)는 별칭으로만 받는다.
 */

export const MENU_CANONICAL = {
  guin: {
    id: 'guin',
    ui: '구인',
    apiPath: 'guin',
    originTable: 'mobile_jobs_guin',
    originTableLegacy: 'mobile_jobs_recruit',
    matchTable: 'mobile_jobs_guin_match',
    matchTableLegacy: 'mobile_jobs_recruit_match',
    legacyIds: ['recruit'],
  },
  gujik: {
    id: 'gujik',
    ui: '구직',
    apiPath: 'gujik',
    originTable: 'mobile_jobs_gujik',
    originTableLegacy: 'mobile_jobs_search',
    matchTable: 'mobile_jobs_gujik_match',
    matchTableLegacy: 'mobile_jobs_search_match',
    legacyIds: ['search'],
  },
  daily: {
    id: 'daily',
    ui: '일당',
    apiPath: 'daily',
    originTable: 'mobile_jobs_daily',
    originTableLegacy: null,
    matchTable: 'mobile_jobs_daily_match',
    matchTableLegacy: null,
    legacyIds: [],
  },
  alba: {
    id: 'alba',
    ui: '아르바이트',
    apiPath: 'alba',
    originTable: 'mobile_jobs_alba',
    originTableLegacy: null,
    matchTable: 'mobile_jobs_alba_match',
    matchTableLegacy: null,
    legacyIds: [],
  },
  store: {
    id: 'store',
    ui: '부동산',
    apiPath: 'store-transfer',
    originTable: 'mobile_jobs_store',
    originTableLegacy: 'mobile_jobs_store_transfer',
    matchTable: 'mobile_jobs_store_match',
    matchTableLegacy: 'mobile_jobs_store_transfer_match',
    legacyIds: ['storeTransfer'],
  },
  auction: {
    id: 'auction',
    ui: '상품판매',
    apiPath: 'auction',
    originTable: 'mobile_jobs_auction',
    originTableLegacy: 'mobile_jobs_closeout',
    matchTable: 'mobile_jobs_auction_match',
    matchTableLegacy: 'mobile_jobs_closeout_match',
    legacyIds: ['closeout'],
  },
  errand: {
    id: 'errand',
    ui: '심부름',
    apiPath: 'errand',
    originTable: 'mobile_jobs_errand',
    originTableLegacy: null,
    matchTable: 'mobile_jobs_errand_match',
    matchTableLegacy: null,
    legacyIds: [],
  },
};

const LEGACY_TO_CANONICAL = {};
for (const spec of Object.values(MENU_CANONICAL)) {
  LEGACY_TO_CANONICAL[spec.id] = spec.id;
  for (const legacy of spec.legacyIds) LEGACY_TO_CANONICAL[legacy] = spec.id;
  LEGACY_TO_CANONICAL[`${spec.id}_match`] = `${spec.id}_match`;
  for (const legacy of spec.legacyIds) {
    LEGACY_TO_CANONICAL[`${legacy}_match`] = `${spec.id}_match`;
  }
}

/** recruit → guin, closeout → auction … */
export function canonicalizeMenuId(raw) {
  const k = String(raw || '').trim();
  if (!k) return '';
  if (LEGACY_TO_CANONICAL[k]) return LEGACY_TO_CANONICAL[k];
  return k;
}

export function canonicalSpec(raw) {
  const id = canonicalizeMenuId(raw);
  const originId = String(id).replace(/_match$/, '');
  return MENU_CANONICAL[originId] || null;
}

export function originTableNames(raw) {
  const spec = canonicalSpec(raw);
  if (!spec) return { preferred: '', legacy: null };
  return { preferred: spec.originTable, legacy: spec.originTableLegacy };
}

export function matchTableNames(raw) {
  const spec = canonicalSpec(raw);
  if (!spec) return { preferred: '', legacy: null };
  return { preferred: spec.matchTable, legacy: spec.matchTableLegacy };
}

/** 캐노니컬·레거시가 같은 메뉴의 동일 역할 테이블이면 둘 다 반환 (purge keep 용) */
export function equivalentIsolationTables(tableName) {
  const tn = String(tableName || '').trim();
  const out = new Set(tn ? [tn] : []);
  for (const spec of Object.values(MENU_CANONICAL)) {
    if (tn === spec.originTable || tn === spec.originTableLegacy) {
      out.add(spec.originTable);
      if (spec.originTableLegacy) out.add(spec.originTableLegacy);
      return out;
    }
    if (tn === spec.matchTable || tn === spec.matchTableLegacy) {
      out.add(spec.matchTable);
      if (spec.matchTableLegacy) out.add(spec.matchTableLegacy);
      return out;
    }
  }
  return out;
}
