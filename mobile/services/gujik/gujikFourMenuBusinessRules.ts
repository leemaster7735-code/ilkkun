/**
 * 구직 메뉴 전용 비즈니스 규칙 (모바일·매칭내역·목록 노출).
 *
 * 1) 구인 (기업만 등록)
 *    - 모집인원 N명 → 신청자별 매칭내역(MH) 행 N건까지 병렬 진행.
 *    - 등록자는 신청자마다 컨테이너(카드) 1개씩 개별 확정·일정·완료.
 *    - N명 모두 매칭완료 전까지 구인 목록에 원글 유지. 광고(노출) 기간 종료 시
 *      모집 미달이어도 목록에서 제거. 완료 건은 당사자만 매칭내역에 유지.
 *
 * 2) 구직 (개인만 등록, 기업만 매칭신청, 모집인원 없음 = 정원 1)
 *    - 여러 기업이 동시에 매칭 신청 가능 → 기업(신청자)별 MH 행 분리.
 *    - 등록자(개인)가 한 건을 매칭완료하면 나머지 진행 건은 매칭실패 처리 후
 *      등록자 매칭내역에서 숨김(패배 기업만 본인 실패 행 열람 가능).
 *    - 완료 후 원글은 라이브 구직 목록에서 내리고 PC 실시간완료(서버)로 이관.
 *
 * 3) 일당 — 개인 글: 구직과 동일(seeker). 기업 글: 구인과 동일(posting·모집인원).
 * 4) 아르바이트 — 일당과 동일.
 */

import { UserRole } from '../../types';

export const RECRUIT_FOUR_MENUS = ['구인', '구직', '일당', '아르바이트'] as const;

/** 구직·개인 일당/아르바이트: 모집인원 UI·필드 없음 → 내부 정원 1 */
export const SEEKER_LISTING_RECRUIT_TOTAL = 1;

export function isSeekerListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'seeker';
}

export function isPostingListingRow(row: Record<string, unknown> | null | undefined): boolean {
  return String((row as any)?.type || '').trim() === 'posting';
}

/** 등록 폼에서 모집인원 선택을 보여줄지 (구인·기업 일당/아르바이트만).
 *  구직 등록 폼은 별도 UI로 「1명」고정 셀렉트를 표시한다(선택 불가). */
export function shouldShowRecruitTotalFieldOnRegisterForm(opts: {
  pageTitle: string;
  userRole: UserRole | string;
  superAdmin?: boolean;
}): boolean {
  const pt = String(opts.pageTitle || '').trim();
  if (pt === '구직') return false;
  const role = String(opts.userRole || '').trim();
  const isWorker =
    role === UserRole.WORKER || role === 'Worker' || role === 'worker';
  if (isWorker && !opts.superAdmin) return false;
  return pt === '구인' || pt === '일당' || pt === '아르바이트';
}

/** 저장 시 recruitTotal — 구직(및 개인 seeker)은 항상 1 */
export function resolveRecruitTotalOnSave(
  jobData: Record<string, unknown>,
  opts: { isWorkerSeeker: boolean },
): number {
  if (opts.isWorkerSeeker) return SEEKER_LISTING_RECRUIT_TOTAL;
  return Math.min(5, Math.max(1, Number((jobData as any).recruitTotal || 1)));
}

/** 카드 메타에 모집인원 칩을 붙일지 — posting(기업 공고)만 */
export function shouldShowHeadcountChipOnListingCard(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isPostingListingRow(row);
}

/** 구인 다중 모집: 원글에 단일 matchRequester 를 붙이지 않음 */
export function isPostingMultiSlotOrigin(row: Record<string, unknown> | null | undefined): boolean {
  if (!isPostingListingRow(row)) return false;
  return Math.max(1, Number((row as any)?.recruitTotal ?? 1)) > 1;
}
