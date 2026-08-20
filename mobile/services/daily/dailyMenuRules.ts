/**
 * 일당 전용 — 권한·매칭 표시 규칙 (recruitMenuRules 미사용).
 */
import { DAILY_STATUS, DAILY_PENDING_APPLICATION_STATUSES } from './dailyUiCanonical';

export const DAILY_PAGE = '일당' as const;

export type DetailOpenDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export interface DailyMenuViewer {
  userName: string;
  authUserId?: string;
  role: string | undefined | null;
}

export function isDailyMenuPageTitle(title: unknown): boolean {
  return String(title ?? '').trim() === DAILY_PAGE;
}

function isMenuOwnerInternal(
  row: Record<string, unknown> | null | undefined,
  viewer: DailyMenuViewer,
): boolean {
  if (!row) return false;
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const owner = String((row as any).authorUserId || (row as any).userId || '').trim();
    if (owner && owner === uid) return true;
  }
  const uname = String(viewer.userName || '').trim();
  const ownerName = String((row as any).name || '').trim();
  return !!uname && !!ownerName && uname === ownerName;
}

function isMatchHistoryPendingStatus(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory !== true) return false;
  const st = String((row as any).status || '').trim();
  return DAILY_PENDING_APPLICATION_STATUSES.has(st);
}

function originHasApplicants(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || (row as any).isMatchHistory === true) return false;
  const st = String((row as any).status || '').trim();
  if (st === DAILY_STATUS.ORIGIN_MATCHING) return true;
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
  viewer: DailyMenuViewer,
): DetailOpenDecision {
  if (!row) return { allowed: false, reason: '잘못된 항목입니다.' };
  if ((row as any).isMatchHistory === true) return { allowed: true };
  if (isMenuOwnerInternal(row, viewer)) return { allowed: true };

  return { allowed: true };
}

function isCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (isMatchHistoryPendingStatus(row)) return true;
  return originHasApplicants(row);
}

export function canOpenDailyMenuDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: DailyMenuViewer,
): DetailOpenDecision {
  return canOpenDetail(row, viewer);
}

export function isDailyMenuOwner(
  row: Record<string, unknown> | null | undefined,
  viewer: DailyMenuViewer,
): boolean {
  return isMenuOwnerInternal(row, viewer);
}

export function canRegisterOnDailyMenu(role: string | null | undefined): boolean {
  return true;
}

export function isDailyMenuCardMatching(row: Record<string, unknown> | null | undefined): boolean {
  return isCardMatching(row);
}
