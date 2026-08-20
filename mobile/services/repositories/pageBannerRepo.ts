import type { Banner } from '../../types';
import { fetchPublicApiJsonWithMeta } from '../api/publicApiFetch';
import {
  PAGE_AD_SLOT_KEYS,
  type PageAdSlotKey,
  canonicalPageBannerSlotKey,
} from '../pageAds/pageAdSlotMap';
import { schedulePrefetchBannerLists } from '../assets/bannerImageCache';
import { isBannerActiveOnDay, extractMobileBannerImageRaw } from './bannerRepo';
import { ENDPOINTS } from '../api/endpoints';

const MENU_PAGE_SLOT_MAP: Record<string, PageAdSlotKey[]> = {
  guin: ['recruit', 'search'],
  alba: ['alba'],
  'daily-wage': ['daily'],
  'store-transfer': ['storeTransfer'],
  auction: ['closeout'],
  errand: ['errand'],
};

export type MenuBannerKey = keyof typeof MENU_PAGE_SLOT_MAP;

export function findMenuKeyByPageSlot(slot: PageAdSlotKey): MenuBannerKey | null {
  for (const [menuKey, slots] of Object.entries(MENU_PAGE_SLOT_MAP)) {
    if (slots.includes(slot)) return menuKey as MenuBannerKey;
  }
  return null;
}

/**
 * 메인 배너(`GET /api/mobile-banners` → `{ banners }`)와 페이지 배너(`GET /api/mobile-page-banners` → `{ pages }`)는
 * 서로 다른 API·저장소입니다. 응답·state·localStorage 키를 섞으면 상·하단·배너광고가 동시에 사라집니다.
 *
 * DB(`mobile_ads`): scope `main_top`|`main_bottom` = 광고관리메인, scope `page` + page_key = 배너광고
 * 부분 `pages` 응답은 포함된 슬롯 키만 덮어씁니다.
 */

/** v3: 메뉴 분리 롤백 후 캐시 완전 초기화 — 이전 v2 잘못된 데이터 방지 */
const STORAGE_KEY = 'ilkkun_page_banners_v3';
/** GET 응답 ETag·Last-Modified — 서버가 보낼 때만 동기화 스킵에 사용 */
const STORAGE_SYNC_META_KEY = 'ilkkun_page_banners_v3_http_meta';

