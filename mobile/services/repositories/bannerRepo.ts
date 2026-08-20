/**
 * 메인 홈 상·하 배너 — `GET /api/mobile-banners` → `{ banners }` 만 사용합니다.
 * 페이지별 광고(`GET /api/mobile-page-banners` → `{ pages }`)는 `pageBannerRepo` — 응답·state를 섞지 마세요.
 */
import { Banner } from '../../types';
import { getApiBaseUrl } from '../api/apiConfig';
import { ENDPOINTS } from '../api/endpoints';
import { normalizeEtagForCompare } from '../api/httpCacheMeta';
import { collectBannerSyncApiBases, fetchPublicApiJsonWithMeta, fetchPublicApiJson } from '../api/publicApiFetch';
import { schedulePrefetchBannerLists } from '../assets/bannerImageCache';
import { logBannerDebug, logBannerDebugWarn } from '../debug/bannerDebug';
import { resolveBannerImageSrc } from '../api/mediaUrl';

/** 상·하단 각각 별도 키 — 한쪽만 수정해도 다른 쪽 localStorage·JSON이 깨지지 않음 */
/** v14: 서버 삭제/빈 응답 반영 시 기존 단말 캐시 강제 무효화 */
/** v15: 시드 자동 복구 제거 — PC 관리자 API 내용만 노출 */
/** v16: v15→v16 이관 + ETag 재동기화(하단 슬롯·position 불일치 복구) */
/** v17: base64 localStorage 제거·메모리 우선·URL 기반 동기화 재정렬 */
const STORAGE_TOP = 'ilkkun_banners_top_v17';
const STORAGE_BOTTOM = 'ilkkun_banners_bottom_v17';
const PREV_SLOT_STORAGE_KEYS: ReadonlyArray<readonly [string, string]> = [
    ['ilkkun_banners_top_v16', STORAGE_TOP],
    ['ilkkun_banners_bottom_v16', STORAGE_BOTTOM],
    ['ilkkun_banners_top_v15', STORAGE_TOP],
    ['ilkkun_banners_bottom_v15', STORAGE_BOTTOM],
    ['ilkkun_banners_top_v14', STORAGE_TOP],
    ['ilkkun_banners_bottom_v14', STORAGE_BOTTOM],
];
const LEGACY_SLOT_KEYS = ['ilkkun_banners_top_v16', 'ilkkun_banners_bottom_v16', 'ilkkun_banners_top_v14', 'ilkkun_banners_bottom_v14'] as const;
/** 구버전 단일 배열 — 최초 1회만 읽어 분리 후 삭제 */
const LEGACY_KEYS = ['ilkkun_banners_v11', 'ilkkun_banners_v10', 'ilkkun_banners_v9'] as const;

function isBannerDataUrl(raw: string): boolean {
    return /^data:image\//i.test(String(raw ?? '').trim());
}

function isMobileAdUploadPath(raw: string): boolean {
    const s = String(raw ?? '').trim();
    return s.startsWith('/api/uploads/mobile-ads/') || s.startsWith('/uploads/mobile-ads/');
}

/** uploads PNG 404 시 서버 docs·DB data URL 조회 */
export async function fetchRepairedBannerImage(
    position: 'top' | 'bottom',
    id: number,
): Promise<string | null> {
    if (!Number.isFinite(id) || id <= 0) return null;
    const pulled = await fetchPublicApiJson<{ image?: string }>(
        `/mobile-banners/image-data?position=${position}&id=${id}&_=${Date.now()}`,
        { apiBases: collectBannerSyncApiBases(getApiBaseUrl) },
    );
    const img = String(pulled?.image ?? '').trim();
    return img || null;
}

async function probeBannerImageOk(rawImage: string): Promise<boolean> {
    const raw = String(rawImage ?? '').trim();
    if (!raw) return false;
    if (isBannerDataUrl(raw)) return true;
    try {
        const url = resolveBannerImageSrc(raw);
        if (!url) return false;
        const res = await fetch(url, { method: 'GET', cache: 'no-store', mode: 'cors' });
        return res.ok;
    } catch {
        return false;
    }
}

/** API 가 uploads 경로만 줄 때 data URL 로 보강 — 홈 상·하단 즉시 노출 */
export async function hydrateBannerImagesForDisplay(
    banners: Banner[],
    position: 'top' | 'bottom',
): Promise<Banner[]> {
    if (banners.length === 0) return banners;
    return Promise.all(
        banners.map(async (b) => {
            const raw = extractMobileBannerImageRaw(b);
            if (!raw || isBannerDataUrl(raw) || !isMobileAdUploadPath(raw)) {
                return b;
            }
            if (await probeBannerImageOk(raw)) {
                return b;
            }
            const repaired = await fetchRepairedBannerImage(position, Number(b.id));
            if (repaired) {
                logBannerDebug('sync.hydrate', `배너 이미지 복구 id=${b.id} (${position})`, {
                    id: b.id,
                    position,
                    repairedPrefix: repaired.slice(0, 32),
                });
                return { ...b, image: repaired };
            }
            logBannerDebugWarn('sync.hydrate', `배너 이미지 복구 실패 id=${b.id} (${position})`, { id: b.id });
            return b;
        }),
    );
}

