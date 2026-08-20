/**
 * 구직매칭 탭 종료·재매칭완료 판정 (30분 만료·취소·재매칭 탈락·리뷰기간 종료).
 */
import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { isGujikMatchFullyComplete } from './gujikMatchProgressStatus';
import { isRecruitMatchLostToOther, isRecruitMatchQuotaClosed } from './gujikMhRows';
import { SEEKER_STATUS } from './gujikUiCanonical';
import {
  gujikMatchReviewWindowEndsAt,
  readMatchAppointmentAt,
} from './gujikMatchAppointment';

const GUJIK_MATCH_TERMINAL_STATUSES = new Set([
  SEEKER_STATUS.CANCELLED,
  SEEKER_STATUS.CANCELLED_SHORT,
  SEEKER_STATUS.FAILED,
  '매칭취소',
  '취소',
]);

/** 매칭확정 후 접속·리뷰(20일) 기간이 모두 지났는지 */
export function isGujikMatchPostReviewArchived(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!row || !isGujikMatchFullyComplete(row)) return false;
  const apptMs = readMatchAppointmentAt(row);
  if (apptMs <= 0) return false;
  return nowMs >= gujikMatchReviewWindowEndsAt(row);
}

/** 구직매칭 탭 카드 — 상세 알림 차단·재매칭완료 표시 */
export function isGujikMatchTabEndedRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  if (isGujikMatchPostReviewArchived(row)) return true;
  if (isGujikMatchFullyComplete(row)) return false;
  if (isRecruitMatchQuotaClosed(row)) return true;
  if (isRecruitMatchLostToOther(row)) return true;
  const st = String((row as { status?: string }).status || '').trim();
  if (GUJIK_MATCH_TERMINAL_STATUSES.has(st)) return true;
  if (st === SEEKER_STATUS.FAILED || st === '매칭실패') return true;
  return isRecruitMatchWindowExpired(row);
}
