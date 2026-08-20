/** 목록/채팅 등 서브페이지 제목 (메뉴 라벨과 동일) */
export const CLOSURE_AUCTION_PAGE_TITLE = '상품판매';

/** @deprecated 레거시 메뉴명 — 라우팅·별칭용 */
export const CLOSURE_AUCTION_LEGACY_PAGE_TITLE = '상품경매';

/** 저장·필터·API용 카테고리 (기존과 동일) */
export const CLOSURE_PRODUCT_CATEGORY = '폐업제품';

const LEGACY_CLOSURE_PAGE_TITLES = [
  '실시간 제품 경매',
  '폐업지원금',
  CLOSURE_AUCTION_LEGACY_PAGE_TITLE,
] as const;

export function isClosureAuctionSubPageTitle(title: string): boolean {
  const t = String(title || '').trim();
  return (
    t === CLOSURE_AUCTION_PAGE_TITLE ||
    t === CLOSURE_PRODUCT_CATEGORY ||
    (LEGACY_CLOSURE_PAGE_TITLES as readonly string[]).includes(t)
  );
}

/** YYYY-MM-DD 기준으로 일수 더하기 */
export function addDaysToIsoDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

/** 시작일 포함 N일 노출 — 기본 마감일 (시작 + N-1일) */
export function defaultProductSaleEndFromStart(startIso: string, maxDays = 7): string {
  return addDaysToIsoDate(startIso, Math.max(1, maxDays) - 1);
}

/** @deprecated — 레거시 7일 호환 */
export function defaultAuctionEndFromStartInclusive7(startIso: string): string {
  return defaultProductSaleEndFromStart(startIso, 7);
}

/** 상품판매 등록 기본 광고 노출 일수 (PC 관리자 설정과 동기) */
export const CLOSURE_PRODUCT_SALE_DEFAULT_LISTING_DAYS = 7;

/** @deprecated */
export const CLOSURE_AUCTION_MAX_LISTING_DAYS = CLOSURE_PRODUCT_SALE_DEFAULT_LISTING_DAYS;

export function defaultAuctionEndSameDayAsStart(startIso: string): string {
  return startIso;
}

export function auctionEndOfDayMs(iso: string): number {
  const d = new Date(`${iso}T23:59:59`);
  return d.getTime();
}

export function getProductSalePriceDigits(item: Record<string, unknown>): string {
  return String(item.payAmount ?? '').replace(/\D/g, '');
}

/** @deprecated */
export function getAuctionStartDigits(item: Record<string, unknown>): string {
  return getProductSalePriceDigits(item);
}

/** @deprecated 경매 잔여 — 목록 호환 */
export function getAuctionCurrentDigits(item: Record<string, unknown>): string {
  const cur = String(item.auctionCurrentPrice ?? '').replace(/\D/g, '');
  if (cur) return cur;
  return getProductSalePriceDigits(item);
}

export function getAuctionListingStartIso(item: Record<string, unknown>): string | null {
  const s = item.adStartDate;
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const createdAt = item.createdAt;
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const d = new Date(createdAt);
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
  }
  const date = item.date;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  return null;
}

export function getAuctionListingEndIso(item: Record<string, unknown>): string | null {
  const e = item.adEndDate;
  if (typeof e === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e)) return e;
  const start = getAuctionListingStartIso(item);
  if (start) return defaultProductSaleEndFromStart(start);
  return null;
}

/** 상품판매 등록: 새상품·중고·나눔 */
export type AuctionProductKind = 'new' | 'used' | 'share';

export function formatAuctionProductKind(kind: unknown): string {
  const k = String(kind || 'new').trim();
  if (k === 'used') return '중고상품';
  if (k === 'share') return '나눔';
  return '새상품';
}

/** 목록·상세 — 회원번호 표시 */
export function formatAuctionMemberNoDisplay(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '-';
  if (raw.startsWith('UN-') || raw.startsWith('IL-')) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits ? `UN-${digits.padStart(10, '0').slice(-10)}` : raw;
}

/** YYYY-MM-DD → 한국 날짜 라벨 */
export function formatAuctionListingDateLabel(iso: string | null | undefined): string {
  const s = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '-';
  try {
    return new Date(`${s}T12:00:00`).toLocaleDateString('ko-KR');
  } catch {
    return s;
  }
}

export function formatAuctionPriceDisplay(digits: unknown): string {
  const n = Number(String(digits ?? '').replace(/\D/g, ''));
  if (!Number.isFinite(n) || n <= 0) return '-';
  return new Intl.NumberFormat('ko-KR').format(n);
}

export function getAuctionListingReceiptNo(item: Record<string, unknown>): string {
  const receipt = String(item.listingReceiptNo || '').trim();
  if (receipt) return receipt;
  const id = String(item.id || item._id || '').trim();
  return id ? id.slice(0, 12) : '-';
}

export function getAuctionSellerDisplayName(item: Record<string, unknown>): string {
  return (
    String(item.sellerStoreName || item.storeName || item.businessName || item.name || '').trim() ||
    '-'
  );
}

/** @deprecated — 카드 카운트다운 레거시 */
export function formatAuctionCountdown(endMs: number, nowMs: number): string {
  const diff = endMs - nowMs;
  if (diff <= 0) return '마감됨';
  const s = Math.floor(diff / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d}일 ${h}시간 ${String(m).padStart(2, '0')}분 ${String(sec).padStart(2, '0')}초`;
}

export type AuctionCountdownParts =
  | { kind: 'closed' }
  | { kind: 'open'; d: number; h: number; m: number; s: number };

export function getAuctionCountdownParts(endMs: number, nowMs: number): AuctionCountdownParts {
  const diff = endMs - nowMs;
  if (diff <= 0) return { kind: 'closed' };
  const sec = Math.floor(diff / 1000);
  return {
    kind: 'open',
    d: Math.floor(sec / 86400),
    h: Math.floor((sec % 86400) / 3600),
    m: Math.floor((sec % 3600) / 60),
    s: sec % 60,
  };
}
