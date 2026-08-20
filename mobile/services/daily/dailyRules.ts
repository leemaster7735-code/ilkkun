/**
 * 일당 V2 — 권한·중복 신청·정원 규칙 (순수 함수).
 */
import {
  hasUserPendingApplicationForOrigin,
} from './dailyPlatform';
import { UserRole } from '../../types';
import { isDailyMenuOwner } from './dailyMenuRules';
import {
  isRecruitSlotsFull,
  recruitRemainingSlots,
} from './dailyMatchHelpers';
import type { DailyPostingRow } from './dailyTypes';
import { getItemId } from '../../components/mobile/utils/itemHelpers';

export type DailyViewer = {
  userName: string;
  authUserId?: string;
  userRole?: UserRole | null;
};

export function isDailyPostingOwner(
  job: DailyPostingRow,
  viewer: DailyViewer,
): boolean {
  return isDailyMenuOwner(job as Record<string, unknown>, {
    userName: viewer.userName,
    authUserId: viewer.authUserId,
    role: viewer.userRole,
  });
}

/** 명세 3.3 — 서버 동기화된 일당 목록·GET 매칭내역 기준 */
export function isDailyAlreadyApplied(
  job: DailyPostingRow,
  postings: ReadonlyArray<DailyPostingRow>,
  viewer: DailyViewer,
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

export function dailyMatchBlockedReason(
  job: DailyPostingRow,
  viewer: DailyViewer,
  postings: ReadonlyArray<DailyPostingRow>,
): string {
  if (isDailyPostingOwner(job, viewer)) {
    return '작성자 본인 글입니다.';
  }
  if (viewer.userRole !== UserRole.WORKER && viewer.userRole !== UserRole.SUPER_ADMIN) {
    return '개인회원만 매칭 신청할 수 있습니다.';
  }
  if (isDailyAlreadyApplied(job, postings, viewer)) {
    return '이미 매칭을 신청하여 진행 중인 일당건입니다. 매칭내역에서 확인해 주세요.';
  }
  if (isRecruitSlotsFull(job as Record<string, unknown>)) {
    return '이미 모집 정원이 마감된 일당건입니다.';
  }
  const remain = recruitRemainingSlots(job as Record<string, unknown>);
  if (remain <= 0) {
    return '모집 인원이 모두 찼습니다.';
  }
  return '';
}
