/**
 * 구직 V2 — 권한·중복 신청·정원 규칙 (순수 함수).
 */
import {
  hasUserPendingApplicationForOrigin,
} from './gujikPlatform';
import { UserRole, isSuperAdmin } from '../../types';
import { isGujikMenuOwner, canMatchOnGujikMenu } from './gujikMenuRules';
import {
  isRecruitSlotsFull,
  recruitRemainingSlots,
} from './gujikMatchHelpers';
import type { GujikPostingRow } from './gujikTypes';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export type GujikViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

export function isGujikPostingOwner(
  job: GujikPostingRow,
  viewer: GujikViewer,
): boolean {
  return isGujikMenuOwner(job as Record<string, unknown>, {
    userName: viewer.userName,
    authUserId: viewer.authUserId,
    role: viewer.userRole,
  });
}

/** 명세 3.3 — 서버 동기화된 구직 목록·GET 매칭내역 기준 */
export function isGujikAlreadyApplied(
  job: GujikPostingRow,
  postings: ReadonlyArray<GujikPostingRow>,
  viewer: GujikViewer,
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

export function gujikMatchBlockedReason(
  job: GujikPostingRow,
  viewer: GujikViewer,
  postings: ReadonlyArray<GujikPostingRow>,
): string {
  if (isGujikPostingOwner(job, viewer)) {
    return '작성자 본인 글입니다.';
  }
  if (
    !canMatchOnGujikMenu(viewer.userRole) &&
    !isSuperAdmin(viewer.userRole ?? null, viewer.userName || '')
  ) {
    return '기업회원만 매칭 신청할 수 있습니다.';
  }
  if (isGujikAlreadyApplied(job, postings, viewer)) {
    return '이미 매칭을 신청하여 진행 중인 구직건입니다. 매칭내역에서 확인해 주세요.';
  }
  if (isRecruitSlotsFull(job as Record<string, unknown>)) {
    return '이미 모집 정원이 마감된 구직건입니다.';
  }
  const remain = recruitRemainingSlots(job as Record<string, unknown>);
  if (remain <= 0) {
    return '모집 인원이 모두 찼습니다.';
  }
  return '';
}
