/**
 * @deprecated LEGACY — 4메뉴는 각 `{menu}MenuRules.ts`·`{menu}MatchHelpers.ts` 를 사용하세요.
 * 통합 SubPage 매칭내역·홈 뱃지 peek 호환용. 신규 import 금지.
 *
 * 매칭내역 (`isMatchCompleteMode`) 표시 규칙 — *완전 격리* 모듈.
 *
 *  ┌──────────────────────────────────────────────────────────────────────┐
 *  │ 정책                                                                 │
 *  │   - 진행 status 화이트리스트:                                         │
 *  │       매칭확정·매칭완료·확정대기·일정협의중·매칭중·매칭실패          │
 *  │   - 매칭실패 행은 *고용주(원글 작성자)* 단말에서만 노출 (loserEmployer)│
 *  │   - 상품판매 진행행은 본인 구매자 또는 판매자 본인일 때만 노출        │
 *  │   - 구인 매칭 행은 모집정원·인원 정책 통과만 노출                     │
 *  │   - 날짜 범위:                                                        │
 *  │       기본(오늘 하루): 진행중 모두 + 완료는 *당일 완료* 만            │
 *  │       범위 지정: 완료는 completedMs 범위, 진행중은 활동시각 범위      │
 *  └──────────────────────────────────────────────────────────────────────┘
 *
 *  - 본 모듈은 *순수 함수* 만 사용 (React·DOM 비의존).
 *  - 정책·status 화이트리스트 등 변경 시 본 모듈만 수정하면 됩니다.
 *  - 다른 메뉴 (구인·구직·일당·아르바이트·부동산 등) 의 표시 규칙과
 *    *완전 분리* — `services/listingRules/index.ts` 는 매칭내역에서 null 을
 *    돌려보내고, SubPageView 가 매칭내역 모드에서는 본 모듈만 사용합니다.
 */

import {
  isErrandCategoryRow,
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
  inferErrandMatchHistoryStatus,
  isRecruitMatchHistoryByMenuMetadata,
} from '@ilkkun/errand-rules';

import {
  isRecruitMatchHistoryListRow,
  shouldShowErrandMatchHistoryRow,
  shouldShowRecruitMatchHistoryRow,
} from '../../components/mobile/utils/recruitMatchHelpers.ts';
import type { UserRole } from '../../types.ts';
import {
  isRecruitMatchPendingStatusForFilter,
  LEGACY_RECRUIT_MATCH_PENDING_STATUS,
  normalizeRecruitMatchPendingStatus,
} from './recruitMatchProgressStatus.ts';
import { isDevOrLegacyAuctionSampleRow } from '../mockData/devAuctionProgressSamples.ts';
import { CLOSURE_PRODUCT_CATEGORY } from '../../utils/closureAuctionPage.ts';
import { isListingAlba, isListingDailyWage } from '../../components/mobile/utils/jobListingKind.ts';

type Row = Record<string, unknown>;

/**
 * 진행내역에서 상품판매(폐업제품) 건 식별.
 *
 * 로컬 생성분은 `isAuctionMatchHistory` 플래그가 있으나, API·저장소에서 복원된
 * 행은 category 만 있는 경우가 있어 둘 다 허용. 심부름 진행행은
 * `matchOriginId`·플래그가 겹쳐도 상품경매로 분류하면 안 된다 (상점 상세·전달
 * UI 오픈 방지).
 */
export function isProductAuctionMatchHistoryRow(item: unknown): boolean {
  if (isErrandCategoryRow(item as Row)) return false;
  const r = item as Row | null | undefined;
  const oid = String((r?.matchOriginId as string | undefined) ?? '').trim();
  if (!oid) return false;
  if (r?.isAuctionMatchHistory === true) return true;
  return (
    String((r?.category as string | undefined) ?? '').trim() ===
    CLOSURE_PRODUCT_CATEGORY
  );
}

/** 진행내역에 남기는 상품경매 행: 본인 낙찰(sold·낙찰자=나)만 */
export function isAuctionMyWinMatchRow(
  item: unknown,
  userName: string,
): boolean {
  if (!isProductAuctionMatchHistoryRow(item)) return false;
  const r = item as Row;
  const norm = (s: string) =>
    String(s || '')
      .trim()
      .replace(/\s+/g, ' ');
  const meK = norm(userName);
  const winK = norm(
    String(
      (r.auctionWinnerName as string | undefined) ||
        (r.matchRequesterName as string | undefined) ||
        '',
    ),
  );
  const au = !!r.auctionAutoDeliveryUnsold;
  if (r.auctionOutcome !== 'sold' || au) return false;
  return meK !== '' && winK !== '' && meK === winK;
}

