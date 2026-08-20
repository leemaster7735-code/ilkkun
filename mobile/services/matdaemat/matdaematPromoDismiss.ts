/** 맛대맛 진입 광고 — 「하루 동안 보지 않기」 (localStorage, 24시간) */
const SUPPRESS_UNTIL_LS_KEY = 'ilkkun_matdaemat_promo_suppress_until_v1';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function isMatdaematPromoSuppressed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const until = Number(localStorage.getItem(SUPPRESS_UNTIL_LS_KEY) || 0);
    return until > Date.now();
  } catch {
    return false;
  }
}

export function suppressMatdaematPromoForOneDay(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SUPPRESS_UNTIL_LS_KEY, String(Date.now() + ONE_DAY_MS));
  } catch {
    /* ignore */
  }
}
