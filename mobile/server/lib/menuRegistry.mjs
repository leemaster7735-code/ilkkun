/**
 * 서비스 메뉴·도메인 API 단일 레지스트리.
 * — 신규 jobs 메뉴: `JOBS_PUBLIC_API_MENUS` 에 항목 추가 → `/api/{apiPath}` 자동 등록
 * — 신규 도메인 라우터: `DOMAIN_API_MENU_REGISTRY` + index.mjs `routerFactories` 에 키 추가
 */
import {
  MOBILE_JOB_MENU_KEYS as JOB_MENU_KEYS,
  menuTableName,
  LEGACY_MATCH_MENU_KEY,
} from './jobToMenuKey.mjs';

/** Express `app.use()` 마운트 접두사 — 기존 `/api/*` 경로 유지 */
export const API_MOUNT_PREFIX = '/api';

/**
 * 모바일 jobs 격리 DB 메뉴 키 (menu_key · `mobile_jobs_*` 테이블 접미사)
 * @type {readonly string[]}
 */
export const MOBILE_JOB_MENU_KEYS = JOB_MENU_KEYS;

/**
 * @param {string} menuKey
 * @returns {string}
 */
export function jobsMenuDbTable(menuKey) {
  return menuTableName(menuKey);
}

/**
 * 공개 REST 별칭이 있는 jobs 메뉴 (`GET/POST /api/daily` 등).
 * `apiPath` 가 URL 세그먼트이며 기존 경로와 동일해야 합니다.
 *
 * @typedef {{
 *   menuKey: string,
 *   name: string,
 *   apiPath: string,
 *   dbTable: string,
 *   menuSegment: string,
 *   wantType?: 'posting' | 'seeker',
 *   crud?: boolean,
 *   listOnly?: boolean,
 *   postRouteLabel?: string,
 *   extraListRoutes?: Array<{ subPath: string, wantType: 'posting' | 'seeker', menuSegment: string }>,
 *   extraPostRoutes?: Array<{ subPath: string, handlerKey: string, optional?: boolean }>,
 * }} JobsPublicApiMenu
 */

/** @type {JobsPublicApiMenu[]} */
export const JOBS_PUBLIC_API_MENUS = [
  {
    menuKey: 'guin',
    name: '구인',
    apiPath: 'guin',
    dbTable: jobsMenuDbTable('guin'),
    menuSegment: 'guin',
    wantType: 'posting',
    crud: true,
    extraListRoutes: [{ subPath: 'seekers', wantType: 'seeker', menuSegment: 'guin' }],
    extraPostRoutes: [
      { subPath: 'sync-listing-recruit', handlerKey: 'handlePostJobsCreateRecruit' },
      { subPath: 'purge-my-recruit-matches', handlerKey: 'purgeMyRecruitMatchesHandler' },
      { subPath: 'purge-by-listing-receipt', handlerKey: 'purgeByListingReceiptHandler', optional: true },
    ],
  },
  {
    menuKey: 'gujik',
    name: '구직',
    apiPath: 'gujik',
    dbTable: jobsMenuDbTable('gujik'),
    menuSegment: 'gujik',
    wantType: 'seeker',
    crud: true,
  },
  {
    menuKey: 'auction',
    name: '상품판매',
    apiPath: 'auction',
    dbTable: jobsMenuDbTable('auction'),
    menuSegment: 'auction',
    wantType: 'posting',
    crud: true,
  },
  {
    menuKey: 'errand',
    name: '심부름',
    apiPath: 'errand',
    dbTable: jobsMenuDbTable('errand'),
    menuSegment: 'errand',
    wantType: 'posting',
    crud: true,
  },
  {
    menuKey: 'alba',
    name: '아르바이트',
    apiPath: 'alba',
    dbTable: jobsMenuDbTable('alba'),
    menuSegment: 'alba',
    wantType: 'posting',
    crud: true,
  },
  {
    menuKey: 'daily',
    name: '일당',
    apiPath: 'daily',
    dbTable: jobsMenuDbTable('daily'),
    menuSegment: 'daily',
    wantType: 'posting',
    crud: true,
    postRouteLabel: 'POST /api/daily',
  },
  {
    menuKey: 'store',
    name: '부동산',
    apiPath: 'store-transfer',
    dbTable: jobsMenuDbTable('store'),
    menuSegment: 'storeTransfer',
    wantType: 'posting',
    crud: true,
  },
  {
    menuKey: 'gujik',
    name: '구직',
    apiPath: 'seekers',
    dbTable: jobsMenuDbTable('gujik'),
    menuSegment: 'gujik',
    wantType: 'seeker',
    listOnly: true,
  },
];