/** 진행내역 낙찰 건: 상품경매 등록자(판매자)도 동일 행으로 목록에 표시 */
export function isAuctionSellerOfSoldMatchRow(
  item: unknown,
  userName: string,
): boolean {
  if (!isProductAuctionMatchHistoryRow(item)) return false;
  const r = item as Row;
  const au = !!r.auctionAutoDeliveryUnsold;
  if (r.auctionOutcome !== 'sold' || au) return false;
  const norm = (s: string) =>
    String(s || '')
      .trim()
      .replace(/\s+/g, ' ');
  const meK = norm(userName);
  const sellK = norm(
    String(
      (r.sellerStoreName as string | undefined) ||
        (r.name as string | undefined) ||
        '',
    ),
  );
  return meK !== '' && sellK !== '' && meK === sellK;
}

/** 진행내역: 완료 시각 후보(ms) — 필드 누락 시 null */
export function matchHistoryCompletionMs(item: Row): number | null {
  const n = (k: string) => Number(item[k] ?? 0);
  const cands = [
    n('matchCompletedAt'),
    n('completedAt'),
    n('auctionTradeCompletedAt'),
    n('matchedAt'),
    n('updatedAt'),
  ];
  const t = cands.find((x) => x > 1);
  return t ?? null;
}

/** 진행내역: 매칭확정 시각 후보(ms) — 필드 누락 시 null */
export function matchHistoryConfirmationMs(item: Row): number | null {
  const n = (k: string) => Number(item[k] ?? 0);
  const cands = [
    n('matchedAt'),
    n('matchConfirmedAt'),
    n('updatedAt'),
    n('createdAt'),
  ];
  const t = cands.find((x) => x > 1);
  return t ?? null;
}

/** 진행내역: 활동·신청 시각 후보(ms) — 누락 시 0 */
export function matchHistoryActivityMs(item: Row): number {
  const n = (k: string) => Number(item[k] ?? 0);
  if (isRecruitMatchHistoryByMenuMetadata(item)) {
    return n('matchedAt') || n('createdAt') || n('updatedAt') || 0;
  }
  return (
    n('errandMatchRequestedAt') ||
    n('matchedAt') ||
    n('createdAt') ||
    n('updatedAt') ||
    0
  );
}

/** 로컬 ISO 날짜 (YYYY-MM-DD). 매칭내역 범위 비교용 */
export function matchHistoryToISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toISODate(d: Date): string {
  return matchHistoryToISODate(d);
}

/** 매칭내역 필터에서 외부 의존 데이터 — SubPageView 에서 주입 */
export interface MatchHistoryFilterCtx {
  /** 같은 페이지의 모든 행 — 구인 매칭정원·심부름 신청자 식별에 사용 */
  items: ReadonlyArray<Row>;
  /** 성능 최적화: 원글 조회를 위한 Map 캐싱 (선택적) */
  itemsMap?: Map<string, Row>;
  /** 현재 로그인 사용자명 */
  userName: string;
  /** 현재 로그인 사용자 id */
  authUserId?: string;
  /** 구인 등록자(기업) 매칭내역 카드 노출 분기 */
  userRole?: UserRole | string;
  /** 검색 시작일 (YYYY-MM-DD) — 비어 있으면 범위 미지정 */
  startDate?: string;
  /** 검색 종료일 (YYYY-MM-DD) — 비어 있으면 범위 미지정 */
  endDate?: string;
  /**
   * `ilkkun_debug_match_history_filter=1` (또는 DEV) 일 때 status
   * 화이트리스트 미통과여도 *경고 로그* 와 함께 통과시킴 (원인 확인용).
   */
  relaxStatus?: boolean;
  /** 디버그 경고 출력 — 미주입 시 console.warn */
  log?: (msg: string, payload?: unknown) => void;
  /** 행 id 추출기 — 디버그 출력에만 사용 */
  getId?: (item: Row) => unknown;
  /** 매칭분류 칩 — `all` 이면 미적용 */
  matchMenuFilter?: MatchHistoryMenuFilterId;
  /** 전체분야(카테고리) — `all` 이면 미적용 */
  categoryFilter?: string;
}

