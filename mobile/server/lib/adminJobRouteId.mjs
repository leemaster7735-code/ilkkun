/**
 * PC 관리자 jobs 라우트 `:id` — 실시간완료 행은 `originId::matchHistoryId` 복합 키.
 */

/** @param {unknown} raw */
export function parseAdminJobRouteId(raw) {
  const routeId = String(raw ?? '').trim();
  if (!routeId) {
    return { routeId: '', originId: '', mhId: '', allIds: [], composite: false };
  }
  if (routeId.includes('::')) {
    const parts = routeId.split('::').map((x) => String(x || '').trim()).filter(Boolean);
    const originId = parts[0] || '';
    const mhId = parts[1] || '';
    return {
      routeId,
      originId,
      mhId,
      allIds: parts,
      composite: true,
    };
  }
  return {
    routeId,
    originId: routeId,
    mhId: '',
    allIds: [routeId],
    composite: false,
  };
}

/**
 * DELETE 대상 job id 목록 (DB에 실제 존재하는 id 만).
 * @param {Record<string, unknown>[]} list
 * @param {unknown} rawRouteId
 * @param {{ cascadeMhForOrigin?: boolean }} [opts]
 */
export function resolveAdminJobDeleteIds(list, rawRouteId, opts = {}) {
  const parsed = parseAdminJobRouteId(rawRouteId);
  const toDelete = new Set(parsed.allIds);
  const cascade = opts.cascadeMhForOrigin !== false;
  if (!parsed.composite && parsed.originId && cascade) {
    const oid = parsed.originId;
    for (const j of list) {
      if (!j || j.isMatchHistory !== true) continue;
      if (String(j.matchOriginId || '').trim() === oid) {
        toDelete.add(String(j.id || '').trim());
      }
    }
  }
  const existing = [];
  for (const id of toDelete) {
    if (!id) continue;
    if (list.some((j) => String(j?.id) === id)) existing.push(id);
  }
  return existing;
}

/**
 * 관리자 DELETE — 전체 jobs 목록 스캔 없이 원글·연결 MH id 수집.
 * @param {(originId: string) => Promise<string[]>} readMatchHistoryIdsByOrigin
 * @param {unknown} rawRouteId
 */
export async function resolveAdminJobDeleteIdsAsync(readMatchHistoryIdsByOrigin, rawRouteId) {
  const parsed = parseAdminJobRouteId(rawRouteId);
  const toDelete = new Set(parsed.allIds.filter(Boolean));
  if (parsed.originId) toDelete.add(parsed.originId);
  if (parsed.mhId) toDelete.add(parsed.mhId);
  if (!parsed.composite && parsed.originId) {
    const linked = await readMatchHistoryIdsByOrigin(parsed.originId);
    for (const id of linked) {
      if (id) toDelete.add(id);
    }
  }
  return [...toDelete].filter(Boolean);
}

/**
 * PATCH 대상 단일 job id (복합 키면 원글 우선, 없으면 MH).
 * @param {Record<string, unknown>[]} list
 * @param {unknown} rawRouteId
 */
export function resolveAdminJobPatchTargetId(list, rawRouteId) {
  const parsed = parseAdminJobRouteId(rawRouteId);
  const candidates = parsed.composite
    ? [parsed.originId, parsed.mhId, ...parsed.allIds]
    : [parsed.originId, ...parsed.allIds];
  for (const id of candidates) {
    if (!id) continue;
    if (list.some((j) => String(j?.id) === id)) return id;
  }
  return '';
}
