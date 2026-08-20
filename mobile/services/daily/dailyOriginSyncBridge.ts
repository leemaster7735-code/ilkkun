/**
 * 매칭내역 탭 — DailyContainer 비표시 중에도 일당 원글·세션 캐시 동기화.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { DAILY_STATUS } from './dailyUiCanonical';
import {
  reconcileRecruitOriginListingState,
  recruitLiveListStatusDisplay,
} from './dailyMatchHelpers';
import type { DailyPostingRow } from './dailyTypes';
import { normalizeDailyPostingRow } from './normalizeDailyPosting';
import {
  loadDailyPostingsFromSession,
  saveDailyPostingsToSession,
} from './dailyPostingsSession';
import { unmarkJobDeletedLocally } from './dailyDeletedJobs';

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

function toDailyRow(
  row: Record<string, unknown>,
  pool?: ReadonlyArray<Record<string, unknown>>,
): DailyPostingRow {
  const reconciled = reconcileRecruitOriginListingState(row);
  const displayStatus =
    recruitLiveListStatusDisplay(reconciled, pool) ||
    String((reconciled as any).status || '구인중');
  return normalizeDailyPostingRow({
    ...reconciled,
    status: displayStatus,
    isMatching: displayStatus === DAILY_STATUS.ORIGIN_MATCHING,
  } as DailyPostingRow);
}

function patchSessionRow(oid: string, patch: Record<string, unknown>): void {
  const session = loadDailyPostingsFromSession();
  if (!session.length) return;
  const idx = session.findIndex((p) => String(getItemId(p)) === oid);
  if (idx < 0) {
    saveDailyPostingsToSession([
      toDailyRow({ ...patch, id: oid }, session as Record<string, unknown>[]),
      ...session,
    ]);
    return;
  }
  const next = [...session];
  next[idx] = toDailyRow(
    { ...(session[idx] as Record<string, unknown>), ...patch, id: oid },
    session as Record<string, unknown>[],
  );
  saveDailyPostingsToSession(next);
}

function removeSessionRow(oid: string): void {
  const session = loadDailyPostingsFromSession();
  if (!session.length) return;
  saveDailyPostingsToSession(
    session.filter((p) => String(getItemId(p)) !== oid),
  );
}

/** 매칭 취소·확정 후 DailyContainer 마운트 여부와 무관하게 큐 + APK 세션 반영 */
export function queueDailyOriginPatch(origin: Record<string, unknown>): void {
  const oid = String(getItemId(origin)).trim();
  if (!oid) return;
  pendingRemovals.delete(oid);
  const merged = mergeOriginPatch(pendingPatches.get(oid), origin);
  pendingPatches.set(oid, merged);
  patchSessionRow(oid, merged);
  unmarkJobDeletedLocally(oid);
}

export function queueDailyOriginRemove(originId: string | number): void {
  const oid = String(originId).trim();
  if (!oid) return;
  pendingPatches.delete(oid);
  pendingRemovals.add(oid);
  removeSessionRow(oid);
}

export function applyDailyOriginSyncToPostings(
  rows: DailyPostingRow[],
): DailyPostingRow[] {
  if (!rows.length && pendingPatches.size === 0 && pendingRemovals.size === 0) {
    return rows;
  }
  let out = rows.filter((r) => !pendingRemovals.has(String(getItemId(r))));
  if (pendingPatches.size === 0) return out;
  const pool = out as Record<string, unknown>[];
  out = out.map((p) => {
    const oid = String(getItemId(p));
    const patch = pendingPatches.get(oid);
    if (!patch) return toDailyRow(p as Record<string, unknown>, pool);
    return toDailyRow(
      { ...(p as Record<string, unknown>), ...patch, id: oid },
      pool,
    );
  });
  for (const [oid, patch] of pendingPatches) {
    if (out.some((p) => String(getItemId(p)) === oid)) continue;
    out.unshift(toDailyRow({ ...patch, id: oid }, out as Record<string, unknown>[]));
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
export function clearDailyOriginSyncPendingForIds(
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
