import { getRemoteConfigPool, tableExists } from './dbUtils.mjs';
import { canonicalizeMenuId, canonicalSpec } from './menuCanonical.mjs';
import { menuTableName } from './jobToMenuKey.mjs';

const cache = new Map();

/**
 * @param {import('pg').Pool} pool
 * @param {string} preferred
 * @param {string | null | undefined} legacy
 */
export async function firstExistingListingTable(pool, preferred, legacy) {
  if (!pool) return null;
  const want = String(preferred || '').trim();
  if (want && (await tableExists(pool, want))) return want;
  const old = String(legacy || '').trim();
  if (old && (await tableExists(pool, old))) return old;
  return null;
}

/**
 * 캐노니컬 테이블이 있으면 그것을, 마이그레이션 전이면 레거시 테이블을 쓴다.
 * @param {string} preferred
 * @param {string | null | undefined} legacy
 * @param {import('pg').Pool | null} [poolOpt]
 */
export async function resolveListingTable(preferred, legacy, poolOpt) {
  const want = String(preferred || '').trim();
  if (!want) throw new Error('[resolveListingTable] preferred table empty');
  const hit = cache.get(want);
  if (hit) return hit;

  const pool = poolOpt || getRemoteConfigPool();
  if (!pool) throw new Error('[resolveListingTable] PostgreSQL pool 없음');

  if (await tableExists(pool, want)) {
    cache.set(want, want);
    return want;
  }
  const old = String(legacy || '').trim();
  if (old && (await tableExists(pool, old))) {
    cache.set(want, old);
    return old;
  }
  cache.set(want, want);
  return want;
}

/** menuKey → 실제 존재하는 격리 테이블 (캐노니컬 우선, 없으면 레거시) */
export async function resolvePhysicalJobsTable(menuKey, poolOpt) {
  const spec = canonicalSpec(menuKey);
  if (!spec) return menuTableName(menuKey);
  const canon = canonicalizeMenuId(menuKey);
  const preferred = canon.endsWith('_match') ? spec.matchTable : spec.originTable;
  const legacy = canon.endsWith('_match') ? spec.matchTableLegacy : spec.originTableLegacy;
  return resolveListingTable(preferred, legacy, poolOpt);
}
