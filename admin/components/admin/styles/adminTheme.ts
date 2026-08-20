/**
 * 관리자 대시보드용 테마 클래스 맵
 */
export const ADMIN_THEME = {
  emerald: {
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    borderSoft: 'border-emerald-500/20',
    bgSoft: 'bg-emerald-500/10',
    headerBg: 'to-emerald-950',
    indicator: 'bg-emerald-500',
  },
  cyan: {
    text: 'text-cyan-400',
    border: 'border-cyan-500/30',
    borderSoft: 'border-cyan-500/20',
    bgSoft: 'bg-cyan-500/10',
    headerBg: 'to-cyan-950',
    indicator: 'bg-cyan-500',
  },
  purple: {
    text: 'text-purple-400',
    border: 'border-purple-500/30',
    borderSoft: 'border-purple-500/20',
    bgSoft: 'bg-purple-500/10',
    headerBg: 'to-purple-950',
    indicator: 'bg-purple-500',
  }
} as const;

export const GRADE_THEME = {
  A: 'bg-red-500/20 text-red-400 border-red-500/30',
  B: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  C: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
} as const;

export type AdminThemeType = keyof typeof ADMIN_THEME;
