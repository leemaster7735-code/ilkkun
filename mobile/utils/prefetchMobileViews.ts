/** 홈 메뉴 터치·hover 시점에 무거운 화면 chunk 선로드 */

import { OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import { safeCapacitorIsNativeAppShell } from '../services/utils/capacitorSafe';

const prefetched = new Set<string>();

function prefetchOnce(key: string, loader: () => Promise<unknown>): void {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  void loader().catch(() => {
    prefetched.delete(key);
  });
}

/** 이미 선로드된 청크 키 (테스트·디버그용) */
export function isMobileViewPrefetched(key: string): boolean {
  return prefetched.has(key);
}

export function prefetchGuinPageMain(): void {
  prefetchOnce('guin', () => import('../components/guin/GuinPageMain'));
}

export function prefetchGujikPageMain(): void {
  prefetchOnce('gujik', () => import('../components/gujik/GujikPageMain'));
}

export function prefetchDailyPageMain(): void {
  prefetchOnce('daily', () => import('../components/daily/DailyPageMain'));
}

export function prefetchAlbaPageMain(): void {
  prefetchOnce('alba', () => import('../components/alba/AlbaPageMain'));
}

export function prefetchStorePageMain(): void {
  prefetchOnce('store', () => import('../components/mobile/store/StorePageMain'));
}

export function prefetchAuctionPageMain(): void {
  prefetchOnce('auction', () => import('../components/mobile/auction/AuctionPageMain'));
}

export function prefetchErrandPageMain(): void {
  prefetchOnce('errand', () => import('../components/mobile/errand/ErrandPageMain'));
}

export function prefetchCommunityView(): void {
  prefetchOnce('community', () => import('../components/community/CommunityPageMain'));
}

export function prefetchTradeChatView(): void {
  prefetchOnce('trade-chat', () => import('../components/mobile/views/TradeChatView'));
}

export function prefetchMatdaematView(): void {
  prefetchOnce('matdaemat', () => import('../components/matdaemat/MatdaematPageMain'));
}

export function prefetchRealtimeMonitorView(): void {
  prefetchOnce('monitor', () => import('../components/mobile/views/RealtimeMonitorView'));
}

const MENU_PREFETCH: Record<string, () => void> = {
  구인: prefetchGuinPageMain,
  구직: prefetchGujikPageMain,
  일당: prefetchDailyPageMain,
  아르바이트: prefetchAlbaPageMain,
  부동산: prefetchStorePageMain,
  상품판매: prefetchAuctionPageMain,
  커뮤니티: prefetchCommunityView,
  [OPERATOR_CHAT_PAGE_TITLE]: prefetchTradeChatView,
  [OPERATOR_CHAT_PAGE_TITLE_LEGACY]: prefetchTradeChatView,
  맛대맛: prefetchMatdaematView,
};

/** 구인·구직 — 홈 진입 직후 우선 선로드 */
export function prefetchHighTrafficMenuChunks(): void {
  prefetchGuinPageMain();
  prefetchGujikPageMain();
}

export function prefetchViewForMenuLabel(label: string): void {
  const t = String(label || '').trim();
  const fn = MENU_PREFETCH[t];
  if (fn) {
    fn();
    return;
  }
  if (t.includes('심부름') || t === '심부름') {
    prefetchErrandPageMain();
  }
}

/** 로그인·홈 진입 후 idle 에 자주 쓰는 chunk·페이지 배너 미리 받기 */
export function schedulePrefetchCommonViewsWhenIdle(): void {
  if (typeof window === 'undefined') return;
  /** APK WebView — 초기 메모리·발열 절감: 메뉴 진입 시 lazy load */
  if (safeCapacitorIsNativeAppShell()) return;
  const run = () => {
    prefetchHighTrafficMenuChunks();
    prefetchCommunityView();
    /** 홈 상·하단 배너 sync 와 네트워크 경합 완화 — 페이지 배너는 늦게 */
    window.setTimeout(() => {
      void import('../services/repositories/pageBannerRepo')
        .then(({ syncPageBannersFromServer }) => syncPageBannersFromServer())
        .catch(() => {});
    }, 4500);
  };
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(run, { timeout: 8000 });
  } else {
    window.setTimeout(run, 3500);
  }
}
