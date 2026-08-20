/** 심부름 매칭 탭 — 구인·구직·일당·아르바이트 MH 행 제외 */
const FOUR_RECRUIT_MENUS = new Set(['구인', '구직', '일당', '아르바이트']);

export function isFourMenuRecruitMatchHistoryRow(row: Record<string, unknown>): boolean {
  if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  const src = String((row as { matchSourcePage?: string }).matchSourcePage || '').trim();
  const page = String((row as { page?: string }).page || '').trim();
  const cat = String((row as { category?: string }).category || '').trim();
  if (FOUR_RECRUIT_MENUS.has(src) || FOUR_RECRUIT_MENUS.has(page) || FOUR_RECRUIT_MENUS.has(cat)) {
    return true;
  }
  const t = String((row as { type?: string }).type || '').trim();
  if (t === 'seeker' && (src === '구직' || cat === '구직' || page === '구직')) return true;
  if (
    t === 'posting' &&
    (FOUR_RECRUIT_MENUS.has(cat) || FOUR_RECRUIT_MENUS.has(src))
  ) {
    return true;
  }
  return false;
}
