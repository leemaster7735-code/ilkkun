export {
  MATCH_HISTORY_PAGE_TITLE,
  MATCH_HISTORY_LEGACY_PAGE_TITLE,
  isMatchHistoryPageTitle,
} from '@ilkkun/api/contract/recruitUiCanonical';

import { isMatchHistoryPageTitle } from '@ilkkun/api/contract/recruitUiCanonical';

/** 통합 SubPage 매칭내역·진행내역 라우트 — 제거됨. 각 메뉴 MatchTab 만 사용 */
export function isLegacyIntegratedMatchHistoryRoute(
  title: string | null | undefined,
): boolean {
  const t = String(title || '').trim();
  if (!t) return false;
  return isMatchHistoryPageTitle(t) || t === '매칭 완료';
}
