/**
 * 페이지별 상단 공지
 * - PC 관리자 저장분: `GET /api/mobile-page-notices` → `syncPageNoticesFromServer()` 로 반영(서버 키가 있으면 해당 메뉴만 덮어씀).
 * - 로컬 `localStorage`는 서버에 없는 키·미동기화 시 폴백으로만 사용됩니다.
 */

import { API_PATHS, OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { fetchPublicApiJson } from '../api/publicApiFetch';

const STORAGE_KEY = 'ilkkun_page_notices_v1';
const CHANGE_EVENT = 'ilkkun-page-notices-changed';

export type PageNoticePageKey =
  | '구인'
  | '구직'
  | '일당'
  | '아르바이트'
  | '매칭내역'
  | '부동산'
  | '상품판매'
  | typeof ERRAND_CATEGORY_CANONICAL
  | '맛대맛'
  | '커뮤니티'
  | typeof OPERATOR_CHAT_PAGE_TITLE;

export const PAGE_NOTICE_PAGE_KEYS: readonly PageNoticePageKey[] = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '매칭내역',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
  '맛대맛',
  '커뮤니티',
  OPERATOR_CHAT_PAGE_TITLE,
] as const;

const PAGE_NOTICE_KEY_SET = new Set<string>(PAGE_NOTICE_PAGE_KEYS);

/** 마지막 성공 GET에서 받은 `pages` (키 단위로만 적용) */
let serverPageNoticesOverlay: Partial<Record<PageNoticePageKey, PageNoticeItem[]>> | null = null;

export type PageNoticeItem = {
  id: string;
  title: string;
  body: string;
};

export type PageNoticesFile = Partial<Record<PageNoticePageKey, PageNoticeItem[]>>;