/** 로컬 복구·reset 전용 시드 (서버 기본값은 server/data/defaults/mobile-banners.json). 이미지는 public/banners/ 동일 파일명 */
const INITIAL_BANNERS: Banner[] = [
    {
        id: 1,
        image: '/banners/mobile-home-top-01.png',
        title: '강북구 & 성북구 열정 가득 배달!',
        subtitle: '열정국밥 성북구월곡점 · 배달 어플에서 주문하세요!',
        imageObjectPosition: 'center',
        linkUrl: 'https://s.baemin.com/4i000fmQoToZi',
        startDate: '2024-05-01',
        endDate: '2099-12-31',
        cost: '5,000,000',
        position: 'top',
        order: 1
    },
    {
        id: 2,
        image: '/banners/samsung-card-id.png',
        title: 'SAMSUNG CARD',
        subtitle: '진짜 나를 담은 iD',
        linkUrl: 'https://www.samsungcard.com/',
        startDate: '2024-05-10',
        endDate: '2099-12-31',
        cost: '3,500,000',
        position: 'top',
        order: 2
    },
    {
        id: 101,
        image: '/banners/mobile-home-bottom-01.png',
        title: 'BHC 미아송중점',
        subtitle: '환상의 맛의 조화, 배달 어플에서 만나요!',
        imageObjectPosition: 'center',
        linkUrl: 'https://s.baemin.com/XQ000ihdSQtMd',
        startDate: '2024-01-01',
        endDate: '2099-12-31',
        cost: '2,000,000',
        position: 'bottom',
        order: 1
    },
    {
        id: 102,
        image: '/banners/lotte-loca-card.png',
        title: '롯데카드',
        subtitle: 'LOCA 카드 · 선 넘은 카드',
        linkUrl: 'https://www.lottecard.co.kr/',
        startDate: '2024-01-01',
        endDate: '2099-12-31',
        cost: '1,500,000',
        position: 'bottom',
        order: 2
    }
];

const INITIAL_TOP = INITIAL_BANNERS.filter((b) => b.position !== 'bottom');
const INITIAL_BOTTOM = INITIAL_BANNERS.filter((b) => b.position === 'bottom');
/** false: 슬롯 비었을 때 시드(BHC·롯데 등) 대신 빈 상태 — 관리자 API와 불일치 방지 */
const USE_SLOT_SEED_WHEN_EMPTY = false;

let legacyMigrated = false;

function migrateLegacyBannersOnce(): void {
    if (legacyMigrated) return;
    legacyMigrated = true;
    try {
        let migratedSlotStorage = false;
        for (const [legacySlotKey, nextKey] of PREV_SLOT_STORAGE_KEYS) {
            const raw = localStorage.getItem(legacySlotKey);
            if (raw == null || raw === '') continue;
            const hasNext = localStorage.getItem(nextKey);
            if (hasNext == null || hasNext === '') {
                localStorage.setItem(nextKey, raw);
                migratedSlotStorage = true;
            }
            localStorage.removeItem(legacySlotKey);
        }
        for (const k of LEGACY_SLOT_KEYS) localStorage.removeItem(k);
        if (migratedSlotStorage) {
            clearSlotEtags();
            clearMergedEtag();
        }
        const hasNew =
            (localStorage.getItem(STORAGE_TOP) != null && localStorage.getItem(STORAGE_TOP) !== '') ||
            (localStorage.getItem(STORAGE_BOTTOM) != null && localStorage.getItem(STORAGE_BOTTOM) !== '');
        if (hasNew) {
            for (const k of LEGACY_KEYS) localStorage.removeItem(k);
            return;
        }
        for (const legacyKey of LEGACY_KEYS) {
            const raw = localStorage.getItem(legacyKey);
            if (raw == null || raw === '') continue;
            const parsed = JSON.parse(raw) as unknown;
            if (!Array.isArray(parsed)) continue;
            const top = parsed.filter((b: Banner) => b && bannerSlotOf(b) !== 'bottom');
            const bottom = parsed.filter((b: Banner) => b && bannerSlotOf(b) === 'bottom');
            localStorage.setItem(STORAGE_TOP, JSON.stringify(top.length ? top : INITIAL_TOP));
            localStorage.setItem(STORAGE_BOTTOM, JSON.stringify(bottom.length ? bottom : INITIAL_BOTTOM));
            localStorage.removeItem(legacyKey);
            return;
        }
    } catch {
        /* ignore */
    }
}

function sortByOrder(a: Banner, b: Banner): number {
    return (a.order || 0) - (b.order || 0);
}

/** 업스트림 JSON 이 `Position`/`Image` 등 다른 케이스를 줄 때도 노출·슬롯 분류 일치 */
function readBannerSlotFromPayload(b: Banner): string {
    try {
        const o = b as unknown as Record<string, unknown>;
        const raw = o.position ?? o.Position ?? o.slot ?? (o as { SLOT?: unknown }).SLOT;
        return String(raw ?? '')
            .trim()
            .toLowerCase();
    } catch {
        return '';
    }
}

/** API 필드 케이스(image / imageUrl / fileUrl …) 통일 — 동기화·시그니처·노출 판별이 같은 규칙을 쓰게 함 */
export function extractMobileBannerImageRaw(b: Banner): string {
    try {
        const o = b as unknown as Record<string, unknown>;
        return String(
            o.image ??
                o.Image ??
                o.imageUrl ??
                o.imageURL ??
                o.bannerImage ??
                o.banner_image ??
                o.fileUrl ??
                '',
        ).trim();
    } catch {
        return '';
    }
}

function normalizeBannerImageFromApi(b: Banner): Banner {
    const image = extractMobileBannerImageRaw(b);
    return { ...(b as object), image } as Banner;
}

/** `saveAll` 과 동일: 명시적 bottom 만 하단, 그 외(빈 값·top)는 상단 슬롯 */
function bannerSlotOf(b: Banner): 'top' | 'bottom' {
    const pos = readBannerSlotFromPayload(b);
    return pos === 'bottom' ? 'bottom' : 'top';
}

function resolveIncomingBannerSlot(
    b: Banner,
    prevSlotById: Map<number, 'top' | 'bottom'>,
): 'top' | 'bottom' {
    const raw = readBannerSlotFromPayload(b);
    if (raw === 'top' || raw === 'bottom') return raw;
    const id = Number((b as Banner).id);
    if (Number.isFinite(id)) {
        const prev = prevSlotById.get(id);
        if (prev) return prev;
    }
    return 'top';
}

/** 관리자 저장 규칙과 맞춤 — 이미지 URL만 있으면 슬라이드 노출(PC 관리자 이미지 전용 카드 호환) */
function isBannerRenderable(b: Banner): boolean {
    return extractMobileBannerImageRaw(b).length > 0;
}

