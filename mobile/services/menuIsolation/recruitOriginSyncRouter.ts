/**
 * 구인·구직·일당·아르바이트 — 메뉴별 origin sync·MH patch 라우팅 (앱 셸 전용).
 */
import { applyGuinMatchConfirmToItems } from '../guin/guinMatchConfirm';
import { queueGuinOriginPatch } from '../guin/guinOriginSyncBridge';
import { applyGujikMatchConfirmToItems } from '../gujik/gujikMatchConfirm';
import { queueGujikOriginPatch } from '../gujik/gujikOriginSyncBridge';
import { applyDailyMatchConfirmToItems } from '../daily/dailyMatchConfirm';
import { queueDailyOriginPatch } from '../daily/dailyOriginSyncBridge';
import { applyAlbaMatchConfirmToItems } from '../alba/albaMatchConfirm';
import { queueAlbaOriginPatch } from '../alba/albaOriginSyncBridge';

export type RecruitOriginSyncApi = {
  patchOrigin: (origin: Record<string, unknown>) => void;
  removeOrigin: (originId: string | number) => void;
  removeMatchHistory: (matchHistoryId: string | number) => void;
  syncAfterMatchCancel: (
    origin: Record<string, unknown>,
    matchHistoryIds: Array<string | number>,
  ) => void;
};

export type RecruitMatchConfirmResult = Record<string, unknown> & {
  serverMatchHistory?: Record<string, unknown> & { isMatchHistory?: boolean };
  serverOrigin?: Record<string, unknown>;
};

export function recruitPageFromOrigin(
  origin: Record<string, unknown> | null | undefined,
): string {
  return String(origin?.matchSourcePage || origin?.page || '').trim();
}

export function queueRecruitOriginPatch(origin: Record<string, unknown>): void {
  const page = recruitPageFromOrigin(origin);
  if (page === '구직') queueGujikOriginPatch(origin);
  else if (page === '일당') queueDailyOriginPatch(origin);
  else if (page === '아르바이트') queueAlbaOriginPatch(origin);
  else queueGuinOriginPatch(origin);
}

export function resolveRecruitOriginSyncApi(
  origin: Record<string, unknown> | null | undefined,
  refs: {
    guin: RecruitOriginSyncApi | null;
    gujik: RecruitOriginSyncApi | null;
    daily: RecruitOriginSyncApi | null;
    alba: RecruitOriginSyncApi | null;
  },
): RecruitOriginSyncApi | null {
  const page = recruitPageFromOrigin(origin);
  if (page === '구직') return refs.gujik;
  if (page === '일당') return refs.daily;
  if (page === '아르바이트') return refs.alba;
  return refs.guin;
}

export function applyRecruitMatchConfirmToItems<T extends Record<string, unknown>>(
  page: string,
  prev: T[],
  result: RecruitMatchConfirmResult,
): T[] {
  const p = String(page || '').trim();
  if (p === '구직') return applyGujikMatchConfirmToItems(prev, result as any) as T[];
  if (p === '일당') return applyDailyMatchConfirmToItems(prev, result as any) as T[];
  if (p === '아르바이트') return applyAlbaMatchConfirmToItems(prev, result as any) as T[];
  return applyGuinMatchConfirmToItems(prev, result as any) as T[];
}
