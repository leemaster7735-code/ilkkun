import { reconcileRecruitOriginListingState } from './albaMatchHelpers';
import { ALBA_STATUS } from './albaUiCanonical';
import type { AlbaPostingRow } from './albaTypes';

/** 목록·카드 ?�시 ??recruitTotal 0 방�?, ?�르바이??posting ?�규??*/
export function normalizeAlbaPostingRow(row: AlbaPostingRow): AlbaPostingRow {
  const raw = row as Record<string, unknown>;
  const isPosting =
    String(raw.type || '').trim() === 'posting' || String(raw.type || '').trim() === '';
  const r = isPosting
    ? (reconcileRecruitOriginListingState(raw) as Record<string, unknown>)
    : raw;
  const total = isPosting
    ? Math.max(1, Math.min(5, Number(r.recruitTotal || 1)))
    : Math.max(1, Number(r.recruitTotal || 1));
  const cur = Math.max(0, Number(r.recruitCurrent ?? 0));
  const completed = Math.max(0, Number(r.recruitCompletedCount ?? 0));
  const idleStatus = isPosting
    ? ALBA_STATUS.ORIGIN_GUIN_IDLE
    : String(r.status || '').trim() || ALBA_STATUS.ORIGIN_SEEKER_IDLE;
  const stRaw = String(r.status || '').trim();
  let status = stRaw || idleStatus;
  if (isPosting) {
    if (stRaw === ALBA_STATUS.ORIGIN_MATCH_COMPLETE) {
      status = stRaw;
    } else if (cur > 0) {
      status = ALBA_STATUS.ORIGIN_MATCHING;
    } else if (
      stRaw === ALBA_STATUS.ORIGIN_GUIN_IDLE ||
      stRaw === ALBA_STATUS.ORIGIN_SEEKER_IDLE ||
      stRaw === ''
    ) {
      status = ALBA_STATUS.ORIGIN_GUIN_IDLE;
    } else if (
      stRaw === ALBA_STATUS.ORIGIN_MATCHING ||
      (r as any).isMatching === true
    ) {
      /** 취소·?� 지????recruitCurrent=0 ?�데 isMatching ?�류 ??구인�?*/
      status = ALBA_STATUS.ORIGIN_GUIN_IDLE;
    } else if (completed === 0) {
      status = ALBA_STATUS.ORIGIN_GUIN_IDLE;
    }
  }
  return {
    ...row,
    type: isPosting ? 'posting' : row.type,
    recruitTotal: total,
    recruitCurrent: cur,
    recruitCompletedCount: completed,
    status,
  } as AlbaPostingRow;
}