function slotSeedBanners(position: 'top' | 'bottom'): Banner[] {
    const fallback = position === 'top' ? INITIAL_TOP : INITIAL_BOTTOM;
    return [...fallback].sort(sortByOrder);
}

function persistSlotSeedIfNeeded(position: 'top' | 'bottom'): Banner[] {
    const key = position === 'top' ? STORAGE_TOP : STORAGE_BOTTOM;
    const seed = slotSeedBanners(position);
    if (!USE_SLOT_SEED_WHEN_EMPTY || !seed.length) return [];
    try {
        localStorage.setItem(key, JSON.stringify(seed));
    } catch {
        /* ignore */
    }
    return seed;
}

function loadSlot(position: 'top' | 'bottom'): Banner[] {
    migrateLegacyBannersOnce();
    const key = position === 'top' ? STORAGE_TOP : STORAGE_BOTTOM;
    const fallback = position === 'top' ? INITIAL_TOP : INITIAL_BOTTOM;
    try {
        const stored = localStorage.getItem(key);
        if (stored != null && stored !== '') {
            const parsed = JSON.parse(stored) as unknown;
            if (!Array.isArray(parsed)) {
                console.error('Invalid banners slot in localStorage, restoring seed');
                return persistSlotSeedIfNeeded(position);
            }
            return normalizeBannersForStorageSlot(position, parsed).sort(sortByOrder);
        }
        return USE_SLOT_SEED_WHEN_EMPTY ? persistSlotSeedIfNeeded(position) : [];
    } catch (e) {
        console.error('Failed to load banners slot', e);
        return USE_SLOT_SEED_WHEN_EMPTY ? [...fallback].sort(sortByOrder) : [];
    }
}

/** 서버가 빈 배열을 내려도 기존 노출 가능한 슬롯 데이터는 지우지 않음 */
function shouldPersistBannerSlotSave(position: 'top' | 'bottom', incoming: Banner[]): boolean {
    if (incoming.length > 0) return true;
    const prev = loadSlot(position);
    return !prev.some((b) => isBannerRenderable(b) && isBannerActiveOnDay(b));
}

/** 슬롯별 storage 키에 저장된 행은 position 필드가 비었거나 top 으로 잘못돼 있어도 해당 슬롯으로 간주 */
function bannerBelongsToStorageSlot(b: Banner, position: 'top' | 'bottom'): boolean {
    const pos = readBannerSlotFromPayload(b);
    if (pos === 'bottom') return position === 'bottom';
    if (pos === 'top') return position === 'top';
    return true;
}

function normalizeBannersForStorageSlot(position: 'top' | 'bottom', rows: Banner[]): Banner[] {
    return rows.map((b) => ({
        ...normalizeBannerImageFromApi(b),
        position,
    }));
}

function filterRenderableByPosition(position: 'top' | 'bottom', rows: Banner[]): Banner[] {
    return rows
        .filter(
            (b) =>
                bannerBelongsToStorageSlot(b, position) &&
                isBannerActiveOnDay(b) &&
                isBannerRenderable(b),
        )
        .sort(sortByOrder);
}

