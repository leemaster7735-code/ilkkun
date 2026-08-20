/** 모바일 `jobsListRefresh.ts` 와 동일 이벤트·BC 채널 */
export const ADMIN_JOBS_LIST_REFRESH_EVENT = 'ilkkun_jobs_list_refresh';
export const ADMIN_JOBS_LIST_REFRESH_BC = 'ilkkun_jobs_list_refresh_v1';

export function dispatchAdminJobsListRefresh(): void {
  if (typeof window === 'undefined') return;
  const detail = { at: Date.now() };
  try {
    window.dispatchEvent(
      new CustomEvent(ADMIN_JOBS_LIST_REFRESH_EVENT, { detail }),
    );
  } catch {
    /* ignore */
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(ADMIN_JOBS_LIST_REFRESH_BC);
      bc.postMessage(detail);
      bc.close();
    }
  } catch {
    /* ignore */
  }
}

/** SSE·다른 탭 BC·로컬 notify — jobsRepo 파생 UI 갱신용 */
export function subscribeAdminJobsListRefresh(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onWin = () => handler();
  window.addEventListener(ADMIN_JOBS_LIST_REFRESH_EVENT, onWin);
  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(ADMIN_JOBS_LIST_REFRESH_BC);
      bc.onmessage = () => handler();
    }
  } catch {
    /* ignore */
  }
  return () => {
    window.removeEventListener(ADMIN_JOBS_LIST_REFRESH_EVENT, onWin);
    try {
      bc?.close();
    } catch {
      /* ignore */
    }
  };
}