function uid(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function item(idSeed: string, title: string, body: string): PageNoticeItem {
  return { id: idSeed, title, body };
}

/** 관리자·모바일 기본 샘플: 페이지당 2건 */
export function defaultPageNotices(): Record<PageNoticePageKey, PageNoticeItem[]> {
  return {
    구인: [
      item('g1a', '긴급 인력 매칭 안내', '현장 특급 공고는 프로필과 연락처를 최신으로 유지해 주세요. 허위 정보는 제재 대상입니다.'),
      item('g1b', '기업 회원 채용 등록 팁', '근무지·급여·근무시간을 구체적으로 적을수록 매칭률이 올라갑니다.'),
    ],
    구직: [
      item('g2a', '프로필 사진·경력 업데이트', '이력 요약을 월 1회 이상 갱신하면 노출 순위에 반영됩니다.'),
      item('g2b', '안전한 면접·계약', '첫 미팅은 공공장소를 권장합니다. 선입금 요구 시 신고해 주세요.'),
    ],
    일당: [
      item('d1a', '일당 정산 안내', '당일 현장 근무는 출·퇴근 체크 후 급여 확정이 원칙입니다.'),
      item('d1b', '현장 준비물', '안전화·안전모 미지참 시 퇴장 조치될 수 있습니다. 공지를 확인해 주세요.'),
    ],
    아르바이트: [
      item('a1a', '주말·야간 알바 모집 증가', '시간대별 시급·휴게시간을 게시글에 명시하면 문의가 줄어듭니다.'),
      item('a1b', '4대보험·근로계약', '3개월 이상 근무 예정이면 계약서·보험 가입 여부를 확인하세요.'),
    ],
    매칭내역: [
      item('m1a', '진행 내역 보관 기간', '최근 90일 이내 거래·진행 기록을 확인할 수 있습니다.'),
      item('m1b', '분쟁 시', '현장 사진·대화 캡처를 남겨 두면 원활한 처리에 도움이 됩니다.'),
    ],
    부동산: [
      item('s1a', '양도·양수 서류 점검', '사업자·임대차 계약 상태를 꼭 대면 확인하시기 바랍니다.'),
      item('s1b', '광고 노출 규정', '허위 매물·중복 등록은 삭제되며 이용이 제한될 수 있습니다.'),
    ],
    상품판매: [
      item('c1a', '재고·유통기한 표기', '실제 수량과 상태를 정확히 적어 주세요. 과장 금지.'),
      item('c1b', '거래 시 안전', '대금은 가능한 현장 수령 후 지급 또는 안전결제를 이용해 주세요.'),
    ],
    [ERRAND_CATEGORY_CANONICAL]: [
      item('e1a', `${ERRAND_CATEGORY_CANONICAL} 요청 시`, '물품·금액·완료 시한을 명확히 적으면 수락률이 높아집니다.'),
      item('e1b', '안전 거래', '선입금·개인 연락처만으로 거래하지 말고, 플랫폼 내 기록을 남겨 주세요.'),
    ],
    맛대맛: [
      item('f1a', '맛대맛 참여 안내', '방문 후기는 사진과 함께 객관적으로 작성해 주세요.'),
      item('f1b', '광고·협찬 표기', '업체 제공 시 반드시 게시글에 표시합니다.'),
    ],
    커뮤니티: [
      item('co1a', '커뮤니티 운영 원칙', '비방·혐오·개인정보 노출 글은 삭제될 수 있습니다.'),
      item('co1b', '현장 정보 공유 시', '특정 업체 실명 언급보다는 객관적 사실 위주로 적어 주세요.'),
    ],
    [OPERATOR_CHAT_PAGE_TITLE]: [
      item('ch1a', '운영채팅 매너', '운영자 상담 내용은 간단히 남겨 두면 이후 문의 처리에 도움이 됩니다.'),
      item('ch1b', '사기 주의', '타 플랫폼으로 유도·선송금 요청이 있으면 즉시 신고해 주세요.'),
    ],
  };
}

/** 모바일 `title` 또는 관리자용 라벨 → 저장 키 */
export function resolvePageNoticeKey(pageTitle: string): PageNoticePageKey | null {
  const t = String(pageTitle || '').trim();
  if (t === '상점임대' || t === '상가임대' || t === '점포임대') return '부동산';
  if (t === '매장 양도양수') return '부동산';
  if (t === '상품경매' || t === '실시간 제품 경매' || t === '폐업제품') return '상품판매';
  /** 화면 표기명 변경 — 저장 키는 기존 `매칭내역` 유지 */
  if (t === '진행내역') return '매칭내역';
  /** 홈 메뉴 운영채팅 — 구 표기 `채팅` 은 이 버킷만 (메뉴 페이지 탭 공지는 각 메뉴 제목 사용) */
  if (t === OPERATOR_CHAT_PAGE_TITLE || t === OPERATOR_CHAT_PAGE_TITLE_LEGACY) {
    return OPERATOR_CHAT_PAGE_TITLE;
  }
  /** 대시보드·SubPage 메뉴 라벨은 `심부룸`, 서버·공지 키는 `심부름` */
  if (isErrandCategoryRow({ category: t })) return ERRAND_CATEGORY_CANONICAL as PageNoticePageKey;
  if (PAGE_NOTICE_KEY_SET.has(t)) return t as PageNoticePageKey;
  return null;
}

/** PC 관리자·배너 슬롯과 동일한 영문 키 → 공지 `pages` 한글 키 */
const API_ENGLISH_SLOT_TO_NOTICE_KEY: Record<string, PageNoticePageKey> = {
  recruit: '구인',
  search: '구직',
  daily: '일당',
  alba: '아르바이트',
  match: '매칭내역',
  storeTransfer: '부동산',
  closeout: '상품판매',
  lease: '부동산',
  community: '커뮤니티',
  chat: OPERATOR_CHAT_PAGE_TITLE,
  errand: ERRAND_CATEGORY_CANONICAL as PageNoticePageKey,
  matdaemat: '맛대맛',
  foodbattle: '맛대맛',
};

/** API `pages` 키(한글·별칭·영문 슬롯) → 앱 저장 키 */
function canonicalNoticePageKeyFromApi(rawKey: string): PageNoticePageKey | null {
  const k = String(rawKey || '').trim();
  if (!k) return null;
  const lower = k.toLowerCase();
  const en =
    API_ENGLISH_SLOT_TO_NOTICE_KEY[k] ??
    API_ENGLISH_SLOT_TO_NOTICE_KEY[lower] ??
    (lower === 'store_transfer' || lower === 'store-transfer' ? '부동산' : null);
  if (en) return en;
  if (k === '진행내역') return '매칭내역';
  if (k === '상품경매' || k === '폐업제품') return '상품판매';
  if (k === '점포임대' || k === '상가임대' || k === '상점임대') return '부동산';
  if (isErrandCategoryRow({ category: k })) return ERRAND_CATEGORY_CANONICAL as PageNoticePageKey;
  const mapped = resolvePageNoticeKey(k);
  if (mapped) return mapped;
  if (PAGE_NOTICE_KEY_SET.has(k)) return k as PageNoticePageKey;
  return null;
}

function extractNoticesPagesPayload(data: unknown): Record<string, unknown> | null {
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
  if (pages == null || typeof pages !== 'object' || Array.isArray(pages)) return null;
  return pages as Record<string, unknown>;
}

function normalizeNoticeItemFromApi(it: unknown, _idx: number): PageNoticeItem | null {
  const o = it && typeof it === 'object' ? (it as Record<string, unknown>) : {};
  const title = String(o.title ?? '').trim();
  if (!title) return null;
  const id = typeof o.id === 'string' && o.id.trim() ? o.id.trim() : uid();
  const body = typeof o.body === 'string' ? o.body : '';
  return { id, title, body };
}

let pageNoticeSyncInFlight: Promise<boolean> | null = null;

/**
 * PC 관리자가 PUT한 공지를 서버에서 가져와 화면에 반영합니다.
 * `pages`에 포함된 키만 덮어쓰고, 나머지 메뉴는 기본·localStorage를 유지합니다.
 */
export async function syncPageNoticesFromServer(signal?: AbortSignal): Promise<boolean> {
  if (pageNoticeSyncInFlight) return pageNoticeSyncInFlight;
  pageNoticeSyncInFlight = (async () => {
    const pullOnce = async (): Promise<boolean> => {
      /** 503(PostgreSQL 미설정 등)에도 본문에 `pages` 가 오므로 동일하게 반영 — 무시 시 샘플 문구만 보임 */
      const data = await fetchPublicApiJson<unknown>(`${API_PATHS.MOBILE_PAGE_NOTICES}?_=${Date.now()}`, {
        signal: signal ?? AbortSignal.timeout(25_000),
        acceptStatuses: [200, 503],
      });
      if (data == null) return false;
      const pages = extractNoticesPagesPayload(data);
      if (pages == null) return false;
      const next: Partial<Record<PageNoticePageKey, PageNoticeItem[]>> = {};
      for (const rawKey of Object.keys(pages)) {
        const slot = canonicalNoticePageKeyFromApi(rawKey);
        if (!slot) continue;
        const arr = pages[rawKey];
        if (!Array.isArray(arr)) continue;
        next[slot] = arr
          .map((it, i) => normalizeNoticeItemFromApi(it, i))
          .filter((x): x is PageNoticeItem => x != null);
      }
      /** 구버전 `pages: {}` 는 오버레이가 `{}`만 되어 기본 샘플이 남음 → 전 슬롯 빈 목록으로 덮음 */
      if (Object.keys(pages).length === 0) {
        for (const k of PAGE_NOTICE_PAGE_KEYS) {
          next[k] = [];
        }
      }
      /** API가 일부 키만 주면 이전 로직은 나머지 메뉴를 샘플로 유지함 → 서버에 없는 슬롯도 빈 목록으로 통일 */
      for (const k of PAGE_NOTICE_PAGE_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(next, k)) {
          next[k] = [];
        }
      }
      serverPageNoticesOverlay = next;
      emitChange();
      return true;
    };
    try {
      if (await pullOnce()) return true;
    } catch {
      /* */
    }
    await new Promise((r) => setTimeout(r, 900));
    try {
      return await pullOnce();
    } catch {
      return false;
    }
  })();
  void pageNoticeSyncInFlight.finally(() => {
    pageNoticeSyncInFlight = null;
  });
  return pageNoticeSyncInFlight;
}

