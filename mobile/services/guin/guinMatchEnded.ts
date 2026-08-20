/**
 * 구인매칭 탭 종료·재매칭완료 판정 (30분 만료·취소·재매칭 탈락·리뷰기간 종료).
 */
import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { isRecruitMatchFullyComplete } from './guinMatchProgressStatus';
import { isRecruitMatchLostToOther, isRecruitMatchQuotaClosed } from './guinMhRows';
import { GUIN_STATUS } from './guinUiCanonical';
import {
  guinMatchReviewWindowEndsAt,
  readMatchAppointmentAt,
} from './guinMatchAppointment';

const GUIN_MATCH_TERMINAL_STATUSES = new Set([
  GUIN_STATUS.CANCELLED,
  GUIN_STATUS.CANCELLED_SHORT,
  GUIN_STATUS.FAILED,
  '매칭취소',
  '취소',
]);

/** 매칭확정 후 접속·리뷰(20일) 기간이 모두 지났는지 */
export function isGuinMatchPostReviewArchived(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!row || !isRecruitMatchFullyComplete(row)) return false;
  const apptMs = readMatchAppointmentAt(row);
  if (apptMs <= 0) return false;
  return nowMs >= guinMatchReviewWindowEndsAt(row);
}

/** 구인매칭 탭 카드 — 상세 알림 차단·재매칭완료 표시 */
export function isGuinMatchTabEndedRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  if (isGuinMatchPostReviewArchived(row)) return true;
  if (isRecruitMatchFullyComplete(row)) return false;
  if (isRecruitMatchQuotaClosed(row)) return true;
  if (isRecruitMatchLostToOther(row)) return true;
  const st = String((row as { status?: string }).status || '').trim();
  if (GUIN_MATCH_TERMINAL_STATUSES.has(st)) return true;
  if (st === GUIN_STATUS.FAILED || st === '매칭실패') return true;
  return isRecruitMatchWindowExpired(row);
}