/** 관리자·JSON에서 `2026/5/1`, `2026-5-1` 등 → `2026-05-01` (문자열 비교용) */
function normalizeBannerIsoDatePart(raw: string, fallback: string): string {
    const s = String(raw || '').trim().replace(/\./g, '-').replace(/\//g, '-');
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const t = s.slice(0, 10);
    return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : fallback;
}

/** 오늘(브라우저 로컬 타임존) 기준 startDate~endDate(포함, YYYY-MM-DD) 노출 여부 */
export function isBannerActiveOnDay(b: Banner, day: Date = new Date()): boolean {
    const y = day.getFullYear();
    const m = String(day.getMonth() + 1).padStart(2, '0');
    const d = String(day.getDate()).padStart(2, '0');
    const today = `${y}-${m}-${d}`;
    const start = normalizeBannerIsoDatePart(String(b.startDate ?? ''), '1970-01-01');
    const end = normalizeBannerIsoDatePart(String(b.endDate ?? ''), '2099-12-31');
    return start <= today && today <= end;
}

/** Spring/프록시 래핑(`data.banners`)과 Node 직접(`banners`) 모두 수용 */
function extractBannersFromMobileApiPayload(data: unknown): Banner[] | null {
    const mapNorm = (arr: Banner[]) => arr.map(normalizeBannerImageFromApi);
    if (Array.isArray(data)) return mapNorm(data as Banner[]);
    if (data == null || typeof data !== 'object') return null;
    const root = data as Record<string, unknown>;
    const tryArr = (v: unknown): Banner[] | null => (Array.isArray(v) ? (v as Banner[]) : null);
    const direct = tryArr(root.banners);
    if (direct) return mapNorm(direct);
    const d = root.data;
    if (d != null && typeof d === 'object' && !Array.isArray(d)) {
      const nested = tryArr((d as Record<string, unknown>).banners);
      if (nested) return mapNorm(nested);
      const d2 = (d as Record<string, unknown>).data;
      if (d2 != null && typeof d2 === 'object' && !Array.isArray(d2)) {
        const deep = tryArr((d2 as Record<string, unknown>).banners);
        if (deep) return mapNorm(deep);
      }
    }
    return null;
}

/** 동시에 여러 화면이 마운트될 때 동일 요청으로 합침 — WebView에서 네트·storage 이벤트 폭주 완화 */
let mobileBannerSyncInFlight: Promise<boolean> | null = null;

const SLOTS_ETAG_KEY = 'ilkkun_banners_slots_etag_v1';
const MERGED_ETAG_KEY = 'ilkkun_banners_merged_etag_v1';
const BANNER_SYNC_OK_AT_KEY = 'ilkkun_banners_sync_ok_at_v1';

function loadSlotEtags(): { top?: string; bottom?: string } {
    try {
        const raw = localStorage.getItem(SLOTS_ETAG_KEY);
        if (!raw) return {};
        const o = JSON.parse(raw) as { top?: string; bottom?: string };
        return o && typeof o === 'object' ? o : {};
    } catch {
        return {};
    }
}

function saveSlotEtags(next: { top?: string; bottom?: string }) {
    localStorage.setItem(SLOTS_ETAG_KEY, JSON.stringify(next));
}

function clearSlotEtags() {
    try {
        localStorage.removeItem(SLOTS_ETAG_KEY);
    } catch {
        /* ignore */
    }
}

function loadMergedEtag(): string {
    try {
        return normalizeEtagForCompare(localStorage.getItem(MERGED_ETAG_KEY));
    } catch {
        return '';
    }
}

function saveMergedEtag(etag: string | null | undefined) {
    const n = normalizeEtagForCompare(etag);
    if (n) localStorage.setItem(MERGED_ETAG_KEY, n);
    else localStorage.removeItem(MERGED_ETAG_KEY);
}

function clearMergedEtag() {
    try {
        localStorage.removeItem(MERGED_ETAG_KEY);
    } catch {
        /* ignore */
    }
}

function markBannerSyncSuccess(nowMs: number = Date.now()): void {
    try {
        localStorage.setItem(BANNER_SYNC_OK_AT_KEY, String(Math.floor(nowMs)));
    } catch {
        /* ignore */
    }
}

function clearBannerSyncSuccess(): void {
    try {
        localStorage.removeItem(BANNER_SYNC_OK_AT_KEY);
    } catch {
        /* ignore */
    }
}

function loadAllStoredBannersRaw(): Banner[] {
    migrateLegacyBannersOnce();
    return [...loadSlot('top'), ...loadSlot('bottom')].sort(sortByOrder);
}

function etagUnchanged(prevStored: string | undefined, responseEtag: string | null): boolean {
    const p = normalizeEtagForCompare(prevStored);
    const n = normalizeEtagForCompare(responseEtag);
    return p.length > 0 && n.length > 0 && p === n;
}

function bannerImageSigFingerprint(raw: string): string {
    const image = String(raw ?? '').trim();
    if (!image) return '0';
    if (image.startsWith('data:')) {
        const comma = image.indexOf(',');
        const payload = comma >= 0 ? image.slice(comma + 1) : image;
        return `data:${payload.length}:${payload.slice(0, 48)}`;
    }
    return image.length > 160 ? `${image.length}:${image.slice(0, 120)}` : image;
}

/** ETag 만으로 스킵하면 단말 localStorage 와 서버 본문이 어긋난 채로 남을 수 있어(프록시·구버전·멀티 노드) 페이로드 지문도 맞을 때만 스킵 */
function stableBannerListSig(banners: Banner[]): string {
    if (!banners.length) return '';
    const rows = banners.map((b) => ({
        id: b.id,
        position: bannerSlotOf(b),
        order: b.order ?? 0,
        image: bannerImageSigFingerprint(extractMobileBannerImageRaw(normalizeBannerImageFromApi(b))),
        linkUrl: String(b.linkUrl ?? ''),
        startDate: String(b.startDate ?? ''),
        endDate: String(b.endDate ?? ''),
        title: String(b.title ?? ''),
        subtitle: String(b.subtitle ?? ''),
        imageObjectPosition: String(b.imageObjectPosition ?? ''),
    }));
    rows.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0) || a.order - b.order);
    return JSON.stringify(rows);
}

/** localStorage(대용량 base64) 저장 실패 시에도 홈·공지 위 스트립 노출 유지 */
const memoryMainBannerSlots: { top: Banner[]; bottom: Banner[] } = { top: [], bottom: [] };

function rememberMainBannerSlot(position: 'top' | 'bottom', rows: Banner[]): void {
    memoryMainBannerSlots[position] = rows.map((b) => ({ ...b, position }));
}

function readRenderableMainBannerSlot(position: 'top' | 'bottom'): Banner[] {
    const fromMemory = filterRenderableByPosition(position, memoryMainBannerSlots[position]);
    if (fromMemory.length > 0) return fromMemory;
    const stored = mergeStoredBannersWithMemory(position, loadSlot(position));
    return filterRenderableByPosition(position, stored);
}

/** 이미지·슬롯만 맞으면 노출(종료일 필터 생략) — 홈 하단 빈 슬롯 방지·동기화 직후 표시용 */
function readBottomBannersIgnoringDateFilter(): Banner[] {
    const pool = [
        ...memoryMainBannerSlots.bottom,
        ...mergeStoredBannersWithMemory('bottom', loadSlot('bottom')),
    ];
    const seen = new Set<number>();
    const out: Banner[] = [];
    for (const b of pool) {
        if (!bannerBelongsToStorageSlot(b, 'bottom') || !isBannerRenderable(b)) continue;
        const id = Number(b.id);
        if (Number.isFinite(id)) {
            if (seen.has(id)) continue;
            seen.add(id);
        }
        out.push({ ...b, position: 'bottom' as const });
    }
    return out.sort(sortByOrder);
}

/** 상단도 하단과 동일 — 종료일 경과·동기화 직후 빈 슬롯 방지 */
function readTopBannersIgnoringDateFilter(): Banner[] {
    const pool = [
        ...memoryMainBannerSlots.top,
        ...mergeStoredBannersWithMemory('top', loadSlot('top')),
    ];
    const seen = new Set<number>();
    const out: Banner[] = [];
    for (const b of pool) {
        if (!bannerBelongsToStorageSlot(b, 'top') || !isBannerRenderable(b)) continue;
        const id = Number(b.id);
        if (Number.isFinite(id)) {
            if (seen.has(id)) continue;
            seen.add(id);
        }
        out.push({ ...b, position: 'top' as const });
    }
    return out.sort(sortByOrder);
}

/**
 * 홈 하단 광고 전용.
 * 1) 노출 기간 내 하단 슬롯
 * 2) 동기화·메모리에 이미지가 있으면 종료일 경과 직후에도 표시(관리자 연장 전 빈 홈 방지)
 */
