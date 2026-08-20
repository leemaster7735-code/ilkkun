/**
 * 아르바이트 페이지 — 권한·매칭 표시 규칙.
 *
 *  - 기업·개인 누구나 등록 가능.
 *  - 누구나 상세 페이지 열람 가능.
 *  - 본인 글은 항상 상세·수정·삭제 가능.
 *  - 1명이라도 매칭 신청 시 카드 표기 「매칭중」 + 황금 양방향 화살표.
 */

import {
  formatRemainingHeadcountLabel,
  isMatchHistoryPendingStatus,
  recruitOriginHasApplicants,
  type DetailOpenDecision,
  type RecruitMenuPageRules,
} from './types.ts';

function canOpenDetail(): DetailOpenDecision {
  return { allowed: true };
}

function isCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isMatchHistoryPendingStatus(row)) return true;
  return recruitOriginHasApplicants(row);
}

export const albaPageRules: RecruitMenuPageRules = {
  pageTitle: '아르바이트',
  registerRole: 'any',
  canOpenDetail,
  isCardMatching,
  remainingHeadcountLabel: formatRemainingHeadcountLabel,
};
