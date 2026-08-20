import React from 'react';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

export function getCategoryStyles(category: string) {
  switch (category) {
    case 'IT·디자인':
      return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40';
    case '요식업':
      return 'bg-orange-500/20 text-orange-400 border-orange-500/40';
    case '건설·현장':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/40';
    case '사무·회계':
      return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    case '교육·강사':
      return 'bg-purple-500/20 text-purple-400 border-purple-500/40';
    case '유통·판매':
      return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
    default:
      return 'bg-slate-500/20 text-slate-400 border-slate-500/40';
  }
}

export function getEmpTypeColor(type: string | undefined) {
  if (!type) return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
  if (type.includes('희망') || type === '일당') return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
  switch (type) {
    case ERRAND_CATEGORY_CANONICAL:
      return 'bg-amber-500/15 text-amber-200 border-amber-400/40';
    case '정규직':
      return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
    case '계약직':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case '임시직':
      return 'bg-violet-500/20 text-violet-300 border-violet-500/30';
    case '협의':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    default:
      return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
  }
}

export function normalizeRecruitPayType(payType?: string) {
  const t = String(payType || '').trim();
  if (!t) return '협의';
  /** 구인 급여형태 — 정확 일치 우선 (includes 오탐 방지) */
  if (t === '월급' || t === '연봉' || t === '협의' || t === '시급' || t === '주급' || t === '일당' || t === '제시') {
    return t;
  }
  if (t === '희망연봉') return '연봉';
  if (t === '희망월급') return '월급';
  if (t.includes('제시')) return '제시';
  if (t.includes('시급')) return '시급';
  if (t.includes('주급')) return '주급';
  if (t.includes('연봉')) return '연봉';
  if (t.includes('월급')) return '월급';
  if (t.includes('일당')) return '일당';
  if (t.includes('협의')) return '협의';
  return '협의';
}

export function getPayTypeColor(payType?: string) {
  const normalized = normalizeRecruitPayType(payType);
  if (normalized === '제시') return 'bg-amber-500/15 border-amber-400/35 text-amber-200';
  if (normalized === '일당') return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300';
  if (normalized === '시급') return 'bg-orange-500/10 border-orange-500/30 text-orange-300';
  if (normalized === '주급') return 'bg-violet-500/10 border-violet-500/25 text-violet-300';
  if (normalized === '월급') return 'bg-cyan-500/10 border-cyan-500/25 text-cyan-300';
  if (normalized === '연봉') return 'bg-amber-500/10 border-amber-500/25 text-amber-300';
  if (normalized === '협의') return 'bg-slate-500/20 border-slate-500/35 text-slate-200';
  return 'bg-slate-500/20 border-slate-500/35 text-slate-200';
}

export function renderCategoryWithDot(text: string | undefined) {
  const parts = String(text || '').split('·');
  if (parts.length === 1) return text;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-px text-center leading-tight">
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span className="px-0.5 text-[14px] font-bold leading-none text-current sm:text-[15px]">·</span>
          )}
        </React.Fragment>
      ))}
    </span>
  );
}

export type RecruitPageAccent = {
  borderSoft: string;
  icon: string;
  panelBorder: string;
  periodNegotiable: string;
};