export function getHomeBottomBannersForDisplay(): Banner[] {
    const strict = readRenderableMainBannerSlot('bottom');
    if (strict.length > 0) return strict;
    return readBottomBannersIgnoringDateFilter();
}

/**
 * 홈 상단 광고 전용 — 하단과 동일 규칙(종료일 폴백·메모리·localStorage lite 보강).
 */
export function getHomeTopBannersForDisplay(): Banner[] {
    const strict = readRenderableMainBannerSlot('top');
    if (strict.length > 0) return strict;
    return readTopBannersIgnoringDateFilter();
}

/** localStorage 에 base64 가 빠진 lite 행이 있으면 동기화 메모리 이미지로 보강 */
function mergeStoredBannersWithMemory(position: 'top' | 'bottom', stored: Banner[]): Banner[] {
    const mem = memoryMainBannerSlots[position];
    if (!mem.length || !stored.length) return stored;
    const memById = new Map<number, Banner>();
    for (const b of mem) {
        const id = Number(b.id);
        if (Number.isFinite(id)) memById.set(id, b);
    }
    return stored.map((b) => {
        if (isBannerRenderable(b)) return b;
        const id = Number(b.id);
        const hit = Number.isFinite(id) ? memById.get(id) : undefined;
        return hit ? { ...b, ...hit, position } : b;
    });
}

/** localStorage 용량·동기화 안정 — data URL 본문은 저장하지 않음(서버 URL·메모리 캐시 사용) */
function bannerRowForLocalStorage(b: Banner): Banner {
    const image = extractMobileBannerImageRaw(b);
    if (image.startsWith('data:') && image.length > 4096) {
        return { ...b, image: '' };
    }
    return b;
}

/** 배너 GET 전용 — UI unmount·연속 sync 트리거로 요청을 끊지 않음(끊으면 top/bottom 이 Network 에 무작위 취소로 보임) */
function bannerFetchAbortSignal(): AbortSignal {
    return AbortSignal.timeout(25_000);
}

export function isMobileBannerSyncInFlight(): boolean {
    return mobileBannerSyncInFlight != null;
}

async function fetchBannerSlotFromApiWithMeta(
    position: 'top' | 'bottom',
): Promise<{ list: Banner[] | null; etag: string | null }> {
    const path =
        position === 'top'
            ? ENDPOINTS.MOBILE_BANNERS.TOP_LIST
            : ENDPOINTS.MOBILE_BANNERS.BOTTOM_LIST;
    const apiBases = collectBannerSyncApiBases(getApiBaseUrl);
    logBannerDebug('api.fetch', `GET ${path} 시작`, {
        position,
        apiBases,
    });
    const pulled = await fetchPublicApiJsonWithMeta<unknown>(`${path}?_=${Date.now()}`, {
        signal: bannerFetchAbortSignal(),
        apiBases,
    });
    if (!pulled) {
        logBannerDebugWarn('api.fetch', `GET ${path} 응답 없음(null)`, { position, apiBases });
        return { list: null, etag: null };
    }
    const list = extractBannersFromMobileApiPayload(pulled.data);
    if (!Array.isArray(list)) {
        logBannerDebugWarn('api.fetch', `GET ${path} banners 파싱 실패`, {
            position,
            etag: pulled.etag,
            dataType: typeof pulled.data,
        });
        return { list: null, etag: pulled.etag };
    }
    logBannerDebug('api.fetch', `GET ${path} 성공`, {
        position,
        count: list.length,
        etag: pulled.etag,
        ids: list.map((b) => b.id),
    });
    return {
        list: list.map((b) => ({
            ...normalizeBannerImageFromApi(b),
            position,
        })),
        etag: pulled.etag,
    };
}

type SlotPullResult = { list: Banner[] | null; etag: string | null };

/** hydrate 전 메모리·이미지 prefetch·UI 갱신 — 홈 마운트 전에도 AdBanner 가 즉시 채워지게 */
function publishHomeBannerSlotsFromSync(
    tr: SlotPullResult,
    br: SlotPullResult,
    phase: string,
): void {
    let touched = false;
    if (tr.list?.length) {
        rememberMainBannerSlot('top', tr.list);
        touched = true;
    }
    if (br.list?.length) {
        rememberMainBannerSlot('bottom', br.list);
        touched = true;
    }
    if (!touched) return;
    const lists: { banners: Banner[] }[] = [];
    if (tr.list?.length) lists.push({ banners: tr.list });
    if (br.list?.length) lists.push({ banners: br.list });
    if (lists.length > 0) {
        schedulePrefetchBannerLists(lists, { priority: 'high' });
    }
    logBannerDebug('sync', `publishHomeBannerSlotsFromSync (${phase})`, {
        top: tr.list?.length ?? 0,
        bottom: br.list?.length ?? 0,
    });
    try {
        window.dispatchEvent(new Event('banner-update'));
    } catch {
        /* ignore */
    }
}

async function hydrateMainBannerSlotPulls(
    tr: SlotPullResult,
    br: SlotPullResult,
): Promise<{ top: SlotPullResult; bottom: SlotPullResult }> {
    const [topList, bottomList] = await Promise.all([
        tr.list?.length ? hydrateBannerImagesForDisplay(tr.list, 'top') : Promise.resolve(null),
        br.list?.length ? hydrateBannerImagesForDisplay(br.list, 'bottom') : Promise.resolve(null),
    ]);
    return {
        top: topList ? { ...tr, list: topList } : tr,
        bottom: bottomList ? { ...br, list: bottomList } : br,
    };
}

function splitMainBannersBySlot(all: Banner[]): { top: Banner[]; bottom: Banner[] } {
    const top: Banner[] = [];
    const bottom: Banner[] = [];
    for (const raw of all) {
        const b = normalizeBannerImageFromApi(raw);
        if (bannerSlotOf(b) === 'bottom') {
            bottom.push({ ...b, position: 'bottom' });
        } else {
            top.push({ ...b, position: 'top' });
        }
    }
    return { top, bottom };
}

