/**
 * 구인 전용 — 권한·매칭 표시 규칙 (recruitMenuRules 미사용).
 */
import { GUIN_STATUS, GUIN_PENDING_APPLICATION_STATUSES } from './guinUiCanonical';

export const GUIN_PAGE = '구인' as const;

export type DetailOpenDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export interface GuinMenuViewer {
  userName: string;
  authUserId?: string;
  role: string | undefined | null;
}

export function isGuinMenuPageTitle(title: unknown): boolean {
  return String(title ?? '').trim() === GUIN_PAGE;
}

function isMenuOwnerInternal(
  row: Record<string, unknown> | null | undefined,
  viewer: GuinMenuViewer,
): boolean {
  if (!row) return false;
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const owner = String(
      (row as any).authorUserId || (row as any).userId || (row as any).createdBy || '',
    ).trim();
    if (owner && owner.toLowerCase() === uid.toLowerCase()) return true;
  }
  const uname = String(viewer.userName || '').trim();
  const ownerName = String((row as any).name || '').trim();
  return !!uname && !!ownerName && uname === ownerName;
}

function isMatchHistoryPendingStatus(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory !== true) return false;
  const st = String((row as any).status || '').trim();
  return GUIN_PENDING_APPLICATION_STATUSES.has(st);
}

function originHasApplicants(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory === true) return false;
  const st = String((row as any).status || '').trim();
  if (st === GUIN_STATUS.ORIGIN_MATCHING) return true;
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
  viewer: GuinMenuViewer,
): DetailOpenDecision {
  if (!row) return { allowed: false, reason: '잘못된 항목입니다.' };
  if ((row as any).isMatchHistory === true) return { allowed: true };
  if (isMenuOwnerInternal(row, viewer)) return { allowed: true };
  if (isEmployerRole(viewer.role)) {
    return { allowed: false, reason: '기업회원은 다른 기업의 구인 글 상세를 볼 수 없습니다.' };
  }
  return { allowed: true };
}

function isCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isMatchHistoryPendingStatus(row)) return true;
  return originHasApplicants(row);
}

export function canOpenGuinMenuDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: GuinMenuViewer,
): DetailOpenDecision {
  return canOpenDetail(row, viewer);
}

export function isGuinMenuOwner(
  row: Record<string, unknown> | null | undefined,
  viewer: GuinMenuViewer,
): boolean {
  return isMenuOwnerInternal(row, viewer);
}

export function canRegisterOnGuinMenu(role: string | null | undefined): boolean {
  return isEmployerRole(role);
}

export function isGuinMenuCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  return isCardMatching(row);
}
