/** REST 경로만. 베이스 URL은 `httpClient` / `getMemberAdminApiBase()` */
export const ENDPOINTS = {
  /** 구인·구직·일당·아르바이트 — Node `GET /api/guin`, `/api/guin/seekers` */
  GUIN: {
    LIST: '/guin',
    LIST_SEEKERS: '/guin/seekers',
    DETAIL: (id: string) => `/guin/${id}`,
    CREATE: '/guin',
    PATCH: (id: string) => `/guin/${id}`,
    DELETE: (id: string) => `/guin/${id}`,
  },
  /** 상품판매(폐업제품 category, 레거시 상품경매 별칭 호환) */
  AUCTION: {
    LIST: '/auction',
    DETAIL: (id: string) => `/auction/${id}`,
    CREATE: '/auction',
    PATCH: (id: string) => `/auction/${id}`,
    DELETE: (id: string) => `/auction/${id}`,
  },
  /** 심부름 */
  ERRAND: {
    LIST: '/errand',
    DETAIL: (id: string) => `/errand/${id}`,
    CREATE: '/errand',
    PATCH: (id: string) => `/errand/${id}`,
    DELETE: (id: string) => `/errand/${id}`,
  },
  /** 아르바이트 */
  ALBA: {
    LIST: '/alba',
    DETAIL: (id: string) => `/alba/${id}`,
    CREATE: '/alba',
    PATCH: (id: string) => `/alba/${id}`,
    DELETE: (id: string) => `/alba/${id}`,
  },
  /** 일당 */
  DAILY_WAGE: {
    LIST: '/daily',
    DETAIL: (id: string) => `/daily/${id}`,
    CREATE: '/daily',
    PATCH: (id: string) => `/daily/${id}`,
    DELETE: (id: string) => `/daily/${id}`,
  },
  /** 부동산 */
  STORE_TRANSFER: {
    LIST: '/store-transfer',
    DETAIL: (id: string) => `/store-transfer/${id}`,
    CREATE: '/store-transfer',
    PATCH: (id: string) => `/store-transfer/${id}`,
    DELETE: (id: string) => `/store-transfer/${id}`,
  },
  /** 매칭내역 전체 */
  MATCH_JOBS: {
    LIST: '/jobs/matches',
    DETAIL: (id: string) => `/jobs/matches/${id}`,
  },
  /**
   * 레거시 `/jobs` — 구버전·폴백. 신규는 GUIN/AUCTION/ERRAND/MATCH_JOBS 사용.
   */
  JOBS: {
    LIST: '/jobs',
    DETAIL: (id: string) => `/jobs/${id}`,
    CREATE: '/jobs',
  },
  USERS: {
    ME: '/users/me',
    UPDATE: '/users/update',
    DOCUMENTS: '/users/documents',
  },
  MATCHES: {
    LIST: '/matches',
    UPDATE_STATUS: (id: string) => `/matches/${id}/status`,
    LIVE: '/matches/live',
  },
  STATS: {
    DASHBOARD: '/stats/dashboard',
  },
  NOTIFICATIONS: {
    LIST: '/notifications',
    READ: (id: string) => `/notifications/${id}/read`,
  },
};