/** Node `GET /api/mobile-banners` 병합 — 슬롯 API 일부 실패·빈 하단 복구용 (Spring 빈 배열은 사용 안 함) */
async function fetchMergedMainBannersFromApi(): Promise<{
    top: Banner[];
    bottom: Banner[];
    etag: string | null;
} | null> {
    const pulled = await fetchPublicApiJsonWithMeta<unknown>(`${ENDPOINTS.MOBILE_BANNERS.LIST}?_=${Date.now()}`, {
        signal: bannerFetchAbortSignal(),
        apiBases: collectBannerSyncApiBases(getApiBaseUrl),
    });
    if (!pulled) return null;
    const list = extractBannersFromMobileApiPayload(pulled.data);
    if (!list) return null;
    const split = splitMainBannersBySlot(list);
    if (split.top.length === 0 && split.bottom.length === 0) return null;
    return { ...split, etag: pulled.etag };
}

/**
 * PC 관리자와 동일: `/mobile-banners/top`·`/bottom` 우선.
 * 한쪽만 실패하거나 하단만 빈 JSON이면 병합 API(Node)로 보강.
 */
async function resolveMainBannerSlotPulls(
    tr: SlotPullResult,
    br: SlotPullResult,
): Promise<{ top: SlotPullResult; bottom: SlotPullResult }> {
    let top = tr;
    let bottom = br;

    const needTop = top.list == null;
    const needBottom = bottom.list == null;
    const bottomEmptyButMaybeStale = bottom.list != null && bottom.list.length === 0;

    if (!needTop && !needBottom && !bottomEmptyButMaybeStale) {
        return { top, bottom };
    }

    const merged = await fetchMergedMainBannersFromApi();
    if (!merged) {
        return { top, bottom };
    }

    if (needTop && merged.top.length > 0) {
        top = { list: merged.top, etag: merged.etag ?? top.etag };
    }
    if ((needBottom || bottomEmptyButMaybeStale) && merged.bottom.length > 0) {
        bottom = { list: merged.bottom, etag: merged.etag ?? bottom.etag };
    }

    return { top, bottom };
}

function countRenderableSlot(position: 'top' | 'bottom', rows: Banner[]): number {
    return filterRenderableByPosition(position, rows).length;
}

function slotNeedsImageRehydrate(position: 'top' | 'bottom', localRows: Banner[], serverRows: Banner[]): boolean {
    if (!serverRows.length) return false;
    const serverRenderable = countRenderableSlot(position, serverRows);
    const localRenderable = countRenderableSlot(position, localRows);
    return serverRenderable > 0 && localRenderable === 0;
}

function persistMainBannerSlots(tr: SlotPullResult, br: SlotPullResult): boolean {
    if (tr.list == null && br.list == null) {
        logBannerDebugWarn('sync.persist', '저장 스킵 — top·bottom 응답 모두 null');
        return false;
    }

    if (tr.list != null && br.list != null) {
        const slotMeta = loadSlotEtags();
        const localTop = loadSlot('top');
        const localBottom = loadSlot('bottom');
        const serverTopRenderable = countRenderableSlot('top', tr.list);
        const serverBottomRenderable = countRenderableSlot('bottom', br.list);
        const localTopRenderable = countRenderableSlot('top', localTop);
        const localBottomRenderable = countRenderableSlot('bottom', localBottom);
        const topHit =
            etagUnchanged(slotMeta.top, tr.etag) &&
            stableBannerListSig(tr.list) === stableBannerListSig(localTop) &&
            !(serverTopRenderable > 0 && localTopRenderable === 0);
        const bottomHit =
            etagUnchanged(slotMeta.bottom, br.etag) &&
            stableBannerListSig(br.list) === stableBannerListSig(localBottom) &&
            !(serverBottomRenderable > 0 && localBottomRenderable === 0);
        if (topHit && bottomHit) {
            if (tr.list) rememberMainBannerSlot('top', tr.list);
            if (br.list) rememberMainBannerSlot('bottom', br.list);
            const localTop = loadSlot('top');
            const localBottom = loadSlot('bottom');
            let savedLite = false;
            if (tr.list && slotNeedsImageRehydrate('top', localTop, tr.list)) {
                bannerRepo.saveByPosition('top', tr.list);
                savedLite = true;
            }
            if (br.list && slotNeedsImageRehydrate('bottom', localBottom, br.list)) {
                bannerRepo.saveByPosition('bottom', br.list);
                savedLite = true;
            }
            logBannerDebug('sync.persist', 'ETag·시그니처 일치 — localStorage 갱신 생략', {
                topHit,
                bottomHit,
                serverBottomRenderable,
                localBottomRenderable,
                savedLite,
            });
            markBannerSyncSuccess();
            return true;
        }
        clearMergedEtag();
        const saveTop = !topHit && shouldPersistBannerSlotSave('top', tr.list);
        const saveBottom = !bottomHit && shouldPersistBannerSlotSave('bottom', br.list);
        logBannerDebug('sync.persist', '슬롯별 저장 판단', {
            topHit,
            bottomHit,
            saveTop,
            saveBottom,
            serverBottomCount: br.list.length,
            serverBottomRenderable,
            localBottomRenderable,
        });
        if (tr.list) rememberMainBannerSlot('top', tr.list);
        if (br.list) rememberMainBannerSlot('bottom', br.list);
        if (saveTop) {
            bannerRepo.saveByPosition('top', tr.list);
        }
        if (saveBottom) {
            bannerRepo.saveByPosition('bottom', br.list);
        }
        saveSlotEtags({
            top: topHit ? slotMeta.top : normalizeEtagForCompare(tr.etag) || slotMeta.top,
            bottom: bottomHit ? slotMeta.bottom : normalizeEtagForCompare(br.etag) || slotMeta.bottom,
        });
        const lists: { banners: Banner[] }[] = [];
        if (!topHit) lists.push({ banners: tr.list });
        if (!bottomHit) lists.push({ banners: br.list });
        if (lists.length > 0) {
            schedulePrefetchBannerLists(lists, { priority: 'high' });
        }
        markBannerSyncSuccess();
        return true;
    }

    const top = tr.list;
    const bottom = br.list;
    if (top != null) rememberMainBannerSlot('top', top);
    if (bottom != null) rememberMainBannerSlot('bottom', bottom);
    let saved = false;
    if (top != null && shouldPersistBannerSlotSave('top', top)) {
        bannerRepo.saveByPosition('top', top);
        saved = true;
    }
    if (bottom != null && shouldPersistBannerSlotSave('bottom', bottom)) {
        bannerRepo.saveByPosition('bottom', bottom);
        saved = true;
    }
    if (saved) {
        markBannerSyncSuccess();
        return true;
    }
    return false;
}

