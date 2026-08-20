/** PC 관리자 — 구인·구직·일당·아르바이트 등록 공고 필드 표시 (모바일 상세와 동일 규칙) */

function str(v: unknown): string {
  return v != null ? String(v).trim() : '';
}

/**
 * 등록일·수정일 — DB/API 원시값을 관리자 화면용 날짜 문자열로 변환.
 * - 숫자 13자리: Unix epoch **밀리초** (예: 1734567890123)
 * - 숫자 10자리: Unix epoch **초**
 * - ISO 문자열: 2025-07-11T10:15:30.123Z
 */
export function formatRecruitListingTimestamp(value: unknown): string {
  if (value == null || value === '') return '';

  let ms: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    ms = value > 1e12 ? value : value > 1e9 ? value * 1000 : value;
  } else {
    const s = String(value).trim();
    if (!s) return '';
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      ms = s.length >= 13 || n > 1e12 ? n : n * 1000;
    } else {
      const parsed = Date.parse(s);
      if (Number.isFinite(parsed)) ms = parsed;
    }
  }

  if (ms == null || !Number.isFinite(ms)) return String(value).trim();

  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(value).trim();

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hours}:${minutes}:${seconds}`;
}

function boolLabel(v: unknown): string {
  if (v === true || v === 1 || String(v).toLowerCase() === 'true') return '있음';
  if (v === false || v === 0 || String(v).toLowerCase() === 'false') return '없음';
  return '';
}

function workPeriodDisplayOnly(periodStr: string): string {
  const raw = String(periodStr || '').trim();
  if (!raw) return '';
  const m = raw.match(/^(.*?)(?:[,，]\s*출근|\s+출근|\s*[\(（]\s*출근)/u);
  return (m ? m[1] : raw).trim();
}

export function formatWorkPeriodCardLine(periodStr: string): string {
  if (!periodStr) return '';
  return workPeriodDisplayOnly(periodStr)
    .replace(/[,，]\s*출근[\s\S]*$/u, '')
    .replace(/\s*[\(（]\s*출근[\s\S]*$/u, '')
    .replace(/\s+출근[\s\S]*$/u, '')
    .trim();
}

function isCommuteImmediateFlag(item: Record<string, unknown>): boolean {
  const raw = item.commuteImmediate;
  return raw === true || raw === 1 || String(raw ?? '').toLowerCase() === 'true';
}

function getCommuteNegotiable(item: Record<string, unknown>): boolean {
  const raw = item.commuteNegotiable;
  if (raw === true || raw === 1 || String(raw ?? '').toLowerCase() === 'true') return true;
  const p = str(item.period);
  return /출근\s*협의/.test(p);
}

function getCommuteIsoPair(item: Record<string, unknown>): { start: string; end: string } | null {
  const a = str(item.commuteStartDate);
  const b = str(item.commuteEndDate);
  if (a && b && /^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) {
    return { start: a, end: b };
  }
  const p = str(item.period);
  if (p.includes('출근')) {
    const m =
      p.match(/출근\s*(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/) ||
      p.match(/출근\s*(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})/);
    if (m) return { start: m[1], end: m[2] };
  }
  return null;
}

export function getRecruitCommuteDisplay(item: Record<string, unknown>, menu?: string): string {
  const menuKey = str(menu);
  if (menuKey === '일당' || menuKey === '일당구인' || menuKey === '일당구직') {
    const parts: string[] = [];
    if (getCommuteNegotiable(item)) parts.push('협의');
    if (isCommuteImmediateFlag(item)) parts.push('즉시');
    if (parts.length) return parts.join(',');
  }
  const neg = getCommuteNegotiable(item);
  const a = str(item.commuteStartDate);
  const b = str(item.commuteEndDate);
  const aOk = /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = /^\d{4}-\d{2}-\d{2}$/.test(b);
  if (aOk && bOk) return `${a}~${b}`;
  if (neg && aOk && !bOk) return `${a}~협의`;
  if (neg) return '협의';
  const pair = getCommuteIsoPair(item);
  if (!pair) return '';
  return `${pair.start}~${pair.end}`;
}

export function getRecruitInterviewDisplay(item: Record<string, unknown>): string {
  const a = str(item.interviewStartDate);
  const b = str(item.interviewEndDate);
  const aOk = /^\d{4}-\d{2}-\d{2}$/.test(a);
  const bOk = /^\d{4}-\d{2}-\d{2}$/.test(b);
  return aOk && bOk ? `${a}~${b}` : '';
}

export function getRecruitInterviewTimeDisplay(item: Record<string, unknown>): string {
  return str(item.interviewTime);
}

export function isInterviewHireAfterListing(item: Record<string, unknown>): boolean {
  const raw = item.interviewHireAfter;
  if (raw === true || raw === 1 || String(raw ?? '').toLowerCase() === 'true') return true;
  return str(item.postingScheduleType) === 'interview';
}

export function resolveRecruitListingAddress(item: Record<string, unknown>): string {
  const road = str(item.recruitWorkRoad);
  const detail = str(item.recruitWorkDetail);
  const workPlace = str(item.workPlace);
  const addr = str(item.address);
  if (road && detail) return `${road} ${detail}`.trim();
  if (road) return road;
  if (workPlace) return workPlace;
  if (addr) return addr;
  return str(item.addressListSummary);
}

export function formatRecruitPayDisplay(item: Record<string, unknown>): string {
  const digits = str(item.payAmount || item.pay);
  if (!digits) return '';
  const n = Number(digits.replace(/[^\d]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return digits;
  return n.toLocaleString('ko-KR');
}

export type RecruitListingDetailField = { label: string; value: string };

export function buildRecruitListingDetailFields(
  origin: Record<string, unknown>,
  menu: string,
): RecruitListingDetailField[] {
  const fields: RecruitListingDetailField[] = [];
  const push = (label: string, value: unknown) => {
    const text = value == null ? '' : String(value).trim();
    if (!text) return;
    fields.push({ label, value: text });
  };

  const menuKey = str(menu) || str(origin.matchSourcePage) || str(origin.employmentType) || '구인';
  const isSeeker = str(origin.type) === 'seeker';

  push('접수번호', origin.listingReceiptNo);
  push('상태', origin.status);
  push('카테고리', origin.category);
  push('급여 유형', origin.payType);
  const pay = formatRecruitPayDisplay(origin);
  if (pay) push('급여', `${pay}원`);

  const recruitTotal = Number(origin.recruitTotal ?? 0);
  if (recruitTotal > 0) push('모집인원', `${recruitTotal}명`);

  push('국적', origin.nationality);
  const insurance = boolLabel(origin.insurance);
  if (insurance) push('4대보험', insurance);
  const severance = boolLabel(origin.severance);
  if (severance) push('퇴직금', severance);

  const periodLine = origin.period ? formatWorkPeriodCardLine(str(origin.period)) : '';
  if (periodLine) push('근무기간', periodLine);

  const commute = getRecruitCommuteDisplay(origin, menuKey);
  if (commute) push('출근일자', commute);

  const interview = getRecruitInterviewDisplay(origin);
  if (interview) push('면접일자', interview);

  const interviewTime = getRecruitInterviewTimeDisplay(origin);
  if (interviewTime) push('면접시간', interviewTime);

  if (isInterviewHireAfterListing(origin)) push('채용방식', '면접후채용');

  push('근무시간', origin.workTime);
  push('휴무형태', origin.holiday);
  push('숙련도', origin.skillLevel);
  push('경력', origin.skill);

  if (isSeeker && origin.age != null) push('나이', `${str(origin.age)}세`);

  if (menuKey === '구인') push('상호', origin.storeName || origin.tradeName || origin.name);

  const listingAddr = resolveRecruitListingAddress(origin);
  if (listingAddr) push('근무지 주소', listingAddr);

  const adStart = str(origin.adStartDate);
  const adEnd = str(origin.adEndDate);
  if (adStart || adEnd) push('광고기간', [adStart, adEnd].filter(Boolean).join(' ~ '));

  push('등록일', formatRecruitListingTimestamp(origin.createdAt));
  push('수정일', formatRecruitListingTimestamp(origin.updatedAt));

  const message = str(origin.message || origin.description);
  if (message) push('상세 내용', message);

  return fields;
}
