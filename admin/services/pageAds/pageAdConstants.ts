import type { Banner } from '../../types';
import { OPERATOR_CHAT_PAGE_TITLE } from '@ilkkun/api';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

export function endDateFromStartInclusiveDays(startIso: string, days: number): string {
  const n = Math.min(365, Math.max(1, Math.floor(days)));
  const d = new Date(`${startIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + n - 1);
  return d.toISOString().slice(0, 10);
}

/** 시작·종료일로 대략 개월 수(광고기간 개월 입력란 표시용, `setMonth(+n)` 과 맞춤) */
export function approximateCalendarMonthSpan(startIso: string, endIso: string): number {
  return decomposeBannerPeriodToMonthsAndDays(startIso, endIso).months || 1;
}

/** 시작일 + N개월 + 추가 일수 → 종료일 */
export function endDateFromStartMonthsAndExtraDays(
  startIso: string,
  months: number,
  extraDays: number,
): string {
  const m = Math.min(999, Math.max(0, Math.floor(months)));
  const d = Math.min(365, Math.max(0, Math.floor(extraDays)));
  const afterMonths = addCalendarMonthsLocalYmd(startIso, m);
  if (d === 0) return afterMonths;
  const dt = new Date(`${afterMonths}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return afterMonths;
  dt.setDate(dt.getDate() + d);
  return localYmd(dt);
}

/** 시작·종료일 → 개월 + 추가 일수 (`addCalendarMonthsLocalYmd` 기준) */
export function decomposeBannerPeriodToMonthsAndDays(
  startIso: string,
  endIso: string,
): { months: number; extraDays: number } {
  if (!startIso || !endIso) return { months: 1, extraDays: 0 };
  const s = new Date(`${startIso}T12:00:00`);
  const e = new Date(`${endIso}T12:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return { months: 1, extraDays: 0 };

  let months = 0;
  let anchorDate = s;
  while (true) {
    const nextMonths = months + 1;
    const nextAnchor = addCalendarMonthsLocalYmd(startIso, nextMonths);
    const nextDate = new Date(`${nextAnchor}T12:00:00`);
    if (Number.isNaN(nextDate.getTime()) || nextDate > e) break;
    months = nextMonths;
    anchorDate = nextDate;
  }

  const extraDays = Math.max(0, Math.round((e.getTime() - anchorDate.getTime()) / 86400000));
  return { months: Math.max(0, months), extraDays };
}

/** 광고기간 요약 — 예: `3개월, 10일` */
export function formatBannerPeriodSummary(months: number, extraDays: number): string {
  const m = Math.max(0, Math.floor(months));
  const d = Math.max(0, Math.floor(extraDays));
  if (m > 0 && d > 0) return `${m}개월, ${d}일`;
  if (m > 0) return `${m}개월`;
  if (d > 0) return `${d}일`;
  return '1개월';
}

function localYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** `YYYY-MM-DD` 기준 달 더하기 — UTC 밀림 방지 */
export function addCalendarMonthsLocalYmd(startYmd: string, deltaMonths: number): string {
  const parts = String(startYmd || '')
    .trim()
    .split('-')
    .map((v) => parseInt(v, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const d = new Date();
    d.setMonth(d.getMonth() + deltaMonths);
    return localYmd(d);
  }
  const [y, m, day] = parts;
  const dt = new Date(y, m - 1, day);
  dt.setMonth(dt.getMonth() + deltaMonths);
  return localYmd(dt);
}

export const PAGE_AD_SLOT_KEYS = [
  'recruit',
  'search',
  'daily',
  'alba',
  'match',
  'storeTransfer',
  'closeout',
  'community',
  'chat',
  'errand',
] as const;

export type PageAdSlotKey = (typeof PAGE_AD_SLOT_KEYS)[number];

export const PAGE_AD_SLOT_LABELS: Record<PageAdSlotKey, string> = {
  recruit: '구인',
  search: '구직',
  daily: '일당',
  alba: '아르바이트',
  match: '진행내역',
  storeTransfer: '부동산',
  closeout: '상품판매',
  community: '커뮤니티',
  chat: OPERATOR_CHAT_PAGE_TITLE,
  errand: ERRAND_CATEGORY_CANONICAL,
};

export function newEmptyPageBanner(id: number): Banner {
  const startDate = new Date().toISOString().slice(0, 10);
  return {
    id,
    image: '',
    title: '',
    subtitle: '',
    linkUrl: '',
    startDate,
    endDate: addCalendarMonthsLocalYmd(startDate, 1),
    cost: '',
    position: 'top',
    order: 1,
    adLandlineAreaCode: '02',
    adLandlineNumber: '',
    adManagerName: '',
    adManagerMobile: '',
    adManagerAddress: '',
    adManagerEmail: '',
    enableInquiryForm: false,
  };
}
