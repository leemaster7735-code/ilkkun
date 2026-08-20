/** `2026-05-14` / `2026-05-14T12:00:00Z` 등에서 달력 앞 8자만 — 타임존 이슈 없이 일 단위 비교용 */
export function extractCalendarIsoPrefix(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

/** Helper: Date to ISO YYYY-MM-DD */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Helper: ISO YYYY-MM-DD to Date */
export function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * 목록 노출 마지막 날(당일 24시까지 유효): 게시 종료일과 출근·면접 가능일 범위 중 달력상 가장 늦은 날.
 * 구직 등에서 출근가능일자만 늦고 adEndDate가 이른 경우 조기 숨김을 막습니다.
 */
export function listingEffectiveEndCalendarDay(item: Record<string, unknown>): string {
  const parts = [
    extractCalendarIsoPrefix(item.adEndDate),
    extractCalendarIsoPrefix((item as any).commuteStartDate),
    extractCalendarIsoPrefix((item as any).commuteEndDate),
  ].filter(Boolean);
  if (parts.length === 0) return '';
  return parts.reduce((a, b) => (a >= b ? a : b));
}

/** 카드 요약: 시·도 + 시·군·구까지만 (읍면동 이후 제외). 성남시+분당구 등은 묶어서 유지 */
export function getCommuteNegotiable(item: { commuteNegotiable?: boolean; period?: string }) {
  return item?.commuteNegotiable === true ||
    (typeof item?.period === 'string' && /출근\s*협의/.test(item.period));
}

export function getCommuteIsoPair(item: { commuteStartDate?: string; commuteEndDate?: string; period?: string }) {
  const a = item?.commuteStartDate;
  const b = item?.commuteEndDate;
  if (a && b && /^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) return { start: a, end: b };
  const p = item?.period;
  if (typeof p === 'string' && p.includes('출근')) {
    const m =
      p.match(/출근\s*(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/) ||
      p.match(/출근\s*(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})/);
    if (m) return { start: m[1], end: m[2] };
  }
  return null;
}

export function getCommuteDisplay(item: {
  commuteNegotiable?: boolean;
  commuteStartDate?: string;
  commuteEndDate?: string;
  period?: string;
}) {
  const neg = getCommuteNegotiable(item);
  const a = item?.commuteStartDate;
  const b = item?.commuteEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  if (aOk && bOk) return `${a}~${b}`;
  if (neg && aOk && !bOk) return `${a}~협의`;
  if (neg) return '협의';
  const pair = getCommuteIsoPair(item);
  if (!pair) return '';
  return `${pair.start}~${pair.end}`;
}

export function getCommuteInclusiveDayCount(item: {
  commuteStartDate?: string;
  commuteEndDate?: string;
  period?: string;
}): number | null {
  let a = item?.commuteStartDate;
  let b = item?.commuteEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  if (!aOk || !bOk) {
    const pair = getCommuteIsoPair(item);
    if (!pair) return null;
    a = pair.start;
    b = pair.end;
  }
  const d0 = new Date(`${a}T12:00:00`);
  const d1 = new Date(`${b}T12:00:00`);
  if (Number.isNaN(d0.getTime()) || Number.isNaN(d1.getTime())) return null;
  const diff = Math.round((d1.getTime() - d0.getTime()) / 86400000);
  if (diff < 0) return null;
  return diff + 1;
}

export function getInterviewDisplay(item: { interviewStartDate?: string; interviewEndDate?: string }) {
  const a = (item as any)?.interviewStartDate;
  const b = (item as any)?.interviewEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  return aOk && bOk ? `${a}~${b}` : '';
}

export function getInterviewInclusiveDayCount(item: { interviewStartDate?: string; interviewEndDate?: string }): number | null {
  const a = (item as any)?.interviewStartDate;
  const b = (item as any)?.interviewEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  if (!aOk || !bOk) return null;
  const d0 = new Date(`${a}T12:00:00`);
  const d1 = new Date(`${b}T12:00:00`);
  if (Number.isNaN(d0.getTime()) || Number.isNaN(d1.getTime())) return null;
  const diff = Math.round((d1.getTime() - d0.getTime()) / 86400000);
  if (diff < 0) return null;
  return diff + 1;
}

export function getRemainingDays(item: Record<string, unknown>): number {
  const endDay = listingEffectiveEndCalendarDay(item);
  if (!endDay) return 0;
  try {
    const todayDay = toISODate(new Date());
    const d0 = fromISODate(todayDay);
    const d1 = fromISODate(endDay);
    const diffDays = Math.round((d1.getTime() - d0.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 ? diffDays : 0;
  } catch {
    return 0;
  }
}

export function formatAddressSidoSigungu(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  if (!s) return '';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];

  const out: string[] = [parts[0]];
  let i = 1;
  while (i < parts.length) {
    const p = parts[i];
    out.push(p);
    if (/(시|군|구)$/.test(p)) {
      if (p.endsWith('시') && i + 1 < parts.length && /구$/.test(parts[i + 1])) {
        out.push(parts[i + 1]);
      }
      return out.join(' ');
    }
    i += 1;
    if (i > 8) break;
  }
  return out.join(' ');
}
