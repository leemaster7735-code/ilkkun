/**
 * Capacitor 네이티브: 배너 이미지를 Cache 디렉터리에 저장해 재방문 시 네트워크 재요청을 줄입니다.
 * - 저장: 우선 `Filesystem.downloadFile`(네이티브에서 JS Base64 없이 파일로 기록) → 실패 시 fetch + FileReader 폴백.
 * - 정리: 최대 용량·보존 기간 초과 항목 삭제(LRU: 수정 시각 mtime 기준).
 * 웹: HTTP 캐시 + Image 프리페치만 사용.
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

import { resolveBannerImageSrc } from '../api/mediaUrl';
import { safeCapacitorIsNativePlatform } from '../utils/capacitorSafe';

const CACHE_PREFIX = 'ilkkun-banner-cache';

/** 배너 캐시 디렉터리 전체 상한(바이트). 초과 시 오래된 파일부터 삭제 */
export const BANNER_CACHE_MAX_TOTAL_BYTES = 80 * 1024 * 1024;
/** 파일별 최대 크기 — 초과 시 저장하지 않거나 받은 직후 삭제 */
export const BANNER_CACHE_MAX_FILE_BYTES = 6 * 1024 * 1024;
/** 보존 기간(밀리초). 더 오래된 파일은 용량과 무관하게 삭제 */
export const BANNER_CACHE_MAX_ENTRY_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * 배터리 잔량이 이 값 이하(충전 중 아님)이면 trim 을 잠시 미룸. `navigator.getBattery()` 없으면 무시.
 */
export const BANNER_CACHE_TRIM_BATTERY_LEVEL_MIN = 0.18;
/** 저전력·느린 네트워크 등으로 trim 을 미룬 뒤 재시도 간격(ms) */
export const BANNER_CACHE_TRIM_POWER_RETRY_MS = 120_000;
/** 재시도 상한 — 초과 시에는 배터리 상태와 관계없이 정리 실행(캐시 무한 증가 방지) */
export const BANNER_CACHE_TRIM_POWER_DEFER_MAX = 6;

const prefetchInflight = new Map<string, Promise<void>>();
let warnedFilesystem = false;
let trimTimer: number | null = null;
const TRIM_DEBOUNCE_MS = 500;
let trimPowerDeferCount = 0;

type CacheRemovalReason = 'expired_ttl' | 'budget_over_limit' | 'oversized_file';

function logBannerCacheRemoval(reason: CacheRemovalReason, payload: Record<string, unknown>): void {
  console.info('[bannerImageCache] removed', { reason, ...payload });
}

function fileNameFromRelPath(path: string): string {
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(i + 1) : path;
}

type BatterySnapshot = { level: number; charging: boolean };

async function readBatterySnapshot(): Promise<BatterySnapshot | null> {
  if (typeof navigator === 'undefined') return null;
  const g = (
    navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    }
  ).getBattery;
  if (typeof g !== 'function') return null;
  try {
    const b = await g.call(navigator);
    return {
      level: typeof b.level === 'number' ? b.level : 1,
      charging: Boolean(b.charging),
    };
  } catch {
    return null;
  }
}

/**
 * iOS 저전력 모드 등은 WebView 에서 표준으로 노출되지 않는 경우가 많음 → 배터리 API 가 있을 때만 판단.
 */
function shouldDeferTrimForNetwork(): boolean {
  if (typeof navigator === 'undefined') return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!c) return false;
  if (c.saveData === true) return true;
  const t = String(c.effectiveType || '');
  return t === 'slow-2g' || t === '2g';
}

