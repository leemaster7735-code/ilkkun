/**
 * 구인·4메뉴·매칭내역·심부름 — PC 관리자 삭제·변경 SSE/BC 를 현재 페이지 state 에 즉시 반영.
 */
import { useEffect, useRef } from 'react';
import { ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '../services/repositories/errandRepo';
import {
  JOBS_LIST_REFRESH_BC,
  type JobsListRefreshDetail,
} from '../services/jobs/jobsListRefresh';
import type { MenuListRefreshApi } from '../services/menuIsolation/createMenuListRefresh';
import { markJobDeletedLocally } from '../services/jobs/deletedJobBlocklist';
import { MATCH_HISTORY_PAGE_TITLE } from '../components/mobile/constants/matchHistoryPageTitle';
import { getItemId } from '../components/mobile/utils/itemHelpers';

export type GlobalJobsLiveSyncOpts = {
  pageTitle: string;
  /** 메뉴 전용 list refresh — subscribeListRefresh 와 중복 등록하지 않도록 liveSync에 통합 */
  menuListRefresh?: MenuListRefreshApi;
  /** 목록 state 에서 id·matchOriginId 기준 즉시 제거 */
  onRemoveIds?: (ids: string[]) => void;
  /** 서버 재조회 (bustLiveCache 권장) */
  onRefresh?: (opts?: { bustLiveCache?: boolean; bustMatchHistory?: boolean }) => void;
  /** false — 리스너 미등록 */
  enabled?: boolean;
};

/** SSE menuKey → 이 pageTitle 이 담당하는 메뉴인지 */
function menuKeyTouchesPage(menuKey: string | undefined, pageTitle: string): boolean {
  const mk = String(menuKey || '').trim();
  const title = String(pageTitle || '').trim();
  if (!title) return false;
  /** menuKey 없음 — 레거시·로컬 삭제. match — MH 전용(목록 GET 생략, onRemoveIds 만) */
  if (!mk) return true;
  if (mk === 'match') return false;
  const map: Record<string, (t: string) => boolean> = {
    guin: (t) => t === '구인',
    recruit: (t) => t === '구인',
    gujik: (t) => t === '구직',
    search: (t) => t === '구직',
    daily: (t) => t === '일당',
    alba: (t) => t === '아르바이트',
    errand: (t) => t === ERRAND_SUBPAGE_OR_LIST_CONTEXT || t.includes('심부름'),
    auction: (t) => t === '상품판매' || t === '상품경매' || t === '폐업제품',
    closeout: (t) => t === '상품판매' || t === '상품경매' || t === '폐업제품',
    store: (t) =>
      t === '부동산' || t.includes('양도') || t === '점포임대' || t.includes('임대'),
    storeTransfer: (t) =>
      t === '부동산' || t.includes('양도') || t === '점포임대' || t.includes('임대'),
  };
  const fn = map[mk];
  return fn ? fn(title) : false;
}

function rowTouchesRemovedIds(
  row: Record<string, unknown>,
  ids: Set<string>,
): boolean {
  const id = String(getItemId(row) ?? '').trim();
  if (id && ids.has(id)) return true;
  const originId = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
  if (originId && ids.has(originId)) return true;
  return false;
}

function shouldRefreshPage(pageTitle: string, detail?: JobsListRefreshDetail): boolean {
  const page = String(detail?.page || '').trim();
  const title = String(pageTitle || '').trim();
  if (!title) return false;
  if (detail?.bustMatchHistory && title === MATCH_HISTORY_PAGE_TITLE) return true;
  if (page && page === title) return true;
  if (title === '구인' && (page === '구인매칭' || page === '구인상세' || !page)) return true;
  if (
    page &&
    (title === ERRAND_SUBPAGE_OR_LIST_CONTEXT || title.includes('심부름')) &&
    (page === ERRAND_SUBPAGE_OR_LIST_CONTEXT || page.includes('심부름'))
  ) {
    return true;
  }
  return false;
}

const LIVE_SYNC_REFRESH_DEBOUNCE_MS = 400;

export function useGlobalJobsLiveSync(opts: GlobalJobsLiveSyncOpts): void {
  const { pageTitle, menuListRefresh, onRemoveIds, onRefresh, enabled = true } = opts;
  const onRefreshRef = useRef(onRefresh);
  const onRemoveIdsRef = useRef(onRemoveIds);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingRefreshRef = useRef<{
    bustLiveCache?: boolean;
    bustMatchHistory?: boolean;
  } | null>(null);
  onRefreshRef.current = onRefresh;
  onRemoveIdsRef.current = onRemoveIds;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const scheduleRefresh = (next?: {
      bustLiveCache?: boolean;
      bustMatchHistory?: boolean;
    }) => {
      if (!onRefreshRef.current) return;
      const prev = pendingRefreshRef.current || {};
      pendingRefreshRef.current = {
        bustLiveCache: prev.bustLiveCache === true || next?.bustLiveCache === true,
        bustMatchHistory:
          prev.bustMatchHistory === true || next?.bustMatchHistory === true,
      };
      if (debounceTimerRef.current != null) return;
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        const payload = pendingRefreshRef.current;
        pendingRefreshRef.current = null;
        if (payload) onRefreshRef.current?.(payload);
      }, LIVE_SYNC_REFRESH_DEBOUNCE_MS);
    };

    const applyRemoval = (detail: {
      jobId?: string;
      originId?: string;
      menuKey?: string;
      reason?: string;
      preserveOriginId?: string;
    }) => {
      const reason = String(detail.reason || '');
      const isMatchCancel = /match[-.]cancel/i.test(reason);
      const preserveOrigin = String(detail.preserveOriginId || '').trim();
      const ids = [detail.jobId, ...(isMatchCancel ? [] : [detail.originId])]
        .map((x) => String(x || '').trim())
        .filter(Boolean)
        .filter((id) => !preserveOrigin || id !== preserveOrigin);
      if (!ids.length) return;
      for (const id of ids) markJobDeletedLocally(id);
      onRemoveIdsRef.current?.(ids);
      /** 다른 메뉴 삭제 이벤트는 로컬 행 제거만 — full GET 은 해당 menuKey 만 */
      if (!menuKeyTouchesPage(detail.menuKey, pageTitle)) return;
      scheduleRefresh({ bustLiveCache: true, bustMatchHistory: true });
    };

    const onRemoved = (e: Event) => {
      applyRemoval((e as CustomEvent).detail || {});
    };

    const onRefreshEvt = (e: Event) => {
      const detail = (e as CustomEvent<JobsListRefreshDetail>).detail;
      if (!shouldRefreshPage(pageTitle, detail)) return;
      scheduleRefresh({
        bustLiveCache: detail?.bustLiveCache === true || detail?.bustMatchHistory === true,
        bustMatchHistory: detail?.bustMatchHistory === true,
      });
    };

    window.addEventListener('ilkkun_job_removed', onRemoved);
    window.addEventListener('ilkkun_jobs_list_refresh', onRefreshEvt as EventListener);

    const unsubMenuRefresh = menuListRefresh
      ? menuListRefresh.subscribeListRefresh((detail) => {
          if (!shouldRefreshPage(pageTitle, detail)) return;
          scheduleRefresh({
            bustLiveCache: detail?.bustLiveCache === true || detail?.bustMatchHistory === true,
            bustMatchHistory: detail?.bustMatchHistory === true,
          });
        })
      : () => {};

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(JOBS_LIST_REFRESH_BC);
        bc.onmessage = (ev: MessageEvent) => {
          const detail = ev?.data as JobsListRefreshDetail | undefined;
          if (!shouldRefreshPage(pageTitle, detail)) return;
          scheduleRefresh({
            bustLiveCache: detail?.bustLiveCache === true || detail?.bustMatchHistory === true,
            bustMatchHistory: detail?.bustMatchHistory === true,
          });
        };
      }
    } catch {
      /* ignore */
    }

    return () => {
      if (debounceTimerRef.current != null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingRefreshRef.current = null;
      window.removeEventListener('ilkkun_job_removed', onRemoved);
      window.removeEventListener('ilkkun_jobs_list_refresh', onRefreshEvt as EventListener);
      unsubMenuRefresh();
      try {
        bc?.close();
      } catch {
        /* ignore */
      }
    };
  }, [pageTitle, enabled, menuListRefresh]);
}

/** setItems updater — id·matchOriginId 동시 제거 */
export function filterRowsByRemovedJobIds<T extends Record<string, unknown>>(
  rows: T[],
  ids: string[],
): T[] {
  const set = new Set(ids.map((x) => String(x || '').trim()).filter(Boolean));
  if (!set.size) return rows;
  return rows.filter((row) => !rowTouchesRemovedIds(row, set));
}