function readRaw(): PageNoticesFile {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!s) return {};
    const p = JSON.parse(s) as PageNoticesFile;
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

function emitChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getPageNoticesMerged(): Record<PageNoticePageKey, PageNoticeItem[]> {
  /** 한 번이라도 서버 동기화에 성공하면 샘플·로컬 백업 없이 서버 문서만 표시(빈 슬롯은 진짜 비어 있음) */
  if (serverPageNoticesOverlay) {
    const out = {} as Record<PageNoticePageKey, PageNoticeItem[]>;
    for (const key of PAGE_NOTICE_PAGE_KEYS) {
      const v = serverPageNoticesOverlay[key];
      out[key] = Array.isArray(v) ? v : [];
    }
    return out;
  }

  const defs = defaultPageNotices();
  const raw = readRaw();
  const out = { ...defs };
  for (const key of PAGE_NOTICE_PAGE_KEYS) {
    const v = raw[key];
    if (Array.isArray(v)) {
      out[key] = v
        .filter((it) => it && typeof it.title === 'string')
        .map((it) => ({
          id: typeof it.id === 'string' ? it.id : uid(),
          title: String(it.title || '').trim(),
          body: typeof it.body === 'string' ? it.body : '',
        }))
        .filter((it) => it.title.length > 0);
    }
  }
  return out;
}

export function getPageNoticesForPage(pageTitle: string): PageNoticeItem[] {
  const key = resolvePageNoticeKey(pageTitle);
  if (!key) return [];
  return getPageNoticesMerged()[key] || [];
}

export function setAllPageNotices(data: Record<PageNoticePageKey, PageNoticeItem[]>): void {
  const toSave: PageNoticesFile = {};
  for (const key of PAGE_NOTICE_PAGE_KEYS) {
    toSave[key] = (data[key] || []).map((it) => ({
      id: it.id || uid(),
      title: String(it.title || '').trim(),
      body: String(it.body || ''),
    }));
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // ignore quota
  }
  emitChange();
}

export function setPageNoticesForPage(pageKey: PageNoticePageKey, items: PageNoticeItem[]): void {
  const merged = getPageNoticesMerged();
  merged[pageKey] = items.map((it) => ({
    id: it.id || uid(),
    title: String(it.title || '').trim(),
    body: String(it.body || ''),
  }));
  setAllPageNotices(merged);
}

export function clearStoredPageNotices(): void {
  serverPageNoticesOverlay = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* */
  }
  emitChange();
}

export function subscribePageNotices(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const h = () => onChange();
  window.addEventListener(CHANGE_EVENT, h);
  window.addEventListener('storage', h);
  return () => {
    window.removeEventListener(CHANGE_EVENT, h);
    window.removeEventListener('storage', h);
  };
}
