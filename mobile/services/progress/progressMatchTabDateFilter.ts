/**
 * 부동산·상품경매·점포임대·심부름 진행 탭 날짜 필터.
 * 규칙: 완료 건은 당일만(검색 시 기간). 진행 건은 완료·취소 전까지 표시. 취소 건은 제외.
 */

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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

function isCancelledProgressRow(item: Record<string, unknown>): boolean {
  if (item.matchLost === true) return true;
  const st = String(item.status || '').trim();
  return (
    st === '매칭취소' ||
    st === '취소' ||
    st === '매칭실패' ||
    st === '실패' ||
    st === '취소됨'
  );
}

function isCompletedProgressRow(item: Record<string, unknown>): boolean {
  const st = String(item.status || '').trim();
  return (
    st === '매칭완료' ||
    st === '완료' ||
    st === '거래완료' ||
    st === '낙찰완료' ||
    st === '진행완료' ||
    st === '최종완료' ||
    st === '타완료'
  );
}

/** 진행 탭 날짜 필터 — 기본(검색 없음)=당일 완료만 + 진행 중 전부. 취소 제외. */
export function progressMatchTabPassesDateFilter(
  item: Record<string, unknown>,
  startDate?: string,
  endDate?: string,
): boolean {
  if (isCancelledProgressRow(item)) return false;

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

  if (isCompletedProgressRow(item)) {
    const cm = completionMs(item);
    if (cm != null) {
      const doneDay = toISODate(new Date(cm));
      if (defaultTodayOnly) return doneDay === todayIso;
      return cm >= startMs && cm <= endMs;
    }
    return !defaultTodayOnly;
  }

  /** 진행 중 — 완료·취소 전까지 항상 표시(기본 뷰). 기간 검색 시 활동일이 범위 안 */
  if (defaultTodayOnly) return true;
  const am = activityMs(item);
  if (am <= 0) return true;
  return am >= startMs && am <= endMs;
}

/** 진행 탭 — 취소·완료가 아닌 진행 중 행 */
export function isActiveProgressMatchRow(item: Record<string, unknown>): boolean {
  if ((item as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  if (isCancelledProgressRow(item)) return false;
  if (isCompletedProgressRow(item)) return false;
  return true;
}

export { isCancelledProgressRow, isCompletedProgressRow };
