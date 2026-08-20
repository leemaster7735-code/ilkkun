/**
 * @deprecated LEGACY — 구인·구직·일당·아르바이트 4메뉴는 각 `{menu}MatchProgressStatus.ts` 를 사용하세요.
 * 심부름·통합 SubPage 매칭내역 호환용으로만 유지합니다. 신규 import 금지.
 *
 * 구인·구직·일당·아르바이트 매칭 — 상태·화면 제목은 `@ilkkun/api` 계약 단일 진실.
 */
import { isRecruitJobMatchHistoryRow } from '../../components/mobile/utils/recruitMatchHelpers.ts';
import {
  RECRUIT_MATCH_PROGRESS_STATUS,
  RECRUIT_DB_STATUS,
  RECRUIT_MATCH_PROGRESS_STATUS_SET,
  RECRUIT_CANCELLED_STATUSES,
  resolveRecruitMatchMenuKey,
  recruitMatchProgressStatus,
  isRecruitMatchPendingStatus,
  type RecruitMenuKey,
} from '@ilkkun/api/contract/recruitUiCanonical';

export type { RecruitMenuKey };

/** 진행상황 4단계 — 등록자 매칭확인 후 신청자 단계 라벨은 「매칭확정」 */
export type RecruitProgressStep = '등록' | '신청' | '확인중' | '매칭확정';

export const LEGACY_RECRUIT_MATCH_PENDING_STATUS = RECRUIT_DB_STATUS.LEGACY_PENDING;

export const RECRUIT_MATCH_PROGRESS_STATUS_BY_MENU = RECRUIT_MATCH_PROGRESS_STATUS;

export { resolveRecruitMatchMenuKey, recruitMatchProgressStatus, isRecruitMatchPendingStatus };

/** MatchingRequestModal 헤더·채팅 pageHeading */
export function recruitMatchProgressPageHeading(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): string {
  const menu = resolveRecruitMatchMenuKey(row, pageTitle);
  return recruitMatchProgressStatus(menu);
}

/** 서버·필터 화이트리스트용 */
export const ALL_RECRUIT_MATCH_PENDING_STATUSES: readonly string[] = [
  RECRUIT_DB_STATUS.LEGACY_PENDING,
  ...Object.values(RECRUIT_MATCH_PROGRESS_STATUS),
];

export function isRecruitMatchPendingStatusForFilter(status: unknown): boolean {
  return isRecruitMatchPendingStatus(status);
}

export function normalizeRecruitMatchPendingStatus(
  row: Record<string, unknown>,
  pageTitle?: string,
): Record<string, unknown> {
  if (!isRecruitJobMatchHistoryRow(row)) return row;
  const st = String(row.status || '').trim();
  if (!isRecruitMatchPendingStatus(st) && !RECRUIT_MATCH_PROGRESS_STATUS_SET.has(st)) {
    return row;
  }
  const menu = resolveRecruitMatchMenuKey(row, pageTitle);
  const next = recruitMatchProgressStatus(menu);
  if (st === next) return row;
  return { ...row, status: next };
}

export function isRecruitMatchOwnerAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchRegistrantAckAt || '').trim());
}

export function isRecruitMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  return (
    st === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === RECRUIT_DB_STATUS.GUIN_CONFIRMED ||
    Boolean(String(row.matchCompletedAt || '').trim())
  );
}

/** 매칭확정(최종) 이후 — 매칭취소 불가 */
export function isRecruitMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isRecruitMatchFullyComplete(row);
}

/** 매칭내역 카드 — 신청자 최종 확정 후 도장 */
export function showRecruitMatchFinalizeStamp(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isRecruitMatchFullyComplete(row);
}

/** 구인 MH 완료 도장·버튼 문구 */
export function resolveRecruitFinalizeStampLabel(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): string {
  const menu = resolveRecruitMatchMenuKey(row, pageTitle);
  if (menu === '구인') return RECRUIT_DB_STATUS.GUIN_CONFIRMED;
  return RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE;
}

/** 신청자 최종 확정 버튼 — 구인은 「구인확정」, 그 외 메뉴는 「매칭확정」 */
export function resolveRecruitApplicantFinalizeButtonLabel(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): string {
  const menu = resolveRecruitMatchMenuKey(row, pageTitle);
  if (menu === '구인') return RECRUIT_DB_STATUS.GUIN_CONFIRMED;
  return RECRUIT_DB_STATUS.ORIGIN_CONFIRMED;
}

export function resolveRecruitProgressStep(
  row: Record<string, unknown> | null | undefined,
): RecruitProgressStep {
  if (!row) return '등록';
  if (isRecruitMatchFullyComplete(row)) return '매칭확정';
  if (row.isMatchHistory !== true) return '등록';
  if (isRecruitMatchOwnerAcked(row)) return '매칭확정';
  const st = String(row.status || '').trim();
  if (RECRUIT_CANCELLED_STATUSES.has(st) || st === RECRUIT_DB_STATUS.FAILED) return '신청';
  if (
    isRecruitMatchPendingStatus(st) ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCHING ||
    st === RECRUIT_DB_STATUS.ORIGIN_SCHEDULE ||
    st === RECRUIT_DB_STATUS.ORIGIN_CONFIRMED
  ) {
    return '확인중';
  }
  if (
    String(row.matchRequesterUserId || '').trim() ||
    String(row.matchRequesterName || '').trim()
  ) {
    return '확인중';
  }
  return '신청';
}