/** 따옴표·W/"weak" 접두 비교 정규화 — 캐시 히트 스킵 시 오탐 방지 */
function normalizeEtagForCompare(raw: string | null | undefined): string {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  s = s.replace(/^W\//i, '').trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/** data URL·초대형 image 문자열은 localStorage 한도(~5MB)를 넘기므로 저장 시 제거 */
const MAX_IMAGE_CHARS_FOR_STORAGE = 12_000;

let sessionPageBannersMap: Record<PageAdSlotKey, Banner[]> | null = null;

function cloneMap(map: Record<PageAdSlotKey, Banner[]>): Record<PageAdSlotKey, Banner[]> {
  const o = emptyMap();
  for (const k of PAGE_AD_SLOT_KEYS) {
    o[k] = [...(map[k] || [])].map((b) => ({ ...b }));
  }
  return o;
}

function stripHeavyImagesForLocalStorage(map: Record<PageAdSlotKey, Banner[]>): Record<PageAdSlotKey, Banner[]> {
  const o = emptyMap();
  for (const k of PAGE_AD_SLOT_KEYS) {
    o[k] = (map[k] || []).map((b, i) => {
      const img = String(b.image || '');
      const tooBig = img.startsWith('data:') || img.length > MAX_IMAGE_CHARS_FOR_STORAGE;
      return normalizeBanner(tooBig ? { ...b, image: '' } : b, i);
    });
  }
  return o;
}

function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const name = (e as { name?: string }).name;
  if (name === 'QuotaExceededError') return true;
  const code = (e as { code?: number }).code;
  return code === 22;
}

function sortByOrder(a: Banner, b: Banner): number {
  return (a.order || 0) - (b.order || 0);
}

function normalizeIsoDay(raw: unknown, fallback: string): string {
  const s = String(raw ?? '')
    .trim()
    .replace(/\./g, '-')
    .replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const t = s.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return fallback;
}

function normalizeBanner(raw: Banner, index: number): Banner {
  const b = raw && typeof raw === 'object' ? raw : ({} as Banner);
  const id = Number.isFinite(Number(b.id)) ? Number(b.id) : index + 1;
  const order = Number.isFinite(Number(b.order)) ? Number(b.order) : index + 1;
  const rawInquiry = (b as any).enableInquiryForm;
  const enableInquiryForm =
    rawInquiry === true ||
    rawInquiry === 1 ||
    String(rawInquiry).toLowerCase() === '1' ||
    String(rawInquiry).toLowerCase() === 'true' ||
    String(rawInquiry).toLowerCase() === 'yes';
  return {
    ...b,
    id,
    image: String(b.image || ''),
    title: String(b.title || ''),
    subtitle: String(b.subtitle || ''),
    linkUrl: String(b.linkUrl || ''),
    startDate: normalizeIsoDay((b as any).startDate, '1970-01-01'),
    endDate: normalizeIsoDay((b as any).endDate, '2099-12-31'),
    position: (b.position === 'bottom' ? 'bottom' : 'top') as Banner['position'],
    order,
    enableInquiryForm,
  };
}

function cloneMapFromPrevious(previous: Record<PageAdSlotKey, Banner[]>): Record<PageAdSlotKey, Banner[]> {
  const o = emptyMap();
  for (const k of PAGE_AD_SLOT_KEYS) {
    o[k] = [...(previous[k] || [])].map((b, i) => normalizeBanner(b, i));
  }
  return o;
}

/**
 * 서버 `pages` 객체를 이전 맵에 병합: **응답에 실제로 포함된 키(표준 슬롯으로 귀속되는 것)만** 덮어씀.
 * 나머지 슬롯·로컬 값은 유지 — 부분 `pages`로 전체 맵을 통째로 바꾸지 않음(PC 관리자·API 레퍼런스와 동일).
 */
export function mergeServerPagesPayloadIntoLocalMap(
  pagesRaw: Record<string, unknown>,
  previous: Record<PageAdSlotKey, Banner[]>,
): Record<PageAdSlotKey, Banner[]> {
  const next = cloneMapFromPrevious(previous);
  for (const rawKey of Object.keys(pagesRaw)) {
    const slot = canonicalPageBannerSlotKey(rawKey);
    if (!slot) continue;
    const arr = pagesRaw[rawKey];
    if (!Array.isArray(arr)) continue;
    next[slot] = arr.map((b, i) => normalizeBanner(b as Banner, i));
  }
  return next;
}

function emptyMap(): Record<PageAdSlotKey, Banner[]> {
  const o = {} as Record<PageAdSlotKey, Banner[]>;
  for (const k of PAGE_AD_SLOT_KEYS) o[k] = [];
  return o;
}

export function loadPageBannersMap(): Record<PageAdSlotKey, Banner[]> {
  const base = emptyMap();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw != null && raw !== '') {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const k of PAGE_AD_SLOT_KEYS) {
          const arr = Array.isArray((parsed as Record<string, unknown>)[k])
            ? ((parsed as Record<string, unknown>)[k] as Banner[])
            : [];
          base[k] = arr.map((b, i) => normalizeBanner(b, i));
        }
      }
    }
  } catch {
    /* ignore */
  }
  if (sessionPageBannersMap) {
    for (const k of PAGE_AD_SLOT_KEYS) {
      const sess = sessionPageBannersMap[k];
      /**
       * 빈 배열(슬롯 전체 삭제)도 최신 상태다.
       * 과거에는 `length > 0`일 때만 덮어써 삭제 직후 로컬 구캐시가 되살아나는 문제가 있었다.
       */
      if (Array.isArray(sess)) {
        base[k] = sess.map((b, i) => normalizeBanner(b, i));
      }
    }
  }
  return base;
}

