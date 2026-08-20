/**
 * 구직매칭 탭 종료·재매칭완료 판정 (30분 만료·취소·재매칭 탈락·리뷰기간 종료).
 */
import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { isDailyMatchFullyComplete } from './dailyMatchProgressStatus';
import { isRecruitMatchLostToOther, isRecruitMatchQuotaClosed } from './dailyMhRows';
import { DAILY_STATUS } from './dailyUiCanonical';
import {
  dailyMatchReviewWindowEndsAt,
  readMatchAppointmentAt,
} from './dailyMatchAppointment';

const DAILY_MATCH_TERMINAL_STATUSES = new Set([
  DAILY_STATUS.CANCELLED,
  DAILY_STATUS.CANCELLED_SHORT,
  DAILY_STATUS.FAILED,
  '매칭취소',
  '취소',
]);

/** 매칭확정 후 접속·리뷰(20일) 기간이 모두 지났는지 */
export function isDailyMatchPostReviewArchived(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!row || !isDailyMatchFullyComplete(row)) return false;
  const apptMs = readMatchAppointmentAt(row);
  if (apptMs <= 0) return false;
  return nowMs >= dailyMatchReviewWindowEndsAt(row);
}

/** 구직매칭 탭 카드 — 상세 알림 차단·재매칭완료 표시 */
export function isDailyMatchTabEndedRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  if (isDailyMatchPostReviewArchived(row)) return true;
  if (isDailyMatchFullyComplete(row)) return false;
  if (isRecruitMatchQuotaClosed(row)) return true;
  if (isRecruitMatchLostToOther(row)) return true;
  const st = String((row as { status?: string }).status || '').trim();
  if (DAILY_MATCH_TERMINAL_STATUSES.has(st)) return true;
  if (st === DAILY_STATUS.FAILED || st === '매칭실패') return true;
  return isRecruitMatchWindowExpired(row);
}

