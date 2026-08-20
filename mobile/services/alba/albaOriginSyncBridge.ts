/**
 * 매칭내역 탭 — AlbaContainer 비표시 중에도 아르바이트 원글·세션 캐시 동기화.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { ALBA_STATUS } from './albaUiCanonical';
import {
  reconcileRecruitOriginListingState,
  recruitLiveListStatusDisplay,
} from './albaMatchHelpers';
import type { AlbaPostingRow } from './albaTypes';
import { normalizeAlbaPostingRow } from './normalizeAlbaPosting';
import {
  loadAlbaPostingsFromSession,
  saveAlbaPostingsToSession,
} from './albaPostingsSession';
import { unmarkJobDeletedLocally } from './albaDeletedJobs';

const pendingPatches = new Map<string, Record<string, unknown>>();
const pendingRemovals = new Set<string>();

function mergeOriginPatch(
  prev: Record<string, unknown> | undefined,
  origin: Record<string, unknown>,
): Record<string, unknown> {
  const oid = String(getItemId(origin)).trim();
  return reconcileRecruitOriginListingState({
    ...(prev || {}),
    ...origin,
    id: oid,
    isMatchHistory: false,
  } as Record<string, unknown>);
}

function toAlbaRow(
  row: Record<string, unknown>,
  pool?: ReadonlyArray<Record<string, unknown>>,
): AlbaPostingRow {
  const reconciled = reconcileRecruitOriginListingState(row);
  const displayStatus =
    recruitLiveListStatusDisplay(reconciled, pool) ||
    String((reconciled as any).status || '구인중');
  return normalizeAlbaPostingRow({
    ...reconciled,
    status: displayStatus,
    isMatching: displayStatus === ALBA_STATUS.ORIGIN_MATCHING,
  } as AlbaPostingRow);
}

function patchSessionRow(oid: string, patch: Record<string, unknown>): void {
  const session = loadAlbaPostingsFromSession();
  if (!session.length) return;
  const idx = session.findIndex((p) => String(getItemId(p)) === oid);
  if (idx < 0) {
    saveAlbaPostingsToSession([
      toAlbaRow({ ...patch, id: oid }, session as Record<string, unknown>[]),
      ...session,
    ]);
    return;
  }
  const next = [...session];
  next[idx] = toAlbaRow(
    { ...(session[idx] as Record<string, unknown>), ...patch, id: oid },
    session as Record<string, unknown>[],
  );
  saveAlbaPostingsToSession(next);
}

function removeSessionRow(oid: string): void {
  const session = loadAlbaPostingsFromSession();
  if (!session.length) return;
  saveAlbaPostingsToSession(
    session.filter((p) => String(getItemId(p)) !== oid),
  );
}

/** 매칭 취소·확정 후 AlbaContainer 마운트 여부와 무관하게 큐 + APK 세션 반영 */
export function queueAlbaOriginPatch(origin: Record<string, unknown>): void {
  const oid = String(getItemId(origin)).trim();
  if (!oid) return;
  pendingRemovals.delete(oid);
  const merged = mergeOriginPatch(pendingPatches.get(oid), origin);
  pendingPatches.set(oid, merged);
  patchSessionRow(oid, merged);
  unmarkJobDeletedLocally(oid);
}

export function queueAlbaOriginRemove(originId: string | number): void {
  const oid = String(originId).trim();
  if (!oid) return;
  pendingPatches.delete(oid);
  pendingRemovals.add(oid);
  removeSessionRow(oid);
}

export function applyAlbaOriginSyncToPostings(
  rows: AlbaPostingRow[],
): AlbaPostingRow[] {
  if (!rows.length && pendingPatches.size === 0 && pendingRemovals.size === 0) {
    return rows;
  }
  let out = rows.filter((r) => !pendingRemovals.has(String(getItemId(r))));
  if (pendingPatches.size === 0) return out;
  const pool = out as Record<string, unknown>[];
  out = out.map((p) => {
    const oid = String(getItemId(p));
    const patch = pendingPatches.get(oid);
    if (!patch) return toAlbaRow(p as Record<string, unknown>, pool);
    return toAlbaRow(
      { ...(p as Record<string, unknown>), ...patch, id: oid },
      pool,
    );
  });
  for (const [oid, patch] of pendingPatches) {
    if (out.some((p) => String(getItemId(p)) === oid)) continue;
    out.unshift(toAlbaRow({ ...patch, id: oid }, out as Record<string, unknown>[]));
  }
  return out;
}

function originPatchAbsorbedByServer(
  patch: Record<string, unknown>,
  serverRow: Record<string, unknown>,
): boolean {
  const patchCurrent = Number((patch as any).recruitCurrent);
  const serverCurrent = Number((serverRow as any).recruitCurrent ?? 0);
  if (Number.isFinite(patchCurrent) && patchCurrent !== serverCurrent) return false;
  const ps = String((patch as any).status || '').trim();
  const ss = String((serverRow as any).status || '').trim();
  if (ps && ss && ps !== ss) return false;
  return true;
}

/** 서버 GET 직후 — 서버가 반영한 id 는 pending 에서 제거(구 recruitCurrent 역주입 방지) */
export function clearAlbaOriginSyncPendingForIds(
  serverRows: Iterable<string | Record<string, unknown>>,
): void {
  for (const entry of serverRows) {
    const oid =
      typeof entry === 'string'
        ? String(entry).trim()
        : String(getItemId(entry)).trim();
    if (!oid) continue;
    const patch = pendingPatches.get(oid);
    if (patch && typeof entry === 'object') {
      if (!originPatchAbsorbedByServer(patch, entry)) continue;
    }
    pendingPatches.delete(oid);
    pendingRemovals.delete(oid);
  }
}
