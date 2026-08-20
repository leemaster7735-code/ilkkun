/** SubPageView 목록 카드와 동일한 출근·면접 일자 표시 로직 (상세 카드 재사용) */

export function getCommuteNegotiable(item: { commuteNegotiable?: unknown; period?: string }): boolean {
  const raw = (item as { commuteNegotiable?: unknown })?.commuteNegotiable;
  if (raw === true || raw === 1 || String(raw ?? '').trim().toLowerCase() === 'true') return true;
  return typeof item?.period === 'string' && /출근\s*협의/.test(item.period);
}

function isCommuteImmediateFlag(item: { commuteImmediate?: unknown }): boolean {
  const raw = (item as { commuteImmediate?: unknown })?.commuteImmediate;
  return raw === true || raw === 1 || String(raw ?? '').trim().toLowerCase() === 'true';
}

export function getCommuteIsoPair(item: {
  commuteStartDate?: string;
  commuteEndDate?: string;
  period?: string;
}): { start: string; end: string } | null {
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
  commuteNegotiable?: unknown;
  commuteImmediate?: unknown;
  commuteStartDate?: string;
  commuteEndDate?: string;
  period?: string;
}): string {
  const parts: string[] = [];
  if (isCommuteImmediateFlag(item)) parts.push('즉시가능');
  if (getCommuteNegotiable(item)) parts.push('협의');
  if (parts.length) return parts.join('·');
  const a = item?.commuteStartDate;
  const b = item?.commuteEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  if (aOk && bOk) return `${a}~${b}`;
  const pair = getCommuteIsoPair(item);
  if (!pair) return '';
  return `${pair.start}~${pair.end}`;
}

/** 상세 페이지 — 출근일자 라벨용(협의·즉시가능 순, 쉼표 구분) */
export function getCommuteDetailLabelDisplay(item: {
  commuteNegotiable?: unknown;
  commuteImmediate?: unknown;
  commuteStartDate?: string;
  commuteEndDate?: string;
  period?: string;
}): string {
  const parts: string[] = [];
  if (getCommuteNegotiable(item)) parts.push('협의');
  if (isCommuteImmediateFlag(item)) parts.push('즉시가능');
  if (parts.length) return parts.join(',');
  return getCommuteDisplay(item).replace(/·/g, ',');
}

export function getInterviewDisplay(item: {
  interviewStartDate?: string;
  interviewEndDate?: string;
}): string {
  const a = (item as any)?.interviewStartDate;
  const b = (item as any)?.interviewEndDate;
  const aOk = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b);
  return aOk && bOk ? `${a}~${b}` : '';
}

export function getInterviewTimeDisplay(item: { interviewTime?: unknown }): string {
  return String((item as { interviewTime?: unknown })?.interviewTime || '').trim();
}

/** 일당·구인 기업 공고 — type 미설정(레거시)도 posting 으로 취급 */
export function isDailyEmployerPostingRow(item: { type?: unknown } | null | undefined): boolean {
  const t = String((item as { type?: unknown })?.type ?? '').trim();
  if (t === 'seeker' || t === '구직') return false;
  return t === 'posting' || t === '' || t === '구인';
}

function truthyInterviewHireAfterFlag(v: unknown): boolean {
  if (v === true || v === 1) return true;
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

export function isInterviewHireAfterListing(item: {
  interviewHireAfter?: unknown;
  postingScheduleType?: unknown;
}): boolean {
  if (truthyInterviewHireAfterFlag((item as { interviewHireAfter?: unknown })?.interviewHireAfter)) {
    return true;
  }
  return String((item as { postingScheduleType?: unknown })?.postingScheduleType || '').trim() === 'interview';
}

export function getInterviewInclusiveDayCount(item: {
  interviewStartDate?: string;
  interviewEndDate?: string;
}): number | null {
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
