/**
 * 맛대맛 — 상호명 검색(한·영·별칭) → 배달주문 대상 매칭.
 */
import {
  ALL_MDM_STORES,
  ALL_MENU_CATEGORY_SAMPLE_STORES,
  DOKKAEBI_DEALS,
  OPEN_STORES,
  storeToOrderTarget,
  tickerToOrderTarget,
  type MdmOrderTarget,
  type MdmSearchResult,
  type MdmStore,
  type MdmTickerItem,
} from './matdaematMockData';
import { matchMdmMenuCategory } from './mdmMenuCategories';

export type MdmStoreSearchHit =
  | { kind: 'store'; store: MdmStore; score: number }
  | { kind: 'ticker'; item: MdmTickerItem; section: 'dokkaebi' | 'open'; score: number };

/** canonical(정규 상호) → 검색 별칭 — 예: bbq ↔ 비비큐 */
export const MDM_STORE_CANONICAL_ALIASES: Record<string, string[]> = {
  bbq: ['bbq', '비비큐', '비비큐치킨', 'bbq치킨'],
  '도깨비버거': ['도깨비버거', '버거'],
  '행운반점': ['행운반점', '행운 반점'],
  '바삭치킨하우스': ['바삭치킨하우스', '바삭 치킨하우스'],
};

function normToken(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function registerAlias(map: Map<string, Set<string>>, canonical: string, aliases: string[]) {
  const canon = normToken(canonical);
  if (!canon) return;
  const bucket = map.get(canon) ?? new Set<string>();
  bucket.add(canon);
  for (const a of aliases) {
    const t = normToken(a);
    if (t) bucket.add(t);
  }
  map.set(canon, bucket);
}

function buildAliasIndex(): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();

  for (const store of ALL_MDM_STORES) {
    registerAlias(index, store.name, [store.name, store.category, ...store.tags]);
  }
  for (const store of ALL_MENU_CATEGORY_SAMPLE_STORES) {
    registerAlias(index, store.name, [store.name, store.category, ...store.tags]);
  }
  for (const item of DOKKAEBI_DEALS) {
    registerAlias(index, item.storeName, [item.storeName, item.menuName || '']);
  }
  for (const item of OPEN_STORES) {
    registerAlias(index, item.storeName, [item.storeName, item.menuName || '']);
  }
  for (const [canonical, aliases] of Object.entries(MDM_STORE_CANONICAL_ALIASES)) {
    registerAlias(index, canonical, aliases);
  }

  return index;
}

const ALIAS_INDEX = buildAliasIndex();

/** 쿼리에 대응하는 canonical 토큰 집합 (별칭 확장) */
export function expandMdmStoreQueryTokens(raw: string): Set<string> {
  const q = normToken(raw);
  const out = new Set<string>();
  if (!q) return out;
  out.add(q);

  for (const [canonical, tokens] of ALIAS_INDEX.entries()) {
    const hit = [...tokens].some((t) => t === q || t.includes(q) || q.includes(t));
    if (hit) {
      out.add(canonical);
      for (const t of tokens) out.add(t);
    }
  }
  return out;
}

function scoreNameMatch(queryTokens: Set<string>, candidateNames: string[]): number {
  if (!queryTokens.size) return 0;
  let best = 0;
  for (const name of candidateNames) {
    const n = normToken(name);
    if (!n) continue;
    for (const q of queryTokens) {
      if (!q) continue;
      if (n === q) best = Math.max(best, 100);
      else if (n.includes(q) || q.includes(n)) best = Math.max(best, 72);
    }
  }
  return best;
}

function tickerHits(section: 'dokkaebi' | 'open', items: MdmTickerItem[], queryTokens: Set<string>): MdmStoreSearchHit[] {
  return items
    .map((item) => {
      const score = scoreNameMatch(queryTokens, [
        item.storeName,
        ...(MDM_STORE_CANONICAL_ALIASES[normToken(item.storeName)] ?? []),
        item.menuName || '',
      ]);
      return score > 0 ? ({ kind: 'ticker' as const, item, section, score }) : null;
    })
    .filter((x): x is MdmStoreSearchHit => x != null);
}

