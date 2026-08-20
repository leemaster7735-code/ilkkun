/** 관리자 광고 폼 — maxLength·기대 길이 기준 `ch` 너비 */

export const BANNER_ADMIN_FIELD_SPARE = 3;
/** 라벨·패딩 여유 */
export const BANNER_ADMIN_WIDTH_BOOST = 2;

export const BANNER_ADMIN_MAX_LENGTH = {
  title: 40,
  subtitle: 48,
  managerName: 20,
  managerEmail: 120,
  address: 80,
  url: 512,
  cost: 16,
} as const;

/** UI 표시용 상한 — maxLength 그대로 쓰면 URL 등이 과도하게 넓어짐 */
export const BANNER_ADMIN_UI_CHAR_CAP = {
  title: 42,
  subtitle: 50,
  url: 56,
  managerEmail: 38,
  address: 48,
  cost: 18,
} as const;

/** 필드별 입력 폭(문자) — MAX_LENGTH·복합 컨트롤 기준 */
export const BANNER_ADMIN_FIELD_CHARS = {
  adminId: 8,
  managementNo: 16,
  orderNo: 5,
  slotBadge: 5,
  title: BANNER_ADMIN_UI_CHAR_CAP.title,
  subtitle: BANNER_ADMIN_UI_CHAR_CAP.subtitle,
  /** date input 1개 */
  date: 12,
  monthCount: 4,
  cost: BANNER_ADMIN_UI_CHAR_CAP.cost,
  vat: 14,
  paymentTotal: 16,
  orderInput: 3,
  managerName: BANNER_ADMIN_MAX_LENGTH.managerName,
  managerEmail: BANNER_ADMIN_UI_CHAR_CAP.managerEmail,
  mobileDisplay: 13,
  landlineArea: 4,
  landlineRest: 8,
  address: BANNER_ADMIN_UI_CHAR_CAP.address,
  url: BANNER_ADMIN_UI_CHAR_CAP.url,
  positionSelect: 10,
  inquiryToggle: 9,
} as const;

/** 복합 컨트롤(두 date·개월 UI·순서 버튼 등) */
export const BANNER_ADMIN_COMPOSITE_CHARS = {
  periodRange: BANNER_ADMIN_FIELD_CHARS.date * 2 + 5,
  monthCountUi: 20,
  orderControls: BANNER_ADMIN_FIELD_CHARS.orderInput + 16,
  landline: BANNER_ADMIN_FIELD_CHARS.landlineArea + BANNER_ADMIN_FIELD_CHARS.landlineRest + 4,
} as const;

export function bannerAdminCharsFromMax(maxLength: number, uiCap?: number): number {
  const cap = uiCap ?? maxLength;
  return Math.min(maxLength, cap);
}

export function bannerAdminWidthCh(
  contentChars: number,
  spare: number = BANNER_ADMIN_FIELD_SPARE,
  boost: number = BANNER_ADMIN_WIDTH_BOOST,
): string {
  const total = Math.max(8, contentChars + spare + boost);
  return `${total}ch`;
}

export function bannerAdminFieldStyle(
  contentChars: number,
  spare: number = BANNER_ADMIN_FIELD_SPARE,
  boost: number = BANNER_ADMIN_WIDTH_BOOST,
): { width: string; minWidth: string; maxWidth: string } {
  const w = bannerAdminWidthCh(contentChars, spare, boost);
  return { width: w, minWidth: w, maxWidth: `min(100%, ${w})` };
}

export function bannerAdminBadgeMinStyle(
  contentChars: number,
  spare: number = BANNER_ADMIN_FIELD_SPARE,
  boost: number = BANNER_ADMIN_WIDTH_BOOST,
): { minWidth: string } {
  return { minWidth: bannerAdminWidthCh(contentChars, spare, boost) };
}

export function bannerAdminDateInputClass(theme: 'dark' | 'light'): string {
  const base =
    'banner-admin-date-input min-w-0 flex-1 border-0 bg-transparent p-0 tabular-nums text-xs font-semibold outline-none';
  return theme === 'light'
    ? `${base} text-amber-800 [color-scheme:light]`
    : `${base} text-amber-300 [color-scheme:dark]`;
}
