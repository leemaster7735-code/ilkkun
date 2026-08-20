/**
 * 아르바이트 매칭 탭 종료·재매칭완료 판정 (30분 만료·취소·재매칭 탈락·리뷰기간 종료).
 */
import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { isRecruitMatchFullyComplete } from './albaMatchProgressStatus';
import { isRecruitMatchLostToOther } from './albaMatchHelpers';
import { isRecruitMatchQuotaClosed } from './albaMhRows';
import { ALBA_STATUS } from './albaUiCanonical';
import {
  albaMatchReviewWindowEndsAt,
  readMatchAppointmentAt,
} from './albaMatchAppointment';

const ALBA_MATCH_TERMINAL_STATUSES = new Set([
  ALBA_STATUS.CANCELLED,
  ALBA_STATUS.CANCELLED_SHORT,
  ALBA_STATUS.FAILED,
  '매칭취소',
  '취소',
]);

/** 매칭확정 후 접속·리뷰(20일) 기간이 모두 지났는지 */
export function isAlbaMatchPostReviewArchived(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!row || !isRecruitMatchFullyComplete(row)) return false;
  const apptMs = readMatchAppointmentAt(row);
  if (apptMs <= 0) return false;
  return nowMs >= albaMatchReviewWindowEndsAt(row);
}

/** 아르바이트 매칭 탭 카드 — 상세 알림 차단·재매칭완료 표시 */
export function isAlbaMatchTabEndedRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  if (isAlbaMatchPostReviewArchived(row)) return true;
  if (isRecruitMatchFullyComplete(row)) return false;
  if (isRecruitMatchQuotaClosed(row)) return true;
  if (isRecruitMatchLostToOther(row)) return true;
  const st = String((row as { status?: string }).status || '').trim();
  if (ALBA_MATCH_TERMINAL_STATUSES.has(st)) return true;
  if (st === ALBA_STATUS.FAILED || st === '매칭실패') return true;
  return isRecruitMatchWindowExpired(row);
}