/** 상호명·별칭으로 매칭된 전체 후보 */
export function findMdmStoreSearchHits(raw: string): MdmStoreSearchHit[] {
  const queryTokens = expandMdmStoreQueryTokens(raw);
  if (!queryTokens.size) return [];

  const searchableStores = [...ALL_MDM_STORES, ...ALL_MENU_CATEGORY_SAMPLE_STORES];
  const storeHits: MdmStoreSearchHit[] = searchableStores.map((store) => {
    const score = scoreNameMatch(queryTokens, [
      store.name,
      ...(MDM_STORE_CANONICAL_ALIASES[normToken(store.name)] ?? []),
      store.category,
      ...store.tags,
    ]);
    return score > 0 ? { kind: 'store' as const, store, score } : null;
  }).filter((x): x is MdmStoreSearchHit => x != null);

  const hits = [
    ...storeHits,
    ...tickerHits('dokkaebi', DOKKAEBI_DEALS, queryTokens),
    ...tickerHits('open', OPEN_STORES, queryTokens),
  ];

  return hits.sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind));
}

/** 배달주문 직행 — 최고 점수 1건 (동점 2건 이상이면 null → 목록 검색으로) */
export function findBestMdmStoreHit(raw: string, minScore = 70): MdmStoreSearchHit | null {
  const hits = findMdmStoreSearchHits(raw);
  if (hits.length === 0) return null;
  const top = hits[0]!.score;
  if (top < minScore) return null;
  const leaders = hits.filter((h) => h.score === top);
  if (leaders.length !== 1) return null;
  return leaders[0]!;
}

/** 정확 상호 일치 시 동점 허용 없이 1건 반환 (점수 100) */
export function findExactMdmStoreHit(raw: string): MdmStoreSearchHit | null {
  const hits = findMdmStoreSearchHits(raw).filter((h) => h.score >= 100);
  if (hits.length === 1) return hits[0]!;
  return findBestMdmStoreHit(raw, 95);
}

export function mdmStoreSearchHitToOrderTarget(hit: MdmStoreSearchHit): MdmOrderTarget {
  if (hit.kind === 'store') return storeToOrderTarget(hit.store);
  return tickerToOrderTarget(hit.item, hit.section);
}

/** 상호명·별칭 검색 결과(목록 화면용) */
export function searchMdmByStoreName(raw: string): MdmSearchResult | null {
  const hits = findMdmStoreSearchHits(raw).filter((h) => h.score >= 70);
  if (hits.length === 0) return null;

  const storeMap = new Map<string, MdmStore>();
  for (const h of hits) {
    if (h.kind === 'store') storeMap.set(h.store.id, h.store);
  }
  if (storeMap.size > 0) {
    return {
      kind: 'stores',
      label: raw.trim() || '검색',
      stores: [...storeMap.values()].sort((a, b) => b.rating - a.rating),
    };
  }

  const openIds = new Set(OPEN_STORES.map((o) => o.id));
  const tickerMap = new Map<string, MdmTickerItem>();
  for (const h of hits) {
    if (h.kind === 'ticker') tickerMap.set(h.item.id, h.item);
  }
  const items = [...tickerMap.values()];
  if (items.length === 0) return null;
  const label = items.some((i) => openIds.has(i.id)) ? '오픈상점' : '도깨비할인';
  return { kind: 'ticker', label: raw.trim() || label, items };
}

/** 상호명 검색인지(카테고리 필터·음식명 일반 검색과 구분) */
export function isLikelyMdmStoreNameQuery(raw: string): boolean {
  const q = normToken(raw);
  if (!q || q.length < 2) return false;
  if (matchMdmMenuCategory(raw)) return false;
  if (['피자', '치킨', '야식', 'pizza', 'chicken', '도깨비할인', '도깨비', '오픈상점', '오픈'].includes(q)) {
    return false;
  }
  return findMdmStoreSearchHits(raw).length > 0;
}
