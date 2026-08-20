/**
 * 실시간관제 등 크로스메뉴 모니터 — 각 메뉴 목록 갱신 신호를 모두 구독.
 * 공용 JOBS_LIST_REFRESH_BC 는 사용하지 않음.
 */
import { subscribeGuinListRefresh } from '../guin/guinListRefresh';
import { subscribeGujikListRefresh } from '../gujik/gujikListRefresh';
import { subscribeDailyListRefresh } from '../daily/dailyListRefresh';
import { subscribeAlbaListRefresh } from '../alba/albaListRefresh';
import { subscribeErrandListRefresh } from '../errand/errandListRefresh';

export function subscribeAllMenuListRefresh(handler: () => void): () => void {
  const unsubs = [
    subscribeGuinListRefresh(() => handler()),
    subscribeGujikListRefresh(() => handler()),
    subscribeDailyListRefresh(() => handler()),
    subscribeAlbaListRefresh(() => handler()),
    subscribeErrandListRefresh(() => handler()),
  ];
  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* ignore */
      }
    }
  };
}
