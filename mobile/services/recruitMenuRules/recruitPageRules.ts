/**
 * 구인 페이지 — 권한·매칭 표시 규칙.
 *
 *  - 기업회원만 등록 가능.
 *  - 기업회원은 *다른 기업* 구인 글 상세를 열람할 수 없음(경쟁사 노출 차단).
 *  - 개인회원(일꾼)은 매칭 신청을 위해 상세 열람 가능.
 *  - 본인 글은 항상 상세·수정·삭제 가능.
 *  - 1명이라도 매칭 신청 시 카드 표기 「매칭중」 + 황금 양방향 화살표.
 */

import {
  formatRemainingHeadcountLabel,
  isEmployerRole,
  isMatchHistoryPendingStatus,
  isRecruitMenuOwner,
  recruitOriginHasApplicants,
  type DetailOpenDecision,
  type RecruitMenuPageRules,
  type RecruitMenuViewer,
} from './types.ts';

function canOpenDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: RecruitMenuViewer,
): DetailOpenDecision {
  if (!row) return { allowed: false, reason: '잘못된 항목입니다.' };
  if ((row as any).isMatchHistory === true) return { allowed: true };
  if (isRecruitMenuOwner(row, viewer)) return { allowed: true };
  if (isEmployerRole(viewer.role)) {
    return {
      allowed: false,
      reason: '기업회원은 다른 기업의 구인 글 상세를 볼 수 없습니다.',
    };
  }
  return { allowed: true };
}

function isCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isMatchHistoryPendingStatus(row)) return true;
  return recruitOriginHasApplicants(row);
}

export const recruitPageRules: RecruitMenuPageRules = {
  pageTitle: '구인',
  registerRole: 'employer',
  canOpenDetail,
  isCardMatching,
  remainingHeadcountLabel: formatRemainingHeadcountLabel,
};