/** 서버(관리자 광고관리메인) → 로컬 캐시. 홈·메뉴 페이지 상·하단 공용 — `pageBannerRepo` 와 분리 */
export async function syncMobileBannersFromServer(): Promise<boolean> {
    if (mobileBannerSyncInFlight) {
        logBannerDebug('sync', 'syncMobileBannersFromServer — 진행 중 요청 재사용(in-flight)', {});
        return mobileBannerSyncInFlight;
    }
    logBannerDebug('sync', 'syncMobileBannersFromServer 시작', {
        visibility: typeof document !== 'undefined' ? document.visibilityState : 'n/a',
    });
    mobileBannerSyncInFlight = (async () => {
        const pullOnce = async (): Promise<boolean> => {
            const [trRaw, brRaw] = await Promise.all([
                fetchBannerSlotFromApiWithMeta('top'),
                fetchBannerSlotFromApiWithMeta('bottom'),
            ]);
            let { top: tr, bottom: br } = await resolveMainBannerSlotPulls(trRaw, brRaw);
            publishHomeBannerSlotsFromSync(tr, br, 'pre-hydrate');
            ({ top: tr, bottom: br } = await hydrateMainBannerSlotPulls(tr, br));
            if (tr.list) rememberMainBannerSlot('top', tr.list);
            if (br.list) rememberMainBannerSlot('bottom', br.list);
            publishHomeBannerSlotsFromSync(tr, br, 'post-hydrate');
            logBannerDebug('sync', '슬롯 pull 완료', {
                topList: tr.list?.length ?? 'null',
                bottomList: br.list?.length ?? 'null',
                topEtag: tr.etag,
                bottomEtag: br.etag,
            });
            if (persistMainBannerSlots(tr, br)) {
                return true;
            }

            logBannerDebug('sync', '병합 API 폴백 시도 GET /mobile-banners');
            /** 슬롯 API 전부 실패 시에만 병합 일괄 저장( position 분리 ) — 빈 Spring 스텁은 fetchMerged 에서 제외됨 */
            const merged = await fetchMergedMainBannersFromApi();
            if (!merged) {
                logBannerDebugWarn('sync', '병합 API 폴백 실패 또는 빈 목록');
                return false;
            }
            if (merged.top.length === 0 && merged.bottom.length === 0) return false;
            const mergedTopPull: SlotPullResult = {
                list: merged.top.length > 0 ? merged.top : null,
                etag: merged.etag,
            };
            const mergedBottomPull: SlotPullResult = {
                list: merged.bottom.length > 0 ? merged.bottom : null,
                etag: merged.etag,
            };
            publishHomeBannerSlotsFromSync(mergedTopPull, mergedBottomPull, 'merged-pre-hydrate');
            const [hydratedTop, hydratedBottom] = await Promise.all([
                merged.top.length > 0 ? hydrateBannerImagesForDisplay(merged.top, 'top') : Promise.resolve(merged.top),
                merged.bottom.length > 0
                    ? hydrateBannerImagesForDisplay(merged.bottom, 'bottom')
                    : Promise.resolve(merged.bottom),
            ]);
            if (hydratedTop.length > 0) rememberMainBannerSlot('top', hydratedTop);
            if (hydratedBottom.length > 0) rememberMainBannerSlot('bottom', hydratedBottom);
            publishHomeBannerSlotsFromSync(
                { list: hydratedTop.length > 0 ? hydratedTop : null, etag: merged.etag },
                { list: hydratedBottom.length > 0 ? hydratedBottom : null, etag: merged.etag },
                'merged-post-hydrate',
            );
            if (hydratedTop.length > 0 && shouldPersistBannerSlotSave('top', hydratedTop)) {
                bannerRepo.saveByPosition('top', hydratedTop);
            }
            if (hydratedBottom.length > 0 && shouldPersistBannerSlotSave('bottom', hydratedBottom)) {
                bannerRepo.saveByPosition('bottom', hydratedBottom);
            }
            saveMergedEtag(merged.etag);
            clearSlotEtags();
            schedulePrefetchBannerLists(
                [
                    ...(hydratedTop.length > 0 ? [{ banners: hydratedTop }] : []),
                    ...(hydratedBottom.length > 0 ? [{ banners: hydratedBottom }] : []),
                ],
                { priority: 'high' },
            );
            logBannerDebug('sync', '병합 API 폴백 저장 완료', {
                top: hydratedTop.length,
                bottom: hydratedBottom.length,
            });
            markBannerSyncSuccess();
            return true;
        };
        try {
            const ok = await pullOnce();
            logBannerDebug('sync', `syncMobileBannersFromServer ${ok ? '성공' : '실패'}`);
            return ok;
        } catch (e) {
            logBannerDebugWarn('sync', 'syncMobileBannersFromServer 예외', {
                message: e instanceof Error ? e.message : String(e),
            });
            return false;
        }
    })();
    void mobileBannerSyncInFlight.finally(() => {
        mobileBannerSyncInFlight = null;
    });
    return mobileBannerSyncInFlight;
}