export function savePageBannersMap(
  map: Record<PageAdSlotKey, Banner[]>,
  opts?: { etag?: string | null; lastModified?: string | null },
): void {
  const out = emptyMap();
  for (const k of PAGE_AD_SLOT_KEYS) {
    out[k] = [...(map[k] || [])].sort(sortByOrder);
  }
  sessionPageBannersMap = cloneMap(out);
  const persist = (payload: Record<PageAdSlotKey, Banner[]>) => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* 일부 브라우저 strict 모드 */
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    /** 스킵 조건과 짝을 맞추려면 ETag·LM 둘 다 있어야 함(하나만 있으면 매 요청 반영·메타 불기록). */
    if (opts?.etag != null && opts.lastModified != null) {
      try {
        const etag = normalizeEtagForCompare(opts.etag);
        const lm = String(opts.lastModified || '').trim();
        if (etag && lm) {
          localStorage.setItem(STORAGE_SYNC_META_KEY, JSON.stringify({ etag, lm }));
        }
      } catch {
        /* ignore */
      }
    }
  };
  try {
    persist(out);
  } catch (e) {
    if (isQuotaError(e)) {
      try {
        const stripped = stripHeavyImagesForLocalStorage(out);
        persist(stripped);
        if (import.meta.env.DEV) {
          console.warn(
            '[pageBannerRepo] localStorage quota: saved without large/base64 images; in-memory cache keeps full payload for this tab.',
          );
        }
      } catch (_e2) {
        try {
          localStorage.removeItem(STORAGE_KEY);
          persist(stripHeavyImagesForLocalStorage(out));
        } catch (e3) {
          console.error('Failed to save page banners', e3);
        }
      }
    } else {
      console.error('Failed to save page banners', e);
    }
  }
  window.dispatchEvent(new Event('page-banner-update'));
  const allBanners = PAGE_AD_SLOT_KEYS.flatMap((k) => out[k] || []);
  if (allBanners.length > 0) {
    schedulePrefetchBannerLists([allBanners], { priority: 'high' });
  }
}

function readPageBannersMapFromLocalStorageOnly(): Record<PageAdSlotKey, Banner[]> {
  const base = emptyMap();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw != null && raw !== '') {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const k of PAGE_AD_SLOT_KEYS) {
          const arr = Array.isArray((parsed as Record<string, unknown>)[k])
            ? ((parsed as Record<string, unknown>)[k] as Banner[])
            : [];
          base[k] = arr.map((b, i) => normalizeBanner(b, i));
        }
      }
    }
  } catch {
    /* ignore */
  }
  return base;
}

/** localStorage 에 이미지가 비어 있는 행이 있으면 ETag 스킵하지 않음(quota strip 후 새로고침 시 빈 배ner 방지) */
function pageBannerLocalCacheMissingImages(): boolean {
  const map = readPageBannersMapFromLocalStorageOnly();
  for (const k of PAGE_AD_SLOT_KEYS) {
    for (const b of map[k] || []) {
      if (isBannerActiveOnDay(b) && !extractMobileBannerImageRaw(b).length) {
        return true;
      }
    }
  }
  return false;
}

function hydrateSessionPageBannersFromLocalIfNeeded(): void {
  if (sessionPageBannersMap) return;
  sessionPageBannersMap = cloneMap(readPageBannersMapFromLocalStorageOnly());
}

/** 오늘 기준 노출 가능한 배너만 */
export function getActivePageBanners(slot: PageAdSlotKey): Banner[] {
  const map = loadPageBannersMap();
  const list = map[slot] || [];
  const active = list
    .filter((b) => {
      const dayOk = isBannerActiveOnDay(b);
      const imgOk = extractMobileBannerImageRaw(b).length > 0;
      return dayOk && imgOk;
    })
    .sort(sortByOrder);
  return active;
}

let pageBannerSyncInFlight: Promise<boolean> | null = null;

/** Spring/프록시 래핑(`data.pages`)과 Node 직접(`pages`) 모두 수용 */
function extractPagesRecord(data: unknown): Record<string, unknown> | null {
  if (data == null || typeof data !== 'object' || Array.isArray(data)) return null;
  const root = data as Record<string, unknown>;
  let pages: unknown = root.pages;
  if (
    (pages === undefined || pages === null) &&
    root.data != null &&
    typeof root.data === 'object' &&
    !Array.isArray(root.data)
  ) {
    pages = (root.data as Record<string, unknown>).pages;
  }
  if (pages == null) return null;
  if (typeof pages !== 'object' || Array.isArray(pages)) return null;
  return pages as Record<string, unknown>;
}

