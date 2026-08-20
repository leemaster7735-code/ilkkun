/**
 * 맛대맛 — 음성/자연어 검색어를 Gemini 백엔드(/api/matdaemat/search)로 보내
 * 핵심 음식 키워드(food_name)·상호명(store_name)을 추출한다.
 */
import { getApiBaseUrl } from '../api/apiConfig';
import { MATDAEMAT_API } from './matdaematEndpoints';
import {
  findBestMdmStoreHit,
  findExactMdmStoreHit,
  type MdmStoreSearchHit,
} from './matdaematStoreSearch';

export type MdmKeywordResult = {
  keyword: string;
  storeName?: string;
  source: 'gemini' | 'fallback' | 'local';
};

export type MdmSearchIntent =
  | { mode: 'store'; hit: MdmStoreSearchHit; source: 'local' | 'gemini' | 'fallback' }
  | { mode: 'food'; keyword: string; source: 'gemini' | 'fallback' | 'local' };

/** 자연어/음성 인식 문장 → 음식 키워드. 네트워크/키 없으면 원문 반환. */
export async function resolveMdmKeyword(query: string, timeoutMs = 6000): Promise<MdmKeywordResult> {
  const text = String(query || '').trim();
  if (!text) return { keyword: '', source: 'local' };

  const localStore = findExactMdmStoreHit(text) ?? findBestMdmStoreHit(text);
  if (localStore) {
    const name = localStore.kind === 'store' ? localStore.store.name : localStore.item.storeName;
    return { keyword: text, storeName: name, source: 'local' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const base = getApiBaseUrl().replace(/\/$/, '');
    const res = await fetch(`${base}${MATDAEMAT_API.SEARCH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: text }),
      signal: controller.signal,
    });
    if (!res.ok) return { keyword: text, source: 'local' };
    const data = (await res.json()) as {
      ok?: boolean;
      analysis?: { food_name?: string; store_name?: string };
      source?: string;
    };
    const food = String(data?.analysis?.food_name || '').trim();
    const store = String(data?.analysis?.store_name || '').trim();
    const src = data.source === 'gemini' ? 'gemini' : 'fallback';
    if (data?.ok) {
      return {
        keyword: food || text,
        storeName: store || undefined,
        source: src,
      };
    }
    return { keyword: text, source: 'local' };
  } catch {
    return { keyword: text, source: 'local' };
  } finally {
    clearTimeout(timer);
  }
}

/** 상호 직행 우선 → 없으면 음식/카테고리 키워드 검색 */
export async function resolveMdmSearchIntent(query: string): Promise<MdmSearchIntent> {
  const text = String(query || '').trim();
  if (!text) return { mode: 'food', keyword: '', source: 'local' };

  const direct = findExactMdmStoreHit(text) ?? findBestMdmStoreHit(text);
  if (direct) return { mode: 'store', hit: direct, source: 'local' };

  const resolved = await resolveMdmKeyword(text);
  if (resolved.storeName) {
    const fromName = findExactMdmStoreHit(resolved.storeName) ?? findBestMdmStoreHit(resolved.storeName);
    if (fromName) {
      return { mode: 'store', hit: fromName, source: resolved.source === 'local' ? 'local' : resolved.source };
    }
  }

  const fromKeyword = findExactMdmStoreHit(resolved.keyword) ?? findBestMdmStoreHit(resolved.keyword);
  if (fromKeyword) {
    return { mode: 'store', hit: fromKeyword, source: resolved.source === 'local' ? 'local' : resolved.source };
  }

  return {
    mode: 'food',
    keyword: resolved.keyword || text,
    source: resolved.source,
  };
}