/** 매칭내역 상단 「매칭분류」 칩 */
export const MATCH_HISTORY_MENU_FILTER_OPTIONS = [
  { id: 'all', label: '전체' },
  { id: '구인', label: '구인매칭' },
  { id: '구직', label: '구직매칭' },
  { id: '일당', label: '일당매칭' },
  { id: '아르바이트', label: '아르바이트매칭' },
  { id: '부동산', label: '부동산' },
  { id: '상품판매', label: '상품판매' },
  { id: '심부름', label: '심부름' },
] as const;

export type MatchHistoryMenuFilterId =
  (typeof MATCH_HISTORY_MENU_FILTER_OPTIONS)[number]['id'];

const STORE_TRANSFER_LABELS = new Set(['부동산', '매장 양도양수', '점포임대', '상점임대', '상가임대']);

/**
 * 매칭내역 1행의 메뉴 분류 — `matchSourcePage` 우선, 없으면 category·type.
 */
export function resolveMatchHistoryMenuKind(item: Row): MatchHistoryMenuFilterId | 'other' {
  if (item?.isMatchHistory !== true) return 'other';
  if (isProductAuctionMatchHistoryRow(item)) return '상품판매';

  const src = String((item.matchSourcePage as string) || '').trim();
  const cat = String((item.category as string) || '').trim();

  if (STORE_TRANSFER_LABELS.has(src) || STORE_TRANSFER_LABELS.has(cat)) return '부동산';

  if (src === '구직' || cat === '구직' || String(item.type || '') === 'seeker') return '구직';
  if (src === '일당' || cat === '일당' || isListingDailyWage(item)) return '일당';
  if (src === '아르바이트' || cat === '아르바이트' || isListingAlba(item)) return '아르바이트';
  if (
    src === '구인' ||
    cat === '구인' ||
    String(item.type || '') === 'posting' ||
    isRecruitMatchHistoryListRow(item) ||
    isRecruitMatchHistoryByMenuMetadata(item)
  ) {
    return '구인';
  }

  if (isErrandMatchHistoryRow(item) || isErrandCategoryRow(item)) return '심부름';

  return 'other';
}

/** 매칭내역 날짜 필터용 status — filterMatchHistoryListing 과 동일 보정 */
export function resolveMatchHistoryEffectiveStatusForFilter(item: Row): string {
  const rawSt = String((item.status as string | undefined) || '').trim();
  const mhStatusWhitelist =
    rawSt === '매칭확정' ||
    rawSt === '매칭완료' ||
    rawSt === LEGACY_RECRUIT_MATCH_PENDING_STATUS ||
    isRecruitMatchPendingStatusForFilter(rawSt) ||
    rawSt === '일정협의중' ||
    rawSt === '매칭중' ||
    rawSt === '매칭실패';
  let effStForFilter =
    item.isMatchHistory &&
    (isErrandMatchHistoryRow(item) || isLikelyErrandMatchHistoryRow(item)) &&
    !mhStatusWhitelist
      ? inferErrandMatchHistoryStatus(item)
      : rawSt;
  if (
    item.isMatchHistory &&
    isRecruitMatchHistoryListRow(item) &&
    effStForFilter !== '매칭확정' &&
    effStForFilter !== '매칭완료' &&
    !isRecruitMatchPendingStatusForFilter(effStForFilter) &&
    effStForFilter !== '일정협의중' &&
    effStForFilter !== '매칭중' &&
    effStForFilter !== '매칭실패'
  ) {
    const hasMatchActivity =
      Number(item.matchedAt || 0) > 0 || !!String(item.matchOriginId || '').trim();
    if (hasMatchActivity) {
      effStForFilter = normalizeRecruitMatchPendingStatus(
        item,
        String(item.matchSourcePage || ''),
      ).status as string;
    }
  }
  return effStForFilter;
}

/**
 * 매칭내역 날짜 범위 필터 — 구인·구직·일당·아르바이트 매칭 탭 공용.
 * 기본(날짜 미지정): 오늘 진행 중 전부 + 완료·확정은 당일만.
 */