/** 페이지 슬롯 광고 — `GET /api/mobile-page-banners` 단일 경로(메인 top/bottom 과 분리) */
export async function syncPageBannersFromServer(opts?: { force?: boolean }): Promise<boolean> {
  if (pageBannerSyncInFlight) return pageBannerSyncInFlight;
  pageBannerSyncInFlight = (async () => {
    const pullOnce = async (): Promise<boolean> => {
      const pulled = await fetchPublicApiJsonWithMeta<unknown>(`/mobile-page-banners?_=${Date.now()}`, {
        signal: AbortSignal.timeout(25_000),
      });
      if (!pulled) return false;
      const pagesRaw = extractPagesRecord(pulled.data);
      if (pagesRaw == null) return false;

      const etagN = normalizeEtagForCompare(pulled.etag);
      const lmN = String(pulled.lastModified || '').trim();
      let prevMeta: { etag?: string; lm?: string } = {};
      try {
        const rawMeta = localStorage.getItem(STORAGE_SYNC_META_KEY);
        prevMeta = rawMeta ? (JSON.parse(rawMeta) as typeof prevMeta) : {};
      } catch {
        prevMeta = {};
      }
      const prevEtag = normalizeEtagForCompare(prevMeta.etag ?? '');
      const prevLm = String(prevMeta.lm || '').trim();
      const fingerprintComplete =
        !opts?.force &&
        etagN.length > 0 &&
        lmN.length > 0 &&
        prevEtag.length > 0 &&
        prevLm.length > 0 &&
        etagN === prevEtag &&
        lmN === prevLm &&
        !pageBannerLocalCacheMissingImages();

      if (fingerprintComplete) {
        hydrateSessionPageBannersFromLocalIfNeeded();
        return true;
      }

      const previous = loadPageBannersMap();
      const next = mergeServerPagesPayloadIntoLocalMap(pagesRaw, previous);
      savePageBannersMap(next, { etag: pulled.etag, lastModified: pulled.lastModified });
      return true;
    };
    try {
      return await pullOnce();
    } catch {
      return false;
    }
  })();
  void pageBannerSyncInFlight.finally(() => {
    pageBannerSyncInFlight = null;
  });
  return pageBannerSyncInFlight;
}

const menuPageBannerSyncInFlight: Record<string, Promise<boolean> | null> = {};

/**
 * 메뉴별 독립 페이지 배너 API — 레거시(메뉴 라우터). 모바일·PC 배ner광고는
 * 공용 `GET /api/mobile-page-banners` 만 사용(`syncPageBannersFromServer`).
 * @deprecated 클라이언트에서 호출하지 않음 — 광고관리메인·배ner광고 분리 유지
 */
export async function syncMenuPageBannersFromServer(menuKey: MenuBannerKey): Promise<boolean> {
  if (menuPageBannerSyncInFlight[menuKey]) return menuPageBannerSyncInFlight[menuKey]!;
  menuPageBannerSyncInFlight[menuKey] = (async () => {
    const ep = (ENDPOINTS.MENU_BANNERS as any)[menuKey]?.PAGE_GET;
    if (!ep) {
      console.warn(`[pageBannerRepo] No endpoint for menuKey=${menuKey}`);
      return false;
    }
    const pullOnce = async (): Promise<boolean> => {
      const pulled = await fetchPublicApiJsonWithMeta<unknown>(`${ep}?_=${Date.now()}`, {
        signal: AbortSignal.timeout(25_000),
      });
      if (!pulled) return false;
      const pagesRaw = extractPagesRecord(pulled.data);
      if (pagesRaw == null) return false;
      const previous = loadPageBannersMap();
      const next = mergeServerPagesPayloadIntoLocalMap(pagesRaw, previous);
      savePageBannersMap(next, { etag: pulled.etag, lastModified: pulled.lastModified });
      return true;
    };
    try {
      return await pullOnce();
    } catch {
      return false;
    }
  })();
  void menuPageBannerSyncInFlight[menuKey]!.finally(() => {
    menuPageBannerSyncInFlight[menuKey] = null;
  });
  return menuPageBannerSyncInFlight[menuKey]!;
}
