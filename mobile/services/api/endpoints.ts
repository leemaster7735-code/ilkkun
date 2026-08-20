/** REST 경로만. 베이스 URL은 `getApiBaseUrl()` / `deployConfig` */
export const ENDPOINTS = {
  AUTH: {
    /** Node `registrationApi` — 우선 `/registrations/login`(가입·승인과 동일 upstream). 폴백: `/auth/login` */
    LOGIN: '/registrations/login',
    LOGIN_LEGACY: '/auth/login',
    SMS_SEND: '/auth/sms/send',
    SMS_VERIFY: '/auth/sms/verify',
  },
  /** 구인·구직·일당·아르바이트 — `guinRepo` 전용 */
  GUIN: {
    LIST: '/guin',
    LIST_SEEKERS: '/guin/seekers',
    DETAIL: (id: string) => `/guin/${id}`,
    CREATE: '/guin',
    PATCH: (id: string) => `/guin/${id}`,
    DELETE: (id: string) => `/guin/${id}`,
    MATCH_CONFIRM: '/guin/matches/confirm',
    MATCH_CANCEL: '/guin/matches/cancel',
    MATCH_REGISTRANT_ACK: '/guin/matches/registrant-ack',
    MATCH_APPLICANT_ACK: '/guin/matches/applicant-ack',
    MATCH_OWNER_SCHEDULE: '/guin/matches/owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/guin/matches/owner-review-confirm',
    MATCH_FINALIZE: '/guin/matches/finalize',
    /** 구인 원글 — `mobile_jobs_recruit` 격리 테이블 동기화 */
    SYNC_LISTING_RECRUIT: '/guin/sync-listing-recruit',
    PURGE_MY_RECRUIT_MATCHES: '/guin/purge-my-recruit-matches',
    PURGE_BY_LISTING_RECEIPT: '/guin/purge-by-listing-receipt',
  },
  /** 구직 — `mobile_jobs_search` 전용 (구인 `/guin/seekers` 와 분리) */
  GUJIK: {
    LIST: '/gujik',
    DETAIL: (id: string) => `/gujik/${id}`,
    CREATE: '/gujik',
    PATCH: (id: string) => `/gujik/${id}`,
    DELETE: (id: string) => `/gujik/${id}`,
    MATCH_CONFIRM: '/gujik/matches/confirm',
    MATCH_CANCEL: '/gujik/matches/cancel',
    MATCH_REGISTRANT_ACK: '/gujik/matches/registrant-ack',
    MATCH_APPLICANT_ACK: '/gujik/matches/applicant-ack',
    MATCH_OWNER_SCHEDULE: '/gujik/matches/owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/gujik/matches/owner-review-confirm',
    MATCH_FINALIZE: '/gujik/matches/finalize',
  },
  /** 상품경매(폐업제품) — `auctionRepo` 전용 */
  AUCTION: {
    LIST: '/auction',
    MATCH_LIST: '/auction/matches',
    DETAIL: (id: string) => `/auction/${id}`,
    CREATE: '/auction',
    PATCH: (id: string) => `/auction/${id}`,
    DELETE: (id: string) => `/auction/${id}`,
  },
  /** 심부름 — `errandRepo` 전용 */
  ERRAND: {
    LIST: '/errand',
    MATCH_LIST: '/errand/matches',
    MATCH_CANCEL: '/errand/matches/cancel',
    DETAIL: (id: string) => `/errand/${id}`,
    CREATE: '/errand',
    PATCH: (id: string) => `/errand/${id}`,
    DELETE: (id: string) => `/errand/${id}`,
  },
  /** 아르바이트 — `menuSegmentRepo` (PG `mobile_jobs_alba`) */
  ALBA: {
    LIST: '/alba',
    DETAIL: (id: string) => `/alba/${id}`,
    CREATE: '/alba',
    PATCH: (id: string) => `/alba/${id}`,
    DELETE: (id: string) => `/alba/${id}`,
    MATCH_CONFIRM: '/alba/matches/confirm',
    MATCH_CANCEL: '/alba/matches/cancel',
    MATCH_REGISTRANT_ACK: '/alba/matches/registrant-ack',
    MATCH_APPLICANT_ACK: '/alba/matches/applicant-ack',
    MATCH_OWNER_SCHEDULE: '/alba/matches/owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/alba/matches/owner-review-confirm',
    MATCH_FINALIZE: '/alba/matches/finalize',
  },
  /** 일당 — PG `mobile_jobs_daily` */
  DAILY_WAGE: {
    LIST: '/daily',
    DETAIL: (id: string) => `/daily/${id}`,
    CREATE: '/daily',
    PATCH: (id: string) => `/daily/${id}`,
    DELETE: (id: string) => `/daily/${id}`,
    MATCH_CONFIRM: '/daily/matches/confirm',
    MATCH_CANCEL: '/daily/matches/cancel',
    MATCH_REGISTRANT_ACK: '/daily/matches/registrant-ack',
    MATCH_APPLICANT_ACK: '/daily/matches/applicant-ack',
    MATCH_OWNER_SCHEDULE: '/daily/matches/owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/daily/matches/owner-review-confirm',
    MATCH_FINALIZE: '/daily/matches/finalize',
  },
  /** 부동산 — `menuSegmentRepo` (PG `mobile_jobs_store_transfer`) */
  STORE_TRANSFER: {
    LIST: '/store-transfer',
    MATCH_LIST: '/store-transfer/matches',
    MATCH_CONFIRM: '/store-transfer/matches/confirm',
    MATCH_CANCEL: '/store-transfer/matches/cancel',
    MATCH_COMPLETE: '/store-transfer/matches/complete',
    DETAIL: (id: string) => `/store-transfer/${id}`,
    CREATE: '/store-transfer',
    PATCH: (id: string) => `/store-transfer/${id}`,
    DELETE: (id: string) => `/store-transfer/${id}`,
  },
  /** 매칭내역·매칭 확정/취소 — `jobsRepo` 및 guin 매칭 서비스 전용 (Spring 표준: `/jobs/matches`) */
  MATCH_JOBS: {
    LIST: '/jobs/matches',
    DETAIL: (id: string) => `/jobs/matches/${id}`,
    MATCH_CONFIRM: '/jobs/matches/confirm',
    MATCH_CANCEL: '/jobs/matches/cancel',
    MATCH_REGISTRANT_ACK: '/jobs/matches/registrant-ack',
    MATCH_APPLICANT_ACK: '/jobs/matches/applicant-ack',
    MATCH_OWNER_SCHEDULE: '/jobs/matches/owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/jobs/matches/owner-review-confirm',
    MATCH_FINALIZE: '/jobs/matches/finalize',
    UPDATE_USER: (id: string) => `/jobs/matches/${id}/user`,
  },
  /** 홈 타일 배지 — DB 진행 건수 */
  HOME: {
    MENU_COUNTS: '/mobile/me/home-menu-counts',
  },
  /**
   * 레거시 `/jobs` — PC 관리자·구버전 클라이언트 호환.
   * 모바일 5대 메뉴 신규 코드는 GUIN / AUCTION / ERRAND / MATCH_JOBS 를 사용합니다.
   */
  JOBS: {
    LIST: '/jobs',
    LIST_BY_TYPE: (type: string) => `/jobs?type=${encodeURIComponent(type)}`,
    DETAIL: (id: string) => `/jobs/${id}`,
    CREATE: '/jobs',
    SYNC_LISTING_RECRUIT: '/jobs/sync-listing-recruit',
    PATCH: (id: string) => `/jobs/${id}`,
    DELETE: (id: string) => `/jobs/${id}`,
    PURGE_MY_RECRUIT_MATCHES: '/jobs/purge-my-recruit-matches',
    PURGE_BY_LISTING_RECEIPT: '/jobs/purge-by-listing-receipt',
    MATCH_CONFIRM: '/jobs/match-confirm',
    MATCH_CANCEL: '/jobs/match-cancel',
    MATCH_REGISTRANT_ACK: '/jobs/match-registrant-ack',
    MATCH_APPLICANT_ACK: '/jobs/match-applicant-ack',
    MATCH_OWNER_SCHEDULE: '/jobs/match-owner-schedule',
    MATCH_OWNER_REVIEW_CONFIRM: '/jobs/match-owner-review-confirm',
    MATCH_FINALIZE: '/jobs/match-finalize',
    UPDATE_USER: (id: string) => `/jobs/${id}/user`,
  },
  USERS: {
    LIST: '/users',
    ME: '/users/me',
    DETAIL: (id: string) => `/users/${id}`,
    SIGNUP_ADDRESS: (id: string) => `/users/${id}/signup-address`,
    CREATE: '/users',
    UPDATE: '/users/update',
    DOCUMENTS: '/users/documents',
  },
  MATCHES: {
    REQUEST: '/match/request',
    CONFIRM: '/match/confirm',
    LIST: '/matches',
    UPDATE_STATUS: (id: string) => `/matches/${id}/status`,
    LIVE: '/matches/live',
  },
  STATS: {
    DASHBOARD: '/stats/dashboard',
    /** 승인 회원 기준 시·도별 가입자 수(공개 GET) */
    SIGNUPS_BY_REGION: '/stats/signups-by-region',
    /** 가입일(profile.date) 기준 연도별 월 신규(GET ?year=) */
    SIGNUPS_BY_MONTH: '/stats/signups-by-month',
  },
  /** 모바일 상·하단 광고 — PC 관리자에서 슬롯별 저장(server: mobile-banners-top.json / bottom.json) */
  MOBILE_BANNERS: {
    LIST: '/mobile-banners',
    SAVE: '/mobile-banners',
    TOP_LIST: '/mobile-banners/top',
    TOP_SAVE: '/mobile-banners/top',
    BOTTOM_LIST: '/mobile-banners/bottom',
    BOTTOM_SAVE: '/mobile-banners/bottom',
  },
  /** 구인·구직·… 페이지 상단 가로 스트립(960×200 권장) */
  MOBILE_PAGE_BANNERS: {
    GET: '/mobile-page-banners',
    SAVE: '/mobile-page-banners',
  },
  /** 메뉴별 독립 배너 — 100% 분리. 각 메뉴 라우터에서 별도 doc_key로 저장/반환 */
  MENU_BANNERS: {
    guin: {
      TOP_LIST: '/guin/mobile-banners/top',
      TOP_SAVE: '/guin/mobile-banners/top',
      BOTTOM_LIST: '/guin/mobile-banners/bottom',
      BOTTOM_SAVE: '/guin/mobile-banners/bottom',
      PAGE_GET: '/guin/mobile-page-banners',
      PAGE_SAVE: '/guin/mobile-page-banners',
    },
    alba: {
      TOP_LIST: '/alba/mobile-banners/top',
      TOP_SAVE: '/alba/mobile-banners/top',
      BOTTOM_LIST: '/alba/mobile-banners/bottom',
      BOTTOM_SAVE: '/alba/mobile-banners/bottom',
      PAGE_GET: '/alba/mobile-page-banners',
      PAGE_SAVE: '/alba/mobile-page-banners',
    },
    'daily-wage': {
      TOP_LIST: '/daily/mobile-banners/top',
      TOP_SAVE: '/daily/mobile-banners/top',
      BOTTOM_LIST: '/daily/mobile-banners/bottom',
      BOTTOM_SAVE: '/daily/mobile-banners/bottom',
      PAGE_GET: '/daily/mobile-page-banners',
      PAGE_SAVE: '/daily/mobile-page-banners',
    },
    'store-transfer': {
      TOP_LIST: '/store-transfer/mobile-banners/top',
      TOP_SAVE: '/store-transfer/mobile-banners/top',
      BOTTOM_LIST: '/store-transfer/mobile-banners/bottom',
      BOTTOM_SAVE: '/store-transfer/mobile-banners/bottom',
      PAGE_GET: '/store-transfer/mobile-page-banners',
      PAGE_SAVE: '/store-transfer/mobile-page-banners',
    },
    auction: {
      TOP_LIST: '/auction/mobile-banners/top',
      TOP_SAVE: '/auction/mobile-banners/top',
      BOTTOM_LIST: '/auction/mobile-banners/bottom',
      BOTTOM_SAVE: '/auction/mobile-banners/bottom',
      PAGE_GET: '/auction/mobile-page-banners',
      PAGE_SAVE: '/auction/mobile-page-banners',
    },
    errand: {
      TOP_LIST: '/errand/mobile-banners/top',
      TOP_SAVE: '/errand/mobile-banners/top',
      BOTTOM_LIST: '/errand/mobile-banners/bottom',
      BOTTOM_SAVE: '/errand/mobile-banners/bottom',
      PAGE_GET: '/errand/mobile-page-banners',
      PAGE_SAVE: '/errand/mobile-page-banners',
    },
  },
  /** 페이지별 상단 텍스트 공지 — PC 관리자 공지 탭과 동일 (`mobile_config_docs` page_notices/main) */
  MOBILE_PAGE_NOTICES: {
    GET: '/mobile-page-notices',
    SAVE: '/mobile-page-notices',
  },
  /** 회원가입 검수(Express server/index.mjs). Spring 단독 배포 시 동일 API를 백엔드에 구현해야 함 */
  REGISTRATION: {
    SUBMIT: '/registrations',
    LOGIN: '/registrations/login',
    /** Node — 가입·계정찾기 UI용(실 SMS 대신 서버 OTP, 운영 시 PG로 교체) */
    PHONE_SEND: '/registrations/phone/send',
    PHONE_VERIFY: '/registrations/phone/verify',
    /** SMS 본인인증 후 계정 조회·비밀번호 재설정 (Node registrationApi) */
    RECOVERY_LOOKUP: '/registrations/recovery/lookup',
    RECOVERY_PASSWORD: '/registrations/recovery/password',
  },
  /** 모바일 커뮤니티 — PC 관리자와 동일 Node 서버(`server/data/community-posts.json`) */
  COMMUNITY: {
    LIST: '/community/posts',
    CREATE: '/community/posts',
    COMMENT: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/comments`,
    REPORT: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/report`,
    VIEW: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/view`,
    LIKE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}/like`,
    DELETE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
    FETCH: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
    UPDATE: (postId: string) => `/community/posts/${encodeURIComponent(postId)}`,
    DELETE_COMMENT: (postId: string, commentId: string) => `/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    UPDATE_COMMENT: (postId: string, commentId: string) => `/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
  },
  TRADE_CHAT: {
    SYNC: '/trade-chat/sync',
    /** Bearer — 매칭·거래 1:1 방 (t2_*) 메시지 조회 */
    ROOM: '/trade-chat/room',
  },
  /** PC 관리자·모바일 관제: 구인/구직/… 통합 지도(JSON). `ILKKUN_ADMIN_TOKEN` 설정 시 Bearer 동일 값 */
  ADMIN: {
    REALTIME_MAP_BUNDLE: '/admin/realtime-monitoring/map-bundle',
  },
};
