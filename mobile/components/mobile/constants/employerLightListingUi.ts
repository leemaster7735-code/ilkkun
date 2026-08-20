import type { ComplexEmployerLightTokens } from './complexEmployerLightTheme';

/** 밝은 카드 — 분야 칼럼(실색 + 흰 글자, 주소 배지와 동일 대비) */
export function getEmployerLightCategoryPillar(category: string): string {
  switch (category) {
    case 'IT·디자인':
      return 'bg-cyan-700 border-cyan-800';
    case '요식업':
      return 'bg-orange-600 border-orange-700';
    case '건설·현장':
      return 'bg-blue-700 border-blue-800';
    case '사무·회계':
      return 'bg-emerald-700 border-emerald-800';
    case '교육·강사':
      return 'bg-violet-700 border-violet-800';
    case '유통·판매':
      return 'bg-amber-700 border-amber-800';
    default:
      return 'bg-slate-800 border-slate-900';
  }
}

export function resolveEmployerLightCategoryPillarClass(
  employerLight: ComplexEmployerLightTokens | null,
  category: string,
  darkFallback: string,
): string {
  if (!employerLight) return darkFallback;
  return `${employerLight.cardCategoryPillar} ${getEmployerLightCategoryPillar(category)}`;
}
