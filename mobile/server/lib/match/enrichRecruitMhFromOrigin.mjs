/**
 * MH 행 — 원글에서 등록자 스냅샷 보강(등록자 구인매칭 탭 노출).
 */
import { pickOriginOwnerLoginIdForMhStamp } from '../recruitOriginOwner.mjs';

/**
 * @param {(id: string) => Promise<Record<string, unknown>|null>} readJobById
 * @param {Record<string, unknown>[]} rows
 */
export async function enrichRecruitMatchHistoriesFromOrigins(readJobById, rows) {
  if (!Array.isArray(rows) || !rows.length || typeof readJobById !== 'function') {
    return rows || [];
  }
  const need = new Set();
  for (const row of rows) {
    if (!row || row.isMatchHistory !== true) continue;
    if (String(row.matchOriginAuthorUserId || '').trim()) continue;
    const oid = String(row.matchOriginId || '').trim();
    if (oid) need.add(oid);
  }
  if (!need.size) return rows;
  const origins = new Map();
  for (const oid of need) {
    try {
      const origin = await readJobById(oid);
      if (origin) origins.set(oid, origin);
    } catch {
      /* skip */
    }
  }
  if (!origins.size) return rows;
  return rows.map((row) => {
    if (!row || row.isMatchHistory !== true) return row;
    if (String(row.matchOriginAuthorUserId || '').trim()) return row;
    const oid = String(row.matchOriginId || '').trim();
    const origin = oid ? origins.get(oid) : null;
    if (!origin) return row;
    const uid = pickOriginOwnerLoginIdForMhStamp(origin);
    const name = String(
      origin.name || origin.storeName || origin.businessName || origin.title || '',
    ).trim();
    if (!uid && !name) return row;
    return {
      ...row,
      ...(uid ? { matchOriginAuthorUserId: uid } : {}),
      ...(name ? { matchOriginAuthorName: name } : {}),
    };
  });
}

/** confirm 트랜잭션 — MH 에 등록자 스냅샷 주입 */
export function stampRecruitMhOriginAuthorFromOrigin(mhRow, origin) {
  if (!mhRow || typeof mhRow !== 'object' || !origin || typeof origin !== 'object') {
    return mhRow;
  }
  const uid = String(
    mhRow.matchOriginAuthorUserId || pickOriginOwnerLoginIdForMhStamp(origin) || '',
  ).trim();
  const name = String(
    mhRow.matchOriginAuthorName ||
      origin.name ||
      origin.storeName ||
      origin.businessName ||
      origin.title ||
      '',
  ).trim();
  // 원글에 소유자 ID가 없더라도 이름이라도 있으면 스냅샷 생성 (등록자 식별용)
  if (!uid && !name) {
    console.warn('[stampRecruitMhOriginAuthorFromOrigin] 원글에 소유자 ID와 이름이 없음', {
      originId: origin.id,
      originKeys: Object.keys(origin),
    });
  }
  return {
    ...mhRow,
    ...(uid ? { matchOriginAuthorUserId: uid } : {}),
    ...(name ? { matchOriginAuthorName: name } : {}),
  };
}
