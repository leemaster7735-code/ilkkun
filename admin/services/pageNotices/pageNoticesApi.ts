/**
 * Node `GET/PUT /api/mobile-page-notices` — `mobile_config_docs` (title_key=page_notices, doc_key=main).
 * 공개 GET은 Authorization 없음(CORS 프리플라이트 최소화).
 */

import { API_PATHS, OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import { adminNodeApiUrl } from '../api/adminNodeApi';
import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';
import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';
import {
  PAGE_NOTICE_PAGE_KEYS,
  type PageNoticeItem,
  type PageNoticePageKey,
  defaultPageNotices,
} from './pageNoticeStore';

function headersForPublicPageNoticesGet(): HeadersInit {
  return {
    Accept: 'application/json',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  };
}

function withCacheBustQuery(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

function uid(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeNoticeRowArray(raw: unknown): PageNoticeItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((it) => it && typeof (it as PageNoticeItem).title === 'string')
    .map((it) => ({
      id: typeof (it as PageNoticeItem).id === 'string' && (it as PageNoticeItem).id.trim()
        ? (it as PageNoticeItem).id.trim()
        : uid(),
      title: String((it as PageNoticeItem).title || '').trim(),
      body: typeof (it as PageNoticeItem).body === 'string' ? (it as PageNoticeItem).body : '',
    }))
    .filter((it) => it.title.length > 0);
}

/**
 * 서버 `pages`에 없는 키는 `defaultPageNotices()` 유지, 응답에 포함된 키만 서버 배열로 덮어씀.
 */
export function mergeRemotePageNoticesIntoEditor(
  apiPages: Record<string, unknown> | undefined,
): Record<PageNoticePageKey, PageNoticeItem[]> {
  const emptyShell = (): Record<PageNoticePageKey, PageNoticeItem[]> => {
    const o = {} as Record<PageNoticePageKey, PageNoticeItem[]>;
    for (const k of PAGE_NOTICE_PAGE_KEYS) o[k] = [];
    return o;
  };
  if (!apiPages || typeof apiPages !== 'object') return { ...defaultPageNotices() };
  /** 구버전·부분 응답에서 빠진 슬롯은 샘플이 아니라 빈 목록(모바일과 동일 정책). */
  if (Object.keys(apiPages).length === 0) return emptyShell();
  const out = emptyShell();
  for (const k of PAGE_NOTICE_PAGE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(apiPages, k)) {
      out[k] = normalizeNoticeRowArray(apiPages[k]);
      continue;
    }
    if (k === OPERATOR_CHAT_PAGE_TITLE && Object.prototype.hasOwnProperty.call(apiPages, OPERATOR_CHAT_PAGE_TITLE_LEGACY)) {
      out[k] = normalizeNoticeRowArray(apiPages[OPERATOR_CHAT_PAGE_TITLE_LEGACY]);
    }
  }
  return out;
}

/** 전체 PUT 본문 — 제목 공백만인 항목 제외(서버 정규화와 동일). */
export function buildPageNoticesPutBody(
  data: Record<PageNoticePageKey, PageNoticeItem[]>,
): Record<string, PageNoticeItem[]> {
  const pages: Record<string, PageNoticeItem[]> = {};
  for (const k of PAGE_NOTICE_PAGE_KEYS) {
    pages[k] = (data[k] || [])
      .map((it) => ({
        id: typeof it.id === 'string' && it.id.trim() ? it.id.trim() : uid(),
        title: String(it.title || '').trim(),
        body: typeof it.body === 'string' ? it.body : '',
      }))
      .filter((it) => it.title.length > 0);
  }
  return pages;
}

export type PageNoticesSaveResult =
  | { ok: true; merged?: Record<PageNoticePageKey, PageNoticeItem[]> }
  | { ok: false; status?: number; message: string };

async function getJsonPagesFromResponse(res: Response): Promise<Record<string, unknown> | undefined> {
  try {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return undefined;
    const data = (await res.json()) as { pages?: Record<string, unknown> };
    if (data.pages && typeof data.pages === 'object') return data.pages as Record<string, unknown>;
  } catch {
    /* */
  }
  return undefined;
}

async function loadFromUrl(url: string, signal?: AbortSignal): Promise<Record<PageNoticePageKey, PageNoticeItem[]> | null> {
  const res = await fetch(withCacheBustQuery(url), {
    method: 'GET',
    headers: headersForPublicPageNoticesGet(),
    signal,
    cache: 'no-store',
  });
  const pages = (await getJsonPagesFromResponse(res)) ?? {};
  const merged = mergeRemotePageNoticesIntoEditor(pages);
  if (res.ok) return merged;
  if (res.status === 503) return merged;
  return null;
}

export async function fetchMobilePageNoticesMap(
  signal?: AbortSignal,
): Promise<Record<PageNoticePageKey, PageNoticeItem[]> | null> {
  if (!isMemberSignupApiEnabled()) return null;
  try {
    return await loadFromUrl(adminNodeApiUrl(API_PATHS.MOBILE_PAGE_NOTICES), signal);
  } catch {
    return null;
  }
}

async function putPageNoticesMapUrl(
  url: string,
  headers: HeadersInit,
  pages: Record<string, PageNoticeItem[]>,
  signal?: AbortSignal,
): Promise<PageNoticesSaveResult> {
  const body = JSON.stringify({ pages });
  let res = await fetch(url, { method: 'PUT', headers, body, signal });
  if (res.status === 405) {
    res = await fetch(url, { method: 'POST', headers, body, signal });
  }
  if (res.ok) {
    let merged: Record<PageNoticePageKey, PageNoticeItem[]> | undefined;
    try {
      const pagesFromBody = await getJsonPagesFromResponse(res);
      if (pagesFromBody) merged = mergeRemotePageNoticesIntoEditor(pagesFromBody);
    } catch {
      /* */
    }
    return { ok: true, merged };
  }
  let message = `HTTP ${res.status}`;
  try {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const j = (await res.json()) as { message?: string };
      if (j?.message) message = String(j.message);
    } else {
      const t = await res.text();
      if (t) message = t.slice(0, 400);
    }
  } catch {
    /* */
  }
  if (res.status === 404) {
    message += ' — Nginx에서 /api/mobile-page-notices 가 Node로 가는지 확인하세요.';
  }
  if (res.status === 401) {
    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';
  }
  return { ok: false, status: res.status, message };
}

export async function saveMobilePageNoticesMapFull(
  map: Record<PageNoticePageKey, PageNoticeItem[]>,
  signal?: AbortSignal,
): Promise<PageNoticesSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  const pages = buildPageNoticesPutBody(map);
  try {
    return await putPageNoticesMapUrl(adminNodeApiUrl(API_PATHS.MOBILE_PAGE_NOTICES), buildNodeAdminHeaders(), pages, signal);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
