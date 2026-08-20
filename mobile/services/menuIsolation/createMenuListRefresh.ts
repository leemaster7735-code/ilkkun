/**
 * 메뉴별 목록 갱신 신호 — BroadcastChannel·CustomEvent 이름이 메뉴마다 분리.
 */
export type MenuListRefreshDetail = {
  page?: string;
  at?: number;
  skipSameTabRefetch?: boolean;
  bustLiveCache?: boolean;
  bustMatchHistory?: boolean;
};

export type MenuListRefreshOptions = {
  immediate?: boolean;
  skipSameTabRefetch?: boolean;
  bustLiveCache?: boolean;
  bustMatchHistory?: boolean;
};

export type MenuListRefreshApi = {
  EVENT_NAME: string;
  BC_NAME: string;
  notifyListRefresh: (page?: string, opts?: MenuListRefreshOptions) => void;
  safeNotifyListRefresh: (page?: string, opts?: MenuListRefreshOptions) => void;
  subscribeListRefresh: (handler: (detail: MenuListRefreshDetail) => void) => () => void;
};

export function createMenuListRefresh(menuId: string, defaultPage: string): MenuListRefreshApi {
  const EVENT_NAME = `ilkkun_${menuId}_list_refresh_v1`;
  const BC_NAME = `ilkkun_${menuId}_list_refresh_bc_v1`;
  const REFRESH_DEBOUNCE_MS = 280;
  let refreshDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  const refreshDebounceQueue: (MenuListRefreshOptions & { page?: string })[] = [];

  function dispatch(page?: string, opts?: MenuListRefreshOptions): void {
    if (typeof window === 'undefined') return;
    const detail: MenuListRefreshDetail = {
      page: page ? String(page).trim() : defaultPage,
      at: Date.now(),
      skipSameTabRefetch: opts?.skipSameTabRefetch === true,
      bustLiveCache: opts?.bustLiveCache === true,
      bustMatchHistory: opts?.bustMatchHistory === true,
    };
    try {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
    } catch {
      /* ignore */
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(BC_NAME);
        bc.postMessage(detail);
        bc.close();
      }
    } catch {
      /* ignore */
    }
  }

  function schedule(page?: string, opts?: MenuListRefreshOptions): void {
    if (typeof window === 'undefined') {
      dispatch(page, opts);
      return;
    }
    refreshDebounceQueue.push({ page, ...opts });
    if (refreshDebounceTimer != null) clearTimeout(refreshDebounceTimer);
    refreshDebounceTimer = setTimeout(() => {
      refreshDebounceTimer = null;
      const batch = [...refreshDebounceQueue];
      refreshDebounceQueue.length = 0;
      if (batch.length === 0) {
        dispatch(defaultPage);
        return;
      }
      const merged = batch.reduce(
        (acc, item) => ({
          page: item.page ?? acc.page,
          bustLiveCache: acc.bustLiveCache || item.bustLiveCache === true,
          bustMatchHistory: acc.bustMatchHistory || item.bustMatchHistory === true,
          skipSameTabRefetch:
            acc.skipSameTabRefetch && item.skipSameTabRefetch !== false,
        }),
        {
          page: undefined as string | undefined,
          bustLiveCache: false,
          bustMatchHistory: false,
          skipSameTabRefetch: true,
        },
      );
      dispatch(merged.page ?? defaultPage, merged);
    }, REFRESH_DEBOUNCE_MS);
  }

  function notifyListRefresh(page?: string, opts?: MenuListRefreshOptions): void {
    if (opts?.immediate) {
      dispatch(page ?? defaultPage, opts);
      return;
    }
    schedule(page ?? defaultPage, opts);
  }

  function safeNotifyListRefresh(page?: string, opts?: MenuListRefreshOptions): void {
    try {
      notifyListRefresh(page, opts);
    } catch (e) {
      console.warn(`[${menuId}ListRefresh] notify failed`, e);
    }
  }

  function subscribeListRefresh(handler: (detail: MenuListRefreshDetail) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const onWin = (ev: Event) => {
      const detail = (ev as CustomEvent<MenuListRefreshDetail>).detail || {};
      handler(detail);
    };
    window.addEventListener(EVENT_NAME, onWin);
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(BC_NAME);
        bc.onmessage = (ev) => {
          handler((ev.data || {}) as MenuListRefreshDetail);
        };
      }
    } catch {
      bc = null;
    }
    return () => {
      window.removeEventListener(EVENT_NAME, onWin);
      try {
        bc?.close();
      } catch {
        /* ignore */
      }
    };
  }

  return {
    EVENT_NAME,
    BC_NAME,
    notifyListRefresh,
    safeNotifyListRefresh,
    subscribeListRefresh,
  };
}
