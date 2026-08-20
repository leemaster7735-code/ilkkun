import { SEEKER_STATUS } from './gujikUiCanonical';
import {
  isGujikMatchPendingStatusForFilter,
  LEGACY_SEEKER_MATCH_PENDING_STATUS,
} from './gujikMatchProgressStatus';

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveGujikMatchTabEffectiveStatus(item: Record<string, unknown>): string {
  const rawSt = String(item.status || '').trim();
  if (
    rawSt === '매칭확정' ||
    rawSt === '매칭완료' ||
    rawSt === LEGACY_SEEKER_MATCH_PENDING_STATUS ||
    isGujikMatchPendingStatusForFilter(rawSt) ||
    rawSt === '일정협의중' ||
    rawSt === '매칭중' ||
    rawSt === '매칭실패'
  ) {
    return rawSt;
  }
  const hasMatchActivity =
    Number(item.matchedAt || 0) > 0 || !!String(item.matchOriginId || '').trim();
  if (item.isMatchHistory && hasMatchActivity) return SEEKER_STATUS.MH_SEEKER_PROGRESS;
  return rawSt;
}

function completionMs(item: Record<string, unknown>): number | null {
  const cands = [
    Number(item.matchCompletedAt ?? 0),
    Number(item.completedAt ?? 0),
    Number(item.matchedAt ?? 0),
    Number(item.updatedAt ?? 0),
  ];
  const t = cands.find((x) => x > 1);
  return t ?? null;
}

function activityMs(item: Record<string, unknown>): number {
  return (
    Number(item.matchedAt || 0) ||
    Number(item.createdAt || 0) ||
    Number(item.updatedAt || 0) ||
    0
  );
}

/** 구직 매칭 탭 날짜 필터 — matchHistoryRules 미사용 */
export function gujikMatchTabPassesDateFilter(
  item: Record<string, unknown>,
  startDate?: string,
  endDate?: string,
): boolean {
  const effSt = resolveGujikMatchTabEffectiveStatus(item);
  const todayIso = toISODate(new Date());
  const startRaw = String(startDate || '').trim();
  const endRaw = String(endDate || '').trim();
  if (startRaw && endRaw && startRaw > endRaw) return false;
  const isDefaultTodayView = !startRaw && !endRaw;
  const effStart = startRaw || todayIso;
  const effEnd = endRaw || todayIso;
  const startMs = new Date(`${effStart}T00:00:00`).getTime();
  const endMs = new Date(`${effEnd}T23:59:59.999`).getTime();
  const defaultTodayOnly =
    isDefaultTodayView || (effStart === effEnd && effStart === todayIso);

  if (effSt === '매칭완료') {
    const cm = completionMs(item);
    if (cm != null) {
      const doneDay = toISODate(new Date(cm));
      if (defaultTodayOnly) return doneDay === todayIso;
      return cm >= startMs && cm <= endMs;
    }
    return !defaultTodayOnly;
  }
  if (effSt === '매칭확정') {
    const confirmMs = Number(item.matchedAt || item.updatedAt || 0);
    if (defaultTodayOnly) {
      if (confirmMs <= 0) return false;
      return toISODate(new Date(confirmMs)) === todayIso;
    }
    return confirmMs >= startMs && confirmMs <= endMs;
  }
  if (defaultTodayOnly) return true;
  const am = activityMs(item);
  if (am <= 0) return true;
  return am >= startMs && am <= endMs;
}