export function matchHistoryPassesDateFilter(
  item: Row,
  startDate?: string,
  endDate?: string,
): boolean {
  const effStForFilter = resolveMatchHistoryEffectiveStatusForFilter(item);
  const todayIso = toISODate(new Date());
  const startRaw = String(startDate || '').trim();
  const endRaw = String(endDate || '').trim();
  if (startRaw && endRaw && startRaw > endRaw) return false;

  const isDefaultTodayView = !startRaw && !endRaw;
  const effStart = startRaw || todayIso;
  const effEnd = endRaw || todayIso;
  const startMs = new Date(`${effStart}T00:00:00`).getTime();
  const endMs = new Date(`${effEnd}T23:59:59.999`).getTime();
  const defaultTodayOnly =
    isDefaultTodayView || (effStart === effEnd && effStart === todayIso);

  if (effStForFilter === '매칭완료') {
    const cm = matchHistoryCompletionMs(item);
    if (cm != null) {
      const doneDay = toISODate(new Date(cm));
      if (defaultTodayOnly) {
        if (doneDay !== todayIso) return false;
      } else if (cm < startMs || cm > endMs) {
        return false;
      }
    } else if (defaultTodayOnly) {
      return false;
    }
    return true;
  }

  if (effStForFilter === '매칭확정') {
    const confirmMs = matchHistoryConfirmationMs(item);
    if (defaultTodayOnly) {
      if (confirmMs == null) return false;
      return toISODate(new Date(confirmMs)) === todayIso;
    }
    if (confirmMs != null) {
      return confirmMs >= startMs && confirmMs <= endMs;
    }
    return false;
  }

  if (defaultTodayOnly) return true;

  const am = matchHistoryActivityMs(item);
  if (am <= 0) return true;
  return am >= startMs && am <= endMs;
}

/**
 * 매칭내역 1행이 표시되어야 하는지 판정.
 *
 *   - false: 화면에서 제외
 *   - true:  화면에 표시
 *
 * 동작은 SubPageView 의 `isMatchCompleteMode` 분기와 *완전히 동일* 합니다 —
 * 정책 변경은 본 함수에서만 하면 됩니다.
 */
