/** 커뮤니티 목록과 동일한 밝은 블루·슬레이트 톤 — 일당·아르바이트 「기업회원」 필터 전용 */
export const COMMUNITY_LIGHT_PAGE = {
  page: 'bg-[#d4dce8]',
  surface: 'bg-[#e4eaf4]',
  surfaceAlt: 'bg-[#d8e2ef]',
  strip: 'bg-[#c8d4e4]/95',
  stripBorder: 'border-[#a8b8cc]',
  border: 'border-[#b0c0d4]',
} as const;

/** MobileApp `MobileSiteInboxFab` — 기업회원 밝은 목록과 동기화 */
export const COMPLEX_EMPLOYER_LIGHT_EVENT = 'ilkkun-complex-employer-light';

export type ComplexEmployerLightEventDetail = { active: boolean };

export type ComplexEmployerLightTokens = {
  pageBg: string;
  filterStrip: string;
  select: string;
  chipAll: string;
  chipAllActive: string;
  chipEmployerActive: string;
  chipWorker: string;
  chipWorkerActive: string;
  cardShell: string;
  cardShellWaiting: string;
  cardShellHover: string;
  cardImageBox: string;
  cardImageFrame: string;
  cardRatingChip: string;
  cardCategoryPillar: string;
  cardCategoryIcon: string;
  cardCategoryText: string;
  cardSchedulePanel: string;
  cardScheduleRow: string;
  cardScheduleLabel: string;
  cardScheduleValue: string;
  cardTitle: string;
  cardTitleMuted: string;
  cardLabel: string;
  cardValue: string;
  cardInnerGrid: string;
  cardCommuteBar: string;
  cardAddress: string;
  cardMessageBox: string;
  cardMessageIcon: string;
  cardMessageText: string;
  cardMemberMeta: string;
  cardMemberMetaPersonal: string;
  cardReceiptNo: string;
  cardAmberAccent: string;
  cardPayPanel: string;
  cardPayAmount: string;
  cardPayUnit: string;
  emptyStateIcon: string;
  emptyStateTitle: string;
  emptyStateSub: string;
  emptyResetBtn: string;
  fabRegister: string;
  fabRegisterIcon: string;
  chipIdleBg: string;
  periodBadgePurple: string;
  periodBadgeBlue: string;
  periodBadgeIndigo: string;
  periodNegotiable: string;
  accentChipActive: string;
};

