/** 관리자 SPA: API 자동 갱신·폴링 주기(ms). 모든 화면에서 동일하게 사용합니다. */
const DEFAULT_ADMIN_API_POLL_MS = 5000;
const rawPollMs = Number(import.meta.env.VITE_ADMIN_API_POLL_MS);

export const ADMIN_API_POLL_MS =
  Number.isFinite(rawPollMs) && rawPollMs >= 1000 ? Math.floor(rawPollMs) : DEFAULT_ADMIN_API_POLL_MS;

/** Broadcast 스냅샷이 이 시간 이내면 HTTP 재요청 생략(폴링 주기의 2배 권장). */
export const ADMIN_API_BC_STALE_MS = ADMIN_API_POLL_MS * 2;
