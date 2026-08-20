import { GUIN_STATUS } from './guinUiCanonical';
import {
  isGuinMatchPendingStatusForFilter,
  isGuinMatchFullyComplete,
  LEGACY_GUIN_MATCH_PENDING_STATUS,
} from './guinMatchProgressStatus';
import {
  guinMatchReviewWindowEndsAt,
  readMatchAppointmentAt,
} from './guinMatchAppointment';
import { isGuinMatchPostReviewArchived } from './guinMatchEnded';

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveGuinMatchTabEffectiveStatus(item: Record<string, unknown>): string {
  const rawSt = String(item.status || '').trim();
  if (
    rawSt === '매칭확정' ||
    rawSt === '매칭완료' ||
    rawSt === LEGACY_GUIN_MATCH_PENDING_STATUS ||
    isGuinMatchPendingStatusForFilter(rawSt) ||
    rawSt === '일정협의중' ||
    rawSt === '매칭중' ||
    rawSt === '매칭실패'
  ) {
    return rawSt;
  }
  const hasMatchActivity =
    Number(item.matchedAt || 0) > 0 || !!String(item.matchOriginId || '').trim();
  if (item.isMatchHistory && hasMatchActivity) return GUIN_STATUS.MH_GUIN_PROGRESS;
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

function appointmentDayIso(item: Record<string, unknown>): string {
  const direct = String(item.matchAppointmentDate || '').trim();
  const m = direct.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const apptMs = readMatchAppointmentAt(item);
  if (apptMs > 0) return toISODate(new Date(apptMs));
  return '';
}

/** 매칭확정·완료 — 기본(오늘) 목록: 면접·출근일 당일까지, 다음날부터는 날짜 검색으로만 */
function guinMatchTabShowsByAppointmentDay(
  item: Record<string, unknown>,
  defaultTodayOnly: boolean,
  todayIso: string,
  effStart: string,
  effEnd: string,
): boolean {
  const apptDay = appointmentDayIso(item);
  if (apptDay) {
    if (defaultTodayOnly) return apptDay >= todayIso;
    return apptDay >= effStart && apptDay <= effEnd;
  }
  if (defaultTodayOnly) return true;
  const startMs = new Date(`${effStart}T00:00:00`).getTime();
  const endMs = new Date(`${effEnd}T23:59:59.999`).getTime();
  const confirmMs = Number(item.matchedAt || item.updatedAt || 0);
  if (confirmMs > 0) return confirmMs >= startMs && confirmMs <= endMs;
  const am = activityMs(item);
  return am <= 0 || (am >= startMs && am <= endMs);
}

/** 구인 매칭 탭 날짜 필터 — matchHistoryRules 미사용 */
export function guinMatchTabPassesDateFilter(
  item: Record<string, unknown>,
  startDate?: string,
  endDate?: string,
): boolean {
  const nowMs = Date.now();

  if (isGuinMatchPostReviewArchived(item, nowMs)) return false;

  if (isGuinMatchFullyComplete(item)) {
    const apptMs = readMatchAppointmentAt(item);
    const reviewEnd = guinMatchReviewWindowEndsAt(item);
    if (apptMs > 0 && nowMs >= reviewEnd) return false;

    const todayIso = toISODate(new Date());
    const startRaw = String(startDate || '').trim();
    const endRaw = String(endDate || '').trim();
    if (startRaw && endRaw && startRaw > endRaw) return false;
    const isDefaultTodayView = !startRaw && !endRaw;
    const effStart = startRaw || todayIso;
    const effEnd = endRaw || todayIso;
    const defaultTodayOnly =
      isDefaultTodayView || (effStart === effEnd && effStart === todayIso);

    return guinMatchTabShowsByAppointmentDay(
      item,
      defaultTodayOnly,
      todayIso,
      effStart,
      effEnd,
    );
  }

  const effSt = resolveGuinMatchTabEffectiveStatus(item);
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
    return guinMatchTabShowsByAppointmentDay(
      item,
      defaultTodayOnly,
      todayIso,
      effStart,
      effEnd,
    );
  }
  if (defaultTodayOnly) return true;
  const am = activityMs(item);
  if (am <= 0) return true;
  return am >= startMs && am <= endMs;
}