/**
 * 로그인·권한 안내·세션 복원 직후 — 홈(MobileDashboard) 마운트 전 배너 API 선행.
 * `syncMobileBannersFromServer` in-flight 중복은 내부에서 재사용한다.
 */
export function schedulePrefetchHomeBanners(reason = 'early'): void {
    if (typeof window === 'undefined') return;
    logBannerDebug('prefetch', `schedulePrefetchHomeBanners (${reason})`, {
        visibility: typeof document !== 'undefined' ? document.visibilityState : 'n/a',
        inFlight: isMobileBannerSyncInFlight(),
    });
    void syncMobileBannersFromServer();
}

/** DevTools 필터: `[ilkkun-banner]` — 홈 하단 미노출·API 미호출 원인 추적용 */
export function describeMainBannerSlotForDebug(position: 'top' | 'bottom'): Record<string, unknown> {
    const raw = loadSlot(position);
    const renderable = filterRenderableByPosition(position, raw);
    const today = new Date();
    const rows = raw.map((b) => {
        const slotOk = bannerBelongsToStorageSlot(b, position);
        const hasImage = isBannerRenderable(b);
        const active = isBannerActiveOnDay(b, today);
        const included = slotOk && hasImage && active;
        let failReason: string | null = null;
        if (!slotOk) failReason = 'wrong_slot_position';
        else if (!hasImage) failReason = 'no_image';
        else if (!active) failReason = 'out_of_date_range';
        return {
            id: b.id,
            position: b.position,
            slotOk,
            hasImage,
            active,
            startDate: b.startDate,
            endDate: b.endDate,
            included,
            failReason,
        };
    });
    return {
        position,
        storageKey: position === 'top' ? STORAGE_TOP : STORAGE_BOTTOM,
        rawCount: raw.length,
        renderableCount: renderable.length,
        renderableIds: renderable.map((b) => b.id),
        rows,
    };
}

export const bannerRepo = {
    getAll: (): Banner[] => {
        return loadAllStoredBannersRaw();
    },

    /** 노출 기간이 유효한 배너만, order 순 — 상·하 슬롯별 저장소(+동기화 메모리 폴백) */
    getByPosition: (position: 'top' | 'bottom'): Banner[] => {
        return readRenderableMainBannerSlot(position);
    },

    /** 전체 일괄 저장 — position 기준으로 상·하 키에 분리 */
    saveAll: (banners: Banner[]) => {
        try {
            const prevSlotById = new Map<number, 'top' | 'bottom'>();
            for (const b of loadSlot('top')) {
                const id = Number((b as Banner).id);
                if (Number.isFinite(id)) prevSlotById.set(id, 'top');
            }
            for (const b of loadSlot('bottom')) {
                const id = Number((b as Banner).id);
                if (Number.isFinite(id)) prevSlotById.set(id, 'bottom');
            }

            const top = banners
                .filter((b) => resolveIncomingBannerSlot(b, prevSlotById) !== 'bottom')
                .map((b) => ({ ...b, position: 'top' as const }));
            const bottom = banners
                .filter((b) => resolveIncomingBannerSlot(b, prevSlotById) === 'bottom')
                .map((b) => ({ ...b, position: 'bottom' as const }));
            if (shouldPersistBannerSlotSave('top', top)) {
                localStorage.setItem(STORAGE_TOP, JSON.stringify(top.sort(sortByOrder)));
            }
            if (shouldPersistBannerSlotSave('bottom', bottom)) {
                localStorage.setItem(
                    STORAGE_BOTTOM,
                    JSON.stringify(bottom.sort(sortByOrder)),
                );
            }
            markBannerSyncSuccess();
            window.dispatchEvent(new Event('banner-update'));
        } catch (e) {
            console.error('Failed to save banners', e);
        }
    },

    /** 한 슬롯만 저장(관리자·동기화용 확장) */
    saveByPosition: (position: 'top' | 'bottom', banners: Banner[]) => {
        const normalized = banners.map((b) => ({ ...b, position })).sort(sortByOrder);
        rememberMainBannerSlot(position, normalized);
        try {
            if (!shouldPersistBannerSlotSave(position, banners)) return;
            const key = position === 'top' ? STORAGE_TOP : STORAGE_BOTTOM;
            const lite = normalized.map(bannerRowForLocalStorage);
            localStorage.setItem(key, JSON.stringify(lite));
            markBannerSyncSuccess();
            window.dispatchEvent(new Event('banner-update'));
        } catch (e) {
            logBannerDebugWarn('sync.persist', `localStorage 저장 실패 — 메모리 캐시만 유지 (${position})`, {
                message: e instanceof Error ? e.message : String(e),
                count: normalized.length,
            });
            markBannerSyncSuccess();
            window.dispatchEvent(new Event('banner-update'));
        }
    },

    reset: () => {
        localStorage.setItem(STORAGE_TOP, JSON.stringify([...INITIAL_TOP].sort(sortByOrder)));
        localStorage.setItem(STORAGE_BOTTOM, JSON.stringify([...INITIAL_BOTTOM].sort(sortByOrder)));
        for (const k of LEGACY_KEYS) localStorage.removeItem(k);
        clearBannerSyncSuccess();
        window.dispatchEvent(new Event('banner-update'));
        return [...INITIAL_BANNERS].sort(sortByOrder);
    }
};

/**
 * 공지 위 스트립용 (`pageAdSlotKey` 없을 때만).
 * 상단 → 하단 폴밄 → 시드(DEV만) 순.
 * 서브페이지 전용 슬롯 폴백은 `PageUnderNoticeAdStrip` 에서 하단 우선으로 따로 처리함.
 */
/** pageAdSlotKey 없을 때만 — 하단 슬롯 우선(PC 관리자 「하단배너」와 맞춤) */
export function getBannersForUnderNoticeStrip(): Banner[] {
    const bottom = getHomeBottomBannersForDisplay();
    if (bottom.length > 0) return bottom;
    return getHomeTopBannersForDisplay();
}
