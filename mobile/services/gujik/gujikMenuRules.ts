/**
 * 구직 전용 — 권한·매칭 표시 규칙 (recruitMenuRules 미사용).
 */
import { SEEKER_STATUS, SEEKER_PENDING_APPLICATION_STATUSES } from './gujikUiCanonical';

export const SEEKER_PAGE = '구직' as const;

export type DetailOpenDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export interface GujikMenuViewer {
  userName: string;
  authUserId?: string;
  /** 목록 API는 authorUserId 를 제거 — authorMemberNo 대조용 */
  memberNo?: string;
  role: string | undefined | null;
}

export function isGujikMenuPageTitle(title: unknown): boolean {
  return String(title ?? '').trim() === SEEKER_PAGE;
}

function isMenuOwnerInternal(
  row: Record<string, unknown> | null | undefined,
  viewer: GujikMenuViewer,
): boolean {
  if (!row) return false;
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const owner = String((row as any).authorUserId || (row as any).userId || '').trim();
    if (owner && owner === uid) return true;
  }
  const memberNo = String(viewer.memberNo || '').trim();
  if (memberNo) {
    const ownerMemberNo = String(
      (row as any).authorMemberNo || (row as any).memberNo || '',
    ).trim();
    if (ownerMemberNo && ownerMemberNo === memberNo) return true;
  }
  const uname = String(viewer.userName || '').trim();
  const ownerName = String((row as any).name || '').trim();
  return !!uname && !!ownerName && uname === ownerName;
}

function isMatchHistoryPendingStatus(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory !== true) return false;
  const st = String((row as any).status || '').trim();
  return SEEKER_PENDING_APPLICATION_STATUSES.has(st);
}

function originHasApplicants(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory === true) return false;
  const st = String((row as any).status || '').trim();
  if (st === SEEKER_STATUS.ORIGIN_MATCHING) return true;
  const cur = Number((row as any).recruitCurrent ?? 0);
  return Number.isFinite(cur) && cur > 0;
}

function isEmployerRole(role: string | undefined | null): boolean {
  const r = String(role || '').trim().toUpperCase();
  return r === 'EMPLOYER' || r.includes('EMPLOY');
}

function isWorkerRole(role: string | undefined | null): boolean {
  const r = String(role || '').trim().toUpperCase();
  return r === 'WORKER' || r.includes('WORKER');
}

function canOpenDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: GujikMenuViewer,
): DetailOpenDecision {
  if (!row) return { allowed: false, reason: '잘못된 항목입니다.' };
  if ((row as any).isMatchHistory === true) return { allowed: true };
  if (isMenuOwnerInternal(row, viewer)) return { allowed: true };
  if (isWorkerRole(viewer.role)) {
    return { allowed: false, reason: '개인회원은 다른 사람의 구직 글 상세를 볼 수 없습니다.' };
  }
  return { allowed: true };
}

function isCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isMatchHistoryPendingStatus(row)) return true;
  return originHasApplicants(row);
}

export function canOpenGujikMenuDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: GujikMenuViewer,
): DetailOpenDecision {
  return canOpenDetail(row, viewer);
}

export function isGujikMenuOwner(
  row: Record<string, unknown> | null | undefined,
  viewer: GujikMenuViewer,
): boolean {
  return isMenuOwnerInternal(row, viewer);
}

export function canRegisterOnGujikMenu(role: string | null | undefined): boolean {
  return isWorkerRole(role);
}

/** 구직매칭 — 기업회원만 신청 가능 (개인회원 글에 대해) */
export function canMatchOnGujikMenu(role: string | null | undefined): boolean {
  return isEmployerRole(role);
}

export function isGujikMenuCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  return isCardMatching(row);
}
