/**
 * 페이지별 상단 공지 (모바일 ↔ PC관리자 동일 origin localStorage 공유)
 */

import { OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  isErrandCategoryRow,
} from '@ilkkun/errand-rules';

const STORAGE_KEY = 'ilkkun_page_notices_v1';
const CHANGE_EVENT = 'ilkkun-page-notices-changed';

export type PageNoticePageKey =
  | '구인'
  | '구직'
  | '일당'
  | '아르바이트'
  | '진행내역'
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
  '진행내역',
  '부동산',
  '상품판매',

  ERRAND_CATEGORY_CANONICAL,
  '맛대맛',
  '커뮤니티',
  OPERATOR_CHAT_PAGE_TITLE,
] as const;

const PAGE_NOTICE_KEY_SET = new Set<string>(PAGE_NOTICE_PAGE_KEYS);

/** 저장소에 남아 있을 수 있는 이전 키 → 현재 키 */
const LEGACY_STORAGE_KEY_MAP: Record<string, PageNoticePageKey> = {
  매칭내역: '진행내역',
  폐업제품: '상품판매',
  상품경매: '상품판매',
  상가임대: '부동산',
  상점임대: '부동산',
  점포임대: '부동산',
  상점승계: '부동산',
  /** 모바일 메뉴·목록 컨텍스트 표기 — 공지 저장 키는 `심부름` 과 동일 버킷 */
  [ERRAND_SUBPAGE_OR_LIST_CONTEXT]: ERRAND_CATEGORY_CANONICAL as PageNoticePageKey,
  [OPERATOR_CHAT_PAGE_TITLE_LEGACY]: OPERATOR_CHAT_PAGE_TITLE,
};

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

function normalizeStoredItems(arr: unknown): PageNoticeItem[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((it) => it && typeof (it as PageNoticeItem).title === 'string')
    .map((it) => ({
      id: typeof (it as PageNoticeItem).id === 'string' ? (it as PageNoticeItem).id : uid(),
      title: String((it as PageNoticeItem).title || '').trim(),
      body: typeof (it as PageNoticeItem).body === 'string' ? (it as PageNoticeItem).body : '',
    }))
    .filter((it) => it.title.length > 0);
}

function dedupeById(items: PageNoticeItem[]): PageNoticeItem[] {
  const seen = new Set<string>();
  const out: PageNoticeItem[] = [];
  for (const it of items) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return out;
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
    진행내역: [
      item('m1a', '진행 내역 보관 기간', '최근 90일 이내 거래·진행 기록을 확인할 수 있습니다.'),
      item('m1b', '분쟁 시', '현장 사진·대화 캡처를 남겨 두면 원활한 처리에 도움이 됩니다.'),
    ],
    부동산: [
      item('s1a', '양도·양수 서류 점검', '사업자·임대차 계약 상태를 꼭 대면 확인하시기 바랍니다.'),
      item('s1b', '광고 노출 규정', '허위 매물·중복 등록은 삭제되며 이용이 제한될 수 있습니다.'),
    ],
    상품판매: [
      item('c1a', '상품 상태·수량 표기', '실제 수량과 상태를 정확히 적어 주세요. 과장 금지.'),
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
  if (t === '상점임대' || t === '상가임대' || t === '점포임대' || t === '상점승계') return '부동산';
  if (t === '매칭내역') return '진행내역';
  if (t === '폐업제품' || t === '상품경매') return '상품판매';
  if (t === '매장 양도양수') return '부동산';
  if (t === OPERATOR_CHAT_PAGE_TITLE || t === OPERATOR_CHAT_PAGE_TITLE_LEGACY) {
    return OPERATOR_CHAT_PAGE_TITLE;
  }
  if (isErrandCategoryRow({ category: t })) return ERRAND_CATEGORY_CANONICAL as PageNoticePageKey;
  if (PAGE_NOTICE_KEY_SET.has(t)) return t as PageNoticePageKey;
  return null;
}

function migrateRawObject(raw: Record<string, unknown>): PageNoticesFile {
  const buckets: Partial<Record<PageNoticePageKey, PageNoticeItem[]>> = {};
  for (const [k, v] of Object.entries(raw)) {
    const mapped = LEGACY_STORAGE_KEY_MAP[k] ?? (PAGE_NOTICE_KEY_SET.has(k) ? (k as PageNoticePageKey) : null);
    if (!mapped) continue;
    const next = normalizeStoredItems(v);
    if (!next.length) continue;
    const prev = buckets[mapped] || [];
    buckets[mapped] = [...prev, ...next];
  }
  const out: PageNoticesFile = {};
  for (const key of PAGE_NOTICE_PAGE_KEYS) {
    const merged = buckets[key];
    if (merged?.length) out[key] = dedupeById(merged);
  }
  return out;
}

function readRaw(): PageNoticesFile {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!s) return {};
    const p = JSON.parse(s) as unknown;
    if (!p || typeof p !== 'object') return {};
    return migrateRawObject(p as Record<string, unknown>);
  } catch {
    return {};
  }
}

function emitChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getPageNoticesMerged(): Record<PageNoticePageKey, PageNoticeItem[]> {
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
