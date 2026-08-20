/** 구인·구직·일당·아르바이트 목록/카드 메타 칩 — 활성·비활성 통일 */

export const LISTING_CHIP_TEXT = 'text-[11px] font-bold leading-tight tracking-tight';

/** 평점 — 항상 강조(활성) 표시 */
export const LISTING_RATING_CHIP_ACTIVE =
  'inline-flex min-h-[1.375rem] items-center gap-1 rounded-md border border-amber-400/75 bg-gradient-to-r from-amber-500/40 via-amber-500/30 to-amber-600/25 px-1.5 py-px text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.38)] transition-colors active:scale-[0.98]';

export const listingChipInactive =
  'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-white/12 bg-slate-950/75 px-2 py-0.5 text-white/38 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';

export const listingChipActiveInsurance =
  'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-emerald-400/55 bg-emerald-500/22 px-2 py-0.5 text-emerald-100 shadow-[0_0_10px_rgba(16,185,129,0.12)]';

export const listingChipActiveSeverance =
  'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-blue-400/55 bg-blue-500/22 px-2 py-0.5 text-blue-100 shadow-[0_0_10px_rgba(59,130,246,0.12)]';

export const listingMetaGroupShell =
  'rounded-xl border border-white/10 bg-gradient-to-b from-slate-950/90 to-black/50 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]';