async function shouldDeferTrimForPowerOrNetwork(): Promise<{ defer: boolean; detail: string }> {
  if (!safeCapacitorIsNativePlatform()) return { defer: false, detail: '' };

  if (shouldDeferTrimForNetwork()) {
    return { defer: true, detail: 'network_save_data_or_slow_effective_type' };
  }

  const bat = await readBatterySnapshot();
  if (bat && !bat.charging && bat.level <= BANNER_CACHE_TRIM_BATTERY_LEVEL_MIN) {
    return {
      defer: true,
      detail: `battery_low level=${bat.level.toFixed(2)} charging=false`,
    };
  }

  return { defer: false, detail: '' };
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(16)}_${text.length}`;
}

function extFromResolvedUrl(url: string): string {
  try {
    const pathOnly = new URL(url).pathname;
    const m = pathOnly.match(/\.(jpg|jpeg|png|gif|webp|avif)$/i);
    if (m) return `.${m[1]!.toLowerCase()}`;
  } catch {
    /* ignore */
  }
  return '.bin';
}

export async function relativeCachePathForResolvedUrl(resolvedUrl: string): Promise<string> {
  const hex = await sha256Hex(resolvedUrl);
  return `${CACHE_PREFIX}/${hex.slice(0, 48)}${extFromResolvedUrl(resolvedUrl)}`;
}

function isPrefetchableResolvedUrl(url: string): boolean {
  const u = String(url || '').trim();
  if (!u) return false;
  if (/^(data:|blob:)/i.test(u)) return false;
  return true;
}

function toAbsoluteFetchUrl(resolvedUrl: string): string {
  if (/^https?:\/\//i.test(resolvedUrl)) return resolvedUrl;
  if (typeof window !== 'undefined') {
    try {
      return new URL(resolvedUrl, window.location.origin).href;
    } catch {
      return resolvedUrl;
    }
  }
  return resolvedUrl;
}

/**
 * fetch 폴백 시 사용. 큰 Blob은 `readAsDataURL`이 긴 동기 구간을 줄이기 위해 메인에서 한 번에 처리하되,
 * 네이티브에서는 우선 `downloadFile`로 이 경로를 거의 타지 않도록 함.
 */
async function blobToBase64ViaFileReader(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result ?? '');
      const comma = s.indexOf(',');
      resolve(comma >= 0 ? s.slice(comma + 1) : s);
    };
    r.onerror = () => reject(r.error ?? new Error('FileReader failed'));
    r.readAsDataURL(blob);
  });
}

async function deleteCacheFileRel(path: string, log?: { reason: CacheRemovalReason; extra?: Record<string, unknown> }): Promise<void> {
  try {
    await Filesystem.deleteFile({
      path,
      directory: Directory.Cache,
    });
    if (log) {
      logBannerCacheRemoval(log.reason, { file: fileNameFromRelPath(path), ...(log.extra ?? {}) });
    }
  } catch {
    /* 없음 */
  }
}

/**
 * 용량 상한·보존 기간 적용. `mtime` 오름차순으로 삭제(가장 오래된 것부터).
 * 동시 호출은 debounce로 묶음.
 */
export function scheduleBannerCacheTrim(): void {
  if (!safeCapacitorIsNativePlatform()) return;
  if (trimTimer != null) window.clearTimeout(trimTimer);
  trimTimer = window.setTimeout(() => {
    trimTimer = null;
    void enforceBannerCacheBudget();
  }, TRIM_DEBOUNCE_MS);
}

async function enforceBannerCacheBudget(): Promise<void> {
  if (!safeCapacitorIsNativePlatform()) return;

  const power = await shouldDeferTrimForPowerOrNetwork();
  if (power.defer && trimPowerDeferCount < BANNER_CACHE_TRIM_POWER_DEFER_MAX) {
    trimPowerDeferCount++;
    console.info('[bannerImageCache] trim deferred (power/network)', {
      detail: power.detail,
      deferCount: trimPowerDeferCount,
      maxDefers: BANNER_CACHE_TRIM_POWER_DEFER_MAX,
      retryMs: BANNER_CACHE_TRIM_POWER_RETRY_MS,
    });
    setTimeout(() => {
      void enforceBannerCacheBudget();
    }, BANNER_CACHE_TRIM_POWER_RETRY_MS);
    return;
  }
  trimPowerDeferCount = 0;

  let files: { name: string; type: string; size: number; mtime: number }[] = [];
  try {
    const { files: listed } = await Filesystem.readdir({
      path: CACHE_PREFIX,
      directory: Directory.Cache,
    });
    files = listed
      .filter((f) => f.type === 'file')
      .map((f) => ({
        name: f.name,
        type: f.type,
        size: f.size ?? 0,
        mtime: f.mtime ?? 0,
      }));
  } catch {
    return;
  }

  const now = Date.now();
  const rel = (name: string) => `${CACHE_PREFIX}/${name}`;

  let expiredRemoved = 0;
  for (const f of files) {
    if (f.mtime > 0 && now - f.mtime > BANNER_CACHE_MAX_ENTRY_AGE_MS) {
      const ageMs = now - f.mtime;
      await deleteCacheFileRel(rel(f.name), {
        reason: 'expired_ttl',
        extra: {
          ageMs,
          maxAgeMs: BANNER_CACHE_MAX_ENTRY_AGE_MS,
        },
      });
      expiredRemoved++;
    }
  }
  if (expiredRemoved > 0) {
    console.info('[bannerImageCache] ttl pass summary', {
      removedCount: expiredRemoved,
      maxAgeMs: BANNER_CACHE_MAX_ENTRY_AGE_MS,
    });
  }

  let listed2: typeof files = [];
  try {
    const { files: again } = await Filesystem.readdir({
      path: CACHE_PREFIX,
      directory: Directory.Cache,
    });
    listed2 = again
      .filter((f) => f.type === 'file')
      .map((f) => ({
        name: f.name,
        type: f.type,
        size: f.size ?? 0,
        mtime: f.mtime ?? 0,
      }));
  } catch {
    return;
  }

  let total = listed2.reduce((s, f) => s + (f.size || 0), 0);
  if (total <= BANNER_CACHE_MAX_TOTAL_BYTES) return;

  const totalBeforeBudget = total;
  const sorted = [...listed2].sort((a, b) => (a.mtime || 0) - (b.mtime || 0));
  let budgetRemoved = 0;
  let bytesFreed = 0;
  for (const f of sorted) {
    if (total <= BANNER_CACHE_MAX_TOTAL_BYTES) break;
    const sz = f.size || 0;
    await deleteCacheFileRel(rel(f.name), {
      reason: 'budget_over_limit',
      extra: {
        fileBytes: sz,
        totalBytesBeforeDelete: total,
        limitBytes: BANNER_CACHE_MAX_TOTAL_BYTES,
      },
    });
    total -= sz;
    bytesFreed += sz;
    budgetRemoved++;
  }
  console.info('[bannerImageCache] budget pass summary', {
    removedCount: budgetRemoved,
    bytesFreed,
    totalBytesBefore: totalBeforeBudget,
    totalBytesAfter: total,
    limitBytes: BANNER_CACHE_MAX_TOTAL_BYTES,
  });
}

async function nativeEnsureCached(resolvedUrl: string): Promise<void> {
  if (!safeCapacitorIsNativePlatform()) return;
  const path = await relativeCachePathForResolvedUrl(resolvedUrl);
  try {
    const st = await Filesystem.stat({ path, directory: Directory.Cache });
    if ((st.size ?? 0) > BANNER_CACHE_MAX_FILE_BYTES) {
      await deleteCacheFileRel(path, {
        reason: 'oversized_file',
        extra: { fileBytes: st.size ?? 0, maxFileBytes: BANNER_CACHE_MAX_FILE_BYTES },
      });
    } else {
      return;
    }
  } catch {
    /* 없음 → 다운로드 */
  }

  const abs = toAbsoluteFetchUrl(resolvedUrl);

  let wrote = false;
  try {
    await Filesystem.downloadFile({
      path,
      url: abs,
      directory: Directory.Cache,
      recursive: true,
    });
    wrote = true;
  } catch {
    try {
      const res = await fetch(abs, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const blob = await res.blob();
      if (blob.size > BANNER_CACHE_MAX_FILE_BYTES) return;
      const data = await blobToBase64ViaFileReader(blob);
      await Filesystem.writeFile({
        path,
        data,
        directory: Directory.Cache,
        recursive: true,
      });
      wrote = true;
    } catch (e) {
      if (!warnedFilesystem && import.meta.env.DEV) {
        warnedFilesystem = true;
        console.warn('[bannerImageCache] 캐시 저장 실패(download/fetch)', e);
      }
    }
  }

  if (wrote) {
    try {
      const st = await Filesystem.stat({ path, directory: Directory.Cache });
      if ((st.size ?? 0) > BANNER_CACHE_MAX_FILE_BYTES) {
        await deleteCacheFileRel(path, {
          reason: 'oversized_file',
          extra: { fileBytes: st.size ?? 0, maxFileBytes: BANNER_CACHE_MAX_FILE_BYTES, phase: 'after_write' },
        });
        return;
      }
    } catch {
      /* ignore */
    }
    scheduleBannerCacheTrim();
  }
}

/**
 * 손상·다운로드 미완 파일 등으로 로드 실패 시 호출 — 해당 항목만 삭제.
 */
/**
 * 배너 캐시 디렉터리 전체 삭제 — PC 관리자에서 이미지를 같은 URL로 교체했을 때
 * (banners_update SSE) 오래된 디코드 프레임이 남지 않도록 네이티브 디스크 캐시를 비웁니다.
 */
export async function clearAllBannerImageCache(): Promise<void> {
  try {
    if (!safeCapacitorIsNativePlatform()) return;
    await Filesystem.rmdir({
      path: CACHE_PREFIX,
      directory: Directory.Cache,
      recursive: true,
    });
  } catch {
    /* 디렉터리 없음·플러그인 예외 무시 */
  }
}

export async function invalidateBannerCacheForResolvedUrl(resolvedUrl: string): Promise<void> {
  try {
    const u = String(resolvedUrl || '').trim();
    if (!isPrefetchableResolvedUrl(u)) return;
    if (!safeCapacitorIsNativePlatform()) return;
    const path = await relativeCachePathForResolvedUrl(u);
    await deleteCacheFileRel(path);
  } catch {
    /* 웹·플러그인 예외 시 무시 */
  }
}

/**
 * 원격·업로드 배너 URL을 순회해 네이티브에만 디스크 캐시.
 * `priority: 'high'` 이면 한 번에 연속 실행(메인 배너 우선 호출 권장).
 */
export async function prefetchBannerImageUrls(
  urls: string[],
  opts?: { priority?: 'high' | 'normal' },
): Promise<void> {
  const priority = opts?.priority ?? 'normal';
  const uniq = [...new Set(urls.map((u) => String(u || '').trim()).filter(Boolean))];
  const resolved = uniq.map((u) => resolveBannerImageSrc(u)).filter(isPrefetchableResolvedUrl);

  if (!safeCapacitorIsNativePlatform()) {
    if (typeof window === 'undefined') return;
    void (async () => {
      for (let i = 0; i < resolved.length; i++) {
        const href = toAbsoluteFetchUrl(resolved[i]!);
        const img = new Image();
        img.fetchPriority = priority === 'high' ? 'high' : 'low';
        img.decoding = 'async';
        img.src = href;
        if (priority === 'normal' && i % 4 === 3) {
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        }
      }
    })();
    return;
  }

  const run = async () => {
    try {
      for (let i = 0; i < resolved.length; i++) {
        const href = resolved[i]!;
        let p = prefetchInflight.get(href);
        if (!p) {
          p = nativeEnsureCached(href).finally(() => {
            prefetchInflight.delete(href);
          });
          prefetchInflight.set(href, p);
        }
        await p.catch(() => {});
        if (priority === 'normal' && i % 3 === 2) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } catch (e) {
      if (import.meta.env.DEV) {
        console.warn('[bannerImageCache] prefetch native error', e);
      }
    }
  };
  void run();
}

/** 디스크에 있으면 capacitor file URL, 없으면 null. 웹·예외 시 항상 null */
export async function getBannerCacheDisplaySrc(resolvedUrl: string): Promise<string | null> {
  try {
    const u = String(resolvedUrl || '').trim();
    if (!isPrefetchableResolvedUrl(u)) return null;
    if (!safeCapacitorIsNativePlatform()) return null;
    const path = await relativeCachePathForResolvedUrl(u);
    const st = await Filesystem.stat({ path, directory: Directory.Cache });
    if ((st.size ?? 0) > BANNER_CACHE_MAX_FILE_BYTES) {
      await deleteCacheFileRel(path, {
        reason: 'oversized_file',
        extra: { fileBytes: st.size ?? 0, maxFileBytes: BANNER_CACHE_MAX_FILE_BYTES, phase: 'read_display' },
      });
      return null;
    }
    const { uri } = await Filesystem.getUri({
      path,
      directory: Directory.Cache,
    });
    try {
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

export function schedulePrefetchBannerLists(
  lists: { banners: { image?: string }[] }[],
  opts?: { priority?: 'high' | 'normal' },
): void {
  const urls: string[] = [];
  for (const block of lists) {
    for (const b of block.banners || []) {
      const raw = String(b?.image || '').trim();
      if (raw) urls.push(raw);
    }
  }
  void prefetchBannerImageUrls(urls, opts);
}
