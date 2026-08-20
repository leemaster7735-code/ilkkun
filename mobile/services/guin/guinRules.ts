/**
 * 구인 V2 — 권한·중복 신청·정원 규칙 (순수 함수).
 */
import {
  hasUserPendingApplicationForOrigin,
} from './guinPlatform';
import { UserRole } from '../../types';
import { isGuinMenuOwner } from './guinMenuRules';
import { isRecruitPostingApplyClosed } from './guinSlots';
import type { GuinPostingRow } from './guinTypes';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export type GuinViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

export function isGuinPostingOwner(
  job: GuinPostingRow,
  viewer: GuinViewer,
): boolean {
  return isGuinMenuOwner(job as Record<string, unknown>, {
    userName: viewer.userName,
    authUserId: viewer.authUserId,
    role: viewer.userRole,
  });
}

/** 명세 3.3 — 서버 동기화된 구인 목록·GET 매칭내역 기준 */
export function isGuinAlreadyApplied(
  job: GuinPostingRow,
  postings: ReadonlyArray<GuinPostingRow>,
  viewer: GuinViewer,
): boolean {
  const oid = String(getItemId(job) ?? '').trim();
  if (!oid) return false;

  const pool = postings as Record<string, unknown>[];

  if (
    hasUserPendingApplicationForOrigin(oid, pool, {
      userName: viewer.userName,
      authUserId: viewer.authUserId,
    })
  ) {
    return true;
  }

  const uid = String(viewer.authUserId || '').trim();
  const total = Math.max(1, Number((job as any).recruitTotal || 1));
  if (total === 1 && uid) {
    const reqUid = String((job as any).matchRequesterUserId || '').trim();
    if (reqUid && reqUid === uid) return true;
  }

  return false;
}

export function guinMatchBlockedReason(
  job: GuinPostingRow,
  viewer: GuinViewer,
  postings: ReadonlyArray<GuinPostingRow>,
): string {
  if (isGuinPostingOwner(job, viewer)) {
    return '작성자 본인 글입니다.';
  }
  if (viewer.userRole !== UserRole.WORKER && viewer.userRole !== UserRole.SUPER_ADMIN) {
    return '개인회원만 매칭 신청할 수 있습니다.';
  }
  if (isGuinAlreadyApplied(job, postings, viewer)) {
    return '이미 매칭을 신청하여 진행 중인 구인건입니다. 매칭내역에서 확인해 주세요.';
  }
  if (isRecruitPostingApplyClosed(job as Record<string, unknown>)) {
    return '이미 모집 정원이 마감된 구인건입니다.';
  }
  return '';
}
