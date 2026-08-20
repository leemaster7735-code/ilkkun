/**
 * Ī  ? GuinContainer ǥ ߿  ۡ ĳ ȭ.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { GUIN_STATUS } from './guinUiCanonical';
import { reconcileRecruitOriginListingState } from './guinSlots';
import { recruitLiveListStatusDisplay } from './guinListCardState';
import type { GuinPostingRow } from './guinTypes';
import { normalizeGuinPostingRow } from './normalizeGuinPosting';
import {
  loadGuinPostingsFromSession,
  saveGuinPostingsToSession,
} from './guinPostingsSession';
import { unmarkJobDeletedLocally } from './guinDeletedJobs';
import { shouldShowOnGuinLiveList } from './guinListingVisibility';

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

function toGuinRow(
  row: Record<string, unknown>,
  pool?: ReadonlyArray<Record<string, unknown>>,
): GuinPostingRow {
  const reconciled = reconcileRecruitOriginListingState(row);
  const displayStatus =
    recruitLiveListStatusDisplay(reconciled, pool) ||
    String((reconciled as any).status || '구인중');
  return normalizeGuinPostingRow({
    ...reconciled,
    status: displayStatus,
    isMatching: displayStatus === GUIN_STATUS.ORIGIN_MATCHING,
  } as GuinPostingRow);
}

function patchSessionRow(oid: string, patch: Record<string, unknown>): void {
  const session = loadGuinPostingsFromSession();
  if (!session.length) return;
  const idx = session.findIndex((p) => String(getItemId(p)) === oid);
  if (idx < 0) {
    saveGuinPostingsToSession([
      toGuinRow({ ...patch, id: oid }, session as Record<string, unknown>[]),
      ...session,
    ]);
    return;
  }
  const next = [...session];
  next[idx] = toGuinRow(
    { ...(session[idx] as Record<string, unknown>), ...patch, id: oid },
    session as Record<string, unknown>[],
  );
  saveGuinPostingsToSession(next);
}

function removeSessionRow(oid: string): void {
  const session = loadGuinPostingsFromSession();
  if (!session.length) return;
  saveGuinPostingsToSession(
    session.filter((p) => String(getItemId(p)) !== oid),
  );
}

/** Ī ҡȮ  GuinContainer Ʈ ο ϰ ť + APK  ݿ */
export function queueGuinOriginPatch(origin: Record<string, unknown>): void {
  const oid = String(getItemId(origin)).trim();
  if (!oid) return;
  if (!shouldShowOnGuinLiveList(origin)) {
    queueGuinOriginRemove(oid);
    return;
  }
  pendingRemovals.delete(oid);
  const merged = mergeOriginPatch(pendingPatches.get(oid), origin);
  pendingPatches.set(oid, merged);
  patchSessionRow(oid, merged);
  unmarkJobDeletedLocally(oid);
}

export function queueGuinOriginRemove(originId: string | number): void {
  const oid = String(originId).trim();
  if (!oid) return;
  pendingPatches.delete(oid);
  pendingRemovals.add(oid);
  removeSessionRow(oid);
}

export function applyGuinOriginSyncToPostings(
  rows: GuinPostingRow[],
): GuinPostingRow[] {
  if (!rows.length && pendingPatches.size === 0 && pendingRemovals.size === 0) {
    return rows;
  }
  let out = rows.filter((r) => !pendingRemovals.has(String(getItemId(r))));
  if (pendingPatches.size === 0) return out;
  const pool = out as Record<string, unknown>[];
  out = out.map((p) => {
    const oid = String(getItemId(p));
    const patch = pendingPatches.get(oid);
    if (!patch) return toGuinRow(p as Record<string, unknown>, pool);
    return toGuinRow(
      { ...(p as Record<string, unknown>), ...patch, id: oid },
      pool,
    );
  });
  for (const [oid, patch] of pendingPatches) {
    if (out.some((p) => String(getItemId(p)) === oid)) continue;
    out.unshift(toGuinRow({ ...patch, id: oid }, out as Record<string, unknown>[]));
  }
  return out.filter((r) => shouldShowOnGuinLiveList(r as Record<string, unknown>));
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

/**  GET  ?  ݿ id  pending patch   */
export function clearGuinOriginSyncPendingForIds(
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
    // pendingRemovals ? soft ĳð  id  ǻ츱  
  }
}

/** hard bust GET ?  Ͽ  id  pendingRemovals  */
export function clearGuinOriginSyncRemovalsAbsentFromServer(
  serverRows: Iterable<string | Record<string, unknown>>,
): void {
  const present = new Set<string>();
  for (const entry of serverRows) {
    const oid =
      typeof entry === 'string'
        ? String(entry).trim()
        : String(getItemId(entry)).trim();
    if (oid) present.add(oid);
  }
  for (const oid of pendingRemovals) {
    if (!present.has(oid)) pendingRemovals.delete(oid);
  }
}