/**
 * 레거시 통합 매칭내역 API — `GET/PATCH/DELETE /api/jobs/matches/:id`
 * 신규 쓰기는 메뉴별 `*_match` 테이블. 이 엔트리는 폴백·관리자 호환용.
 */
export const MATCH_JOBS_API_MENU = {
  menuKey: LEGACY_MATCH_MENU_KEY,
  name: '매칭내역',
  apiPath: 'jobs/matches',
  dbTable: jobsMenuDbTable(LEGACY_MATCH_MENU_KEY),
  menuSegment: 'match',
};

/**
 * jobs 이외 도메인 라우터 — index.mjs 에서 `routerFactories[routerKey]` 로 마운트
 *
 * @typedef {{
 *   id: string,
 *   name: string,
 *   routerKey: string,
 *   dbTable: string | null,
 *   mountPath?: string,
 * }} DomainApiMenu
 */

/** @type {DomainApiMenu[]} */
export const DOMAIN_API_MENU_REGISTRY = [
  { id: 'banner', name: '메인·페이지 광고', routerKey: 'banner', dbTable: 'mobile_ads' },
  { id: 'adInquiry', name: '광고 문의', routerKey: 'adInquiry', dbTable: 'mobile_ad_inquiries' },
  { id: 'pageNotice', name: '페이지 공지', routerKey: 'pageNotice', dbTable: 'mobile_config_docs' },
  { id: 'community', name: '커뮤니티', routerKey: 'community', dbTable: 'community_posts' },
  { id: 'tradeChat', name: '거래 채팅', routerKey: 'tradeChat', dbTable: 'trade_chat_rooms' },
  { id: 'auth', name: '인증·로그인', routerKey: 'auth', dbTable: null },
  { id: 'config', name: '원격 설정', routerKey: 'config', dbTable: 'mobile_config_docs' },
  { id: 'registration', name: '회원가입', routerKey: 'registration', dbTable: 'registration_docs' },
  { id: 'push', name: 'FCM 푸시 토큰', routerKey: 'push', dbTable: 'member_push_tokens' },
  {
    id: 'errandDispatch',
    name: '심부름 배차 엔진',
    routerKey: 'errandDispatch',
    dbTable: 'errand_driver_locations',
  },
  { id: 'jobs', name: '구인·일당·심부름 등', routerKey: 'jobs', dbTable: 'mobile_jobs_*' },
  { id: 'geocode', name: '주소 지오코딩', routerKey: 'geocode', dbTable: 'address_cache' },
  { id: 'misc', name: '등록비·기타', routerKey: 'misc', dbTable: null },
];

/**
 * @param {import('express').Express} app
 * @param {Record<string, () => import('express').Router>} routerFactories
 */
export function mountDomainApiRouters(app, routerFactories) {
  for (const entry of DOMAIN_API_MENU_REGISTRY) {
    const factory = routerFactories[entry.routerKey];
    if (typeof factory !== 'function') {
      throw new Error(`[menuRegistry] router factory missing: ${entry.routerKey} (${entry.name})`);
    }
    app.use(entry.mountPath ?? API_MOUNT_PREFIX, factory());
  }
}

/**
 * @param {string} apiPath
 * @returns {JobsPublicApiMenu | undefined}
 */
export function getJobsPublicMenuByApiPath(apiPath) {
  return JOBS_PUBLIC_API_MENUS.find((m) => m.apiPath === apiPath);
}