export function getComplexEmployerLightTokens(
  pageTitle: '일당' | '아르바이트',
): ComplexEmployerLightTokens {
  const accent =
    pageTitle === '일당'
      ? {
          chip: 'border-emerald-400/60 bg-emerald-50 text-emerald-800',
          chipActive: 'bg-emerald-600 border-emerald-500 text-white shadow-sm',
          periodNegotiable: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          fabRegister:
            'pointer-events-auto flex select-none items-center justify-center rounded-2xl border-2 border-emerald-600 bg-white shadow-[0_8px_28px_rgba(5,150,105,0.38),0_0_0_1px_rgba(16,185,129,0.12)_inset] touch-none active:scale-[0.97] transition-transform',
          fabRegisterIcon: 'text-emerald-600 drop-shadow-[0_0_8px_rgba(16,185,129,0.25)]',
          messageIcon: 'text-emerald-700',
        }
      : {
          chip: 'border-orange-400/60 bg-orange-50 text-orange-800',
          chipActive: 'bg-orange-600 border-orange-500 text-white shadow-sm',
          periodNegotiable: 'bg-orange-50 text-orange-800 border-orange-200',
          fabRegister:
            'pointer-events-auto flex select-none items-center justify-center rounded-2xl border-2 border-orange-600 bg-white shadow-[0_8px_28px_rgba(234,88,12,0.38),0_0_0_1px_rgba(249,115,22,0.12)_inset] touch-none active:scale-[0.97] transition-transform',
          fabRegisterIcon: 'text-orange-600 drop-shadow-[0_0_8px_rgba(249,115,22,0.25)]',
          messageIcon: 'text-orange-700',
        };

  return {
    pageBg: COMMUNITY_LIGHT_PAGE.page,
    filterStrip: `${COMMUNITY_LIGHT_PAGE.strip} ${COMMUNITY_LIGHT_PAGE.stripBorder}`,
    select: `bg-white border ${COMMUNITY_LIGHT_PAGE.border} text-stone-800 focus:border-indigo-400`,
    chipAll: `bg-[#d8e2ef] text-stone-600 border ${COMMUNITY_LIGHT_PAGE.border}`,
    chipAllActive: 'bg-indigo-600 text-white border-indigo-500 shadow-sm',
    chipEmployerActive: 'bg-indigo-600 text-white border-indigo-500 shadow-sm',
    chipWorker: `bg-[#d8e2ef] text-stone-600 border ${COMMUNITY_LIGHT_PAGE.border}`,
    chipWorkerActive: accent.chipActive,
    cardShell:
      'bg-[#e4eaf4] border-2 border-[#b0c0d4] shadow-md shadow-slate-400/20',
    cardShellWaiting:
      'border-2 border-indigo-300/90 shadow-md shadow-indigo-200/30 animate-[cyan-pulse-steady_3s_infinite]',
    cardShellHover: 'hover:border-indigo-400/70 hover:bg-[#d8e2ef]',
    cardImageBox:
      'bg-white border-2 border-stone-300 shadow-md',
    cardImageFrame: 'bg-white ring-1 ring-stone-200/80',
    cardRatingChip:
      'inline-flex min-h-[1.625rem] w-full items-center justify-center gap-1 rounded-lg border-2 border-amber-500 bg-stone-900 px-1.5 py-1 text-[10px] font-bold leading-tight text-white shadow-[0_2px_8px_rgba(15,23,42,0.18)]',
    cardCategoryPillar:
      'ilk-el-category-pillar border-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
    cardCategoryIcon: 'text-white drop-shadow-sm',
    cardCategoryText:
      'text-white font-black text-center leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]',
    cardSchedulePanel:
      'bg-white border-2 border-stone-300 rounded-xl shadow-sm',
    cardScheduleRow: 'flex items-stretch gap-1 min-h-[1.625rem]',
    cardScheduleLabel:
      'ilk-el-schedule-label inline-flex shrink-0 items-center rounded-md border border-stone-600 bg-stone-800 px-1.5 font-bold text-white shadow-sm',
    cardScheduleValue:
      'ilk-el-schedule-value min-w-0 flex-1 inline-flex items-center rounded-md border border-stone-300 bg-stone-50 px-1.5 font-bold text-stone-900',
    cardTitle: 'text-stone-900',
    cardTitleMuted: 'text-stone-500',
    cardLabel: 'text-stone-500',
    cardValue: 'text-stone-800',
    cardInnerGrid: 'bg-white border-2 border-stone-300 rounded-xl shadow-sm p-1.5',
    cardCommuteBar: 'border border-[#b0c0d4] bg-[#d8e2ef]/90 shadow-inner',
    cardAddress: 'text-stone-700',
    cardMessageBox:
      'border border-[#b0c0d4] bg-white/85 border-dashed',
    cardMessageIcon: accent.messageIcon,
    cardMessageText: 'text-stone-800',
    cardMemberMeta: 'text-stone-700',
    cardMemberMetaPersonal: 'text-teal-800',
    cardReceiptNo: 'text-emerald-800',
    cardAmberAccent: 'text-amber-800',
    cardPayPanel:
      'bg-white/95 border border-[#b0c0d4] shadow-inner from-white to-[#eef2f8]',
    cardPayAmount: 'text-emerald-700',
    cardPayUnit: 'text-emerald-600/80',
    emptyStateIcon: 'text-stone-400',
    emptyStateTitle: 'text-stone-600',
    emptyStateSub: 'text-stone-500',
    emptyResetBtn:
      'mt-4 px-3 py-1.5 rounded-lg bg-white border border-[#b0c0d4] text-[9px] font-bold text-stone-600 hover:bg-[#e4eaf4] hover:text-stone-800',
    fabRegister: accent.fabRegister,
    fabRegisterIcon: accent.fabRegisterIcon,
    chipIdleBg: 'bg-[#d8e2ef]/80 border-[#b0c0d4] text-stone-500',
    periodBadgePurple: 'bg-violet-100 text-violet-800 border-violet-200',
    periodBadgeBlue: 'bg-sky-100 text-sky-800 border-sky-200',
    periodBadgeIndigo: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    periodNegotiable: accent.periodNegotiable,
    accentChipActive: accent.chip,
  };
}
