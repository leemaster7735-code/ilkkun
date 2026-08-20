import { BANNER_ADMIN_MAX_LENGTH } from './bannerAdminFieldSizing';

/** 저장·API용 — 숫자만 */
export function stripBannerCostDigits(raw: string): string {
  return String(raw ?? '')
    .replace(/\D/g, '')
    .slice(0, BANNER_ADMIN_MAX_LENGTH.cost);
}

/** 입력란 표시용 — 천 단위 콤마 */
export function formatBannerCostDisplay(raw: string): string {
  const digits = stripBannerCostDigits(raw);
  if (!digits) return '';
  const n = Number(digits);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('ko-KR');
}

/** 월광고금액(공급가) 숫자 — 빈 값이면 0 */
export function parseBannerCostAmount(raw: string): number {
  const digits = stripBannerCostDigits(raw);
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

/** 부가세 10% (원 단위 반올림) */
export function calcBannerVat10Amount(monthlyCostRaw: string): number {
  const base = parseBannerCostAmount(monthlyCostRaw);
  return Math.round(base * 0.1);
}

/** 월광고결제금액 = 월광고금액 + 부가세 */
export function calcBannerPaymentTotalAmount(monthlyCostRaw: string): number {
  const base = parseBannerCostAmount(monthlyCostRaw);
  return base + calcBannerVat10Amount(monthlyCostRaw);
}
