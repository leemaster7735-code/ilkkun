/** 맛대맛 메뉴판 카테고리 */
export const MDM_MENU_CATEGORIES = [
  '한식',
  '중식',
  '일식',
  '양식',
  '치킨',
  '피자',
  '분식',
  '족발·보쌈',
  '패스트푸드',
  '카페',
  '도시락·죽',
] as const;

export type MdmMenuCategory = (typeof MDM_MENU_CATEGORIES)[number];

export function matchMdmMenuCategory(query: string): MdmMenuCategory | null {
  const t = query.trim().replace(/\s+/g, '');
  if (!t) return null;
  for (const cat of MDM_MENU_CATEGORIES) {
    const norm = cat.replace(/\s+/g, '');
    if (t === norm || t.includes(norm) || norm.includes(t)) return cat;
  }
  return null;
}