export function filterMatchHistoryListing(
  item: Row,
  ctx: MatchHistoryFilterCtx,
): boolean {
  if (item.hideFromMatchList) {
    console.warn(`[매칭내역 디버그] 탈락: hideFromMatchList (id: ${item.id})`);
    if (ctx.relaxStatus && item.isMatchHistory) console.warn('[매칭내역] hideFromMatchList 필터아웃', item.id);
    return false;
  }
  if (isDevOrLegacyAuctionSampleRow(item)) {
    console.warn(`[매칭내역 디버그] 탈락: isDevOrLegacyAuctionSampleRow (id: ${item.id})`);
    if (ctx.relaxStatus && item.isMatchHistory) console.warn('[매칭내역] isDevOrLegacyAuctionSampleRow 필터아웃', item.id);
    return false;
  }

  /** 매칭내역 탭에 구인·4메뉴 *원글* 이 섞이면 옛 통합(악수) 카드로 보임 — MH 행만 허용 */
  if (!item.isMatchHistory) {
    const src = String(item.matchSourcePage || '').trim();
    const t = String(item.type || '').trim();
    if (t === 'posting' || t === 'seeker') {
      console.warn(`[매칭내역 디버그] 탈락: isMatchHistory=false 이고 type=${t} (id: ${item.id})`);
      return false;
    }
    if (['구인', '구직', '일당', '아르바이트'].includes(src)) {
      console.warn(`[매칭내역 디버그] 탈락: isMatchHistory=false 이고 matchSourcePage=${src} (id: ${item.id})`);
      return false;
    }
  }

  const rawSt = String((item.status as string | undefined) || '').trim();
  const mhStatusWhitelist =
    rawSt === '매칭확정' ||
    rawSt === '매칭완료' ||
    rawSt === LEGACY_RECRUIT_MATCH_PENDING_STATUS ||
    isRecruitMatchPendingStatusForFilter(rawSt) ||
    rawSt === '일정협의중' ||
    rawSt === '매칭중' ||
    rawSt === '매칭실패';
  let effStForFilter =
    item.isMatchHistory &&
    (isErrandMatchHistoryRow(item) || isLikelyErrandMatchHistoryRow(item)) &&
    !mhStatusWhitelist
      ? inferErrandMatchHistoryStatus(item)
      : rawSt;
  /**
   * 서버·폴링이 구인 MH 행에 원글 status(구인중·대기중 등)를 남기는 경우가 있어
   * 매칭 직후 매칭내역에 잠깐 보였다 사라지는 증상이 납니다 — 진행 중으로 보정.
   */
  if (
    item.isMatchHistory &&
    isRecruitMatchHistoryListRow(item) &&
    effStForFilter !== '매칭확정' &&
    effStForFilter !== '매칭완료' &&
    !isRecruitMatchPendingStatusForFilter(effStForFilter) &&
    effStForFilter !== '일정협의중' &&
    effStForFilter !== '매칭중' &&
    effStForFilter !== '매칭실패'
  ) {
    const hasMatchActivity =
      Number(item.matchedAt || 0) > 0 ||
      !!String(item.matchOriginId || '').trim();
    if (hasMatchActivity) {
      effStForFilter = normalizeRecruitMatchPendingStatus(
        item,
        String(item.matchSourcePage || ''),
      ).status as string;
    }
  }

  const lost = rawSt === '매칭실패' || item.matchLost === true;
  if (lost) {
    const uid = String(ctx.authUserId || '').trim();
    const reqUid = String((item.matchRequesterUserId as string | undefined) || '').trim();
    const reqName = String((item.matchRequesterName as string | undefined) || '').trim();
    const authorUid = String((item.matchOriginAuthorUserId as string | undefined) || (item.authorUserId as string | undefined) || (item.userId as string | undefined) || '').trim();
    const uname = String(ctx.userName || '').trim();
    
    const isRequester = (uid && reqUid && uid === reqUid) || (!!reqName && !!uname && reqName === uname);
    const isAuthor = (uid && authorUid && uid === authorUid);
    
    if (!isRequester && !isAuthor) {
      if (ctx.relaxStatus && item.isMatchHistory) console.warn('[매칭내역] lost 필터아웃', item.id);
      return false;
    }
  } else {
    const isValidStatus =
      effStForFilter === '매칭확정' ||
      effStForFilter === '매칭완료' ||
      isRecruitMatchPendingStatusForFilter(effStForFilter) ||
      effStForFilter === '일정협의중' ||
      effStForFilter === '매칭중';
    if (!isValidStatus) {
      console.warn(`[매칭내역 디버그] 탈락: isValidStatus=false (id: ${item.id}, rawSt: ${rawSt}, effStForFilter: ${effStForFilter})`);
      if (ctx.relaxStatus && item.isMatchHistory) {
        const log = ctx.log || ((m, p) => console.warn(m, p));
        log('[매칭내역] status 필터 완화 통과', {
          id: ctx.getId ? ctx.getId(item) : undefined,
          rawSt,
          effStForFilter,
          isMatchHistory: true,
          likelyErrand: isLikelyErrandMatchHistoryRow(item),
        });
      } else {
        if (item.isMatchHistory) console.warn('[매칭내역] isValidStatus 필터아웃 (relaxStatus 꺼짐)', item.id, { rawSt, effStForFilter });
        return false;
      }
    }
  }

  if (isProductAuctionMatchHistoryRow(item)) {
    if (
      !isAuctionMyWinMatchRow(item, ctx.userName) &&
      !isAuctionSellerOfSoldMatchRow(item, ctx.userName)
    ) {
      return false;
    }
  }

  if (
    (isErrandMatchHistoryRow(item) || isLikelyErrandMatchHistoryRow(item)) &&
    !shouldShowErrandMatchHistoryRow(
      item as Record<string, unknown>,
      ctx.itemsMap || (ctx.items as Array<Row>),
      {
        userName: ctx.userName,
        authUserId: ctx.authUserId,
        userRole: ctx.userRole,
      },
    )
  ) {
    if (ctx.relaxStatus && item.isMatchHistory) console.warn('[매칭내역] shouldShowErrandMatchHistoryRow 필터아웃', item.id);
    return false;
  }

  if (
    isRecruitMatchHistoryListRow(item) &&
    !shouldShowRecruitMatchHistoryRow(
      item,
      ctx.itemsMap || (ctx.items as Array<Row>),
      {
        userName: ctx.userName,
        authUserId: ctx.authUserId,
        userRole: ctx.userRole,
      },
    )
  ) {
    if (ctx.relaxStatus && item.isMatchHistory) console.warn('[매칭내역] shouldShowRecruitMatchHistoryRow 필터아웃', item.id);
    return false;
  }

  const menuFilter = ctx.matchMenuFilter ?? 'all';
  if (menuFilter !== 'all') {
    const kind = resolveMatchHistoryMenuKind(item);
    if (kind !== menuFilter) return false;
  }

  const catFilter = String(ctx.categoryFilter || 'all').trim();
  if (catFilter && catFilter !== 'all') {
    const rowCat = String(item.category || '').trim();
    if (rowCat !== catFilter) return false;
  }

  return matchHistoryPassesDateFilter(item, ctx.startDate, ctx.endDate);
}
