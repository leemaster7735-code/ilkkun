/**
 * 매칭 신청 직후 서버 GET /errand/matches 가 아직 MH 를 돌려주지 않을 때
 * bust 새로고침으로 peek 캐시가 비워져도 진행 탭에 낙관적 행을 유지한다.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';

const STORAGE_KEY = 'ilkkun_errand_pending_mh_v1';
const MAX_ROWS = 48;
/** 협상 창과 동일 — 그 이후는 stale 로 간주 */
const MAX_AGE_MS = 30 * 60 * 1000;

type PendingRow = Record<string, unknown> & { _pendingStashedAt?: number };

function readRaw(): PendingRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const now = Date.now();
    return arr.filter((r): r is PendingRow => {
      if (!r || typeof r !== 'object') return false;
      const ts = Number((r as PendingRow)._pendingStashedAt || 0);
      return !ts || now - ts <= MAX_AGE_MS;
    });
  } catch {
    return [];
  }
}

function writeRaw(rows: PendingRow[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(-MAX_ROWS)));
  } catch {
    /* ignore */
  }
}

export function stashErrandPendingMatchHistory(row: Record<string, unknown>): void {
  const id = String(getItemId(row) || '').trim();
  if (!id) return;
  const now = Date.now();
  const rows = readRaw().filter((r) => String(getItemId(r) || '').trim() !== id);
  rows.push({ ...row, isMatchHistory: true, _pendingStashedAt: now });
  writeRaw(rows);
}

export function readErrandPendingMatchHistories(): Record<string, unknown>[] {
  return readRaw().map(({ _pendingStashedAt: _omit, ...row }) => row);
}

/** 서버 목록에 나타난 MH 는 pending 에서 제거 */
export function reconcileErrandPendingMatchHistories(
  serverMh: ReadonlyArray<Record<string, unknown>>,
): void {
  if (!serverMh.length) return;
  const serverIds = new Set(
    serverMh.map((r) => String(getItemId(r) || '').trim()).filter(Boolean),
  );
  const kept = readRaw().filter((r) => {
    const id = String(getItemId(r) || '').trim();
    return id && !serverIds.has(id);
  });
  writeRaw(kept);
}

export function removeErrandPendingMatchHistories(ids: Iterable<string>): void {
  const removeSet = new Set<string>();
  for (const raw of ids) {
    const s = String(raw || '').trim();
    if (s) removeSet.add(s);
  }
  if (!removeSet.size) return;
  writeRaw(
    readRaw().filter((r) => !removeSet.has(String(getItemId(r) || '').trim())),
  );
}
