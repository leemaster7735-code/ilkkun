import { reconcileRecruitOriginListingState } from './gujikMatchHelpers';
import { SEEKER_STATUS } from './gujikUiCanonical';
import type { GujikPostingRow } from './gujikTypes';

/** 목록·카드 표시 시 recruitTotal 0 방지, 구직 seeker 정규화 */
export function normalizeGujikPostingRow(row: GujikPostingRow): GujikPostingRow {
  const raw = row as Record<string, unknown>;
  const isSeeker = String(raw.type || '').trim() === 'seeker';
  const r = isSeeker
    ? (reconcileRecruitOriginListingState(raw) as Record<string, unknown>)
    : raw;
  const total = isSeeker
    ? Math.max(1, Math.min(5, Number(r.recruitTotal || 1)))
    : Math.max(1, Number(r.recruitTotal || 1));
  const cur = Math.max(0, Number(r.recruitCurrent ?? 0));
  const completed = Math.max(0, Number(r.recruitCompletedCount ?? 0));
  const idleStatus = isSeeker
    ? SEEKER_STATUS.ORIGIN_SEEKER_IDLE
    : String(r.status || '').trim() || SEEKER_STATUS.ORIGIN_SEEKER_IDLE;
  const stRaw = String(r.status || '').trim();
  let status = stRaw || idleStatus;
  if (isSeeker) {
    if (stRaw === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE) {
      status = stRaw;
    } else if (cur > 0) {
      status = SEEKER_STATUS.ORIGIN_MATCHING;
    } else if (
      stRaw === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      stRaw === SEEKER_STATUS.ORIGIN_SEEKER_IDLE ||
      stRaw === ''
    ) {
      status = SEEKER_STATUS.ORIGIN_SEEKER_IDLE;
    } else if (
      stRaw === SEEKER_STATUS.ORIGIN_MATCHING ||
      (r as any).isMatching === true
    ) {
      status = SEEKER_STATUS.ORIGIN_SEEKER_IDLE;
    } else if (completed === 0) {
      status = SEEKER_STATUS.ORIGIN_SEEKER_IDLE;
    }
  }
  return {
    ...row,
    type: isSeeker ? 'seeker' : row.type,
    page: String(r.page || r.matchSourcePage || row.page || '구직').trim() || '구직',
    matchSourcePage:
      String(r.matchSourcePage || r.page || row.matchSourcePage || '구직').trim() || '구직',
    recruitTotal: total,
    recruitCurrent: cur,
    recruitCompletedCount: completed,
    status,
  } as GujikPostingRow;
}
