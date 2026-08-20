/**
 * 구인·구직·일당·아르바이트 — 메뉴별 매칭 API·DB 격리 상수 (100% 분리 진입점).
 */
import { RECRUIT_DB_STATUS } from '../recruitUiCanonical.mjs';

/** @typedef {{
 *   id: 'guin'|'gujik'|'daily'|'alba'|'storeTransfer';
 *   menuKey: string;
 *   matchMenuKey: string;
 *   sourcePage: string;
 *   listPageTitle: string;
 *   apiPrefix: string;
 *   finalizeMhStatus: string;
 *   applyGuinLifecycle: boolean;
 *   narrowWantType: 'posting'|'seeker'|'_full';
 *   logTag: string;
 *   matchApplyFailMessage: string;
 * }} RecruitMenuSpec */

/** @type {RecruitMenuSpec} */
export const GUIN_MENU_SPEC = {
  id: 'guin',
  menuKey: 'guin',
  matchMenuKey: 'guin_match',
  sourcePage: '구인',
  listPageTitle: '구인',
  apiPrefix: '/api/guin',
  finalizeMhStatus: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
  applyGuinLifecycle: true,
  narrowWantType: 'posting',
  logTag: 'guinMatch',
  matchApplyFailMessage: '구인매칭 신청에 실패했습니다.',
};

/** @type {RecruitMenuSpec} */
export const GUJIK_MENU_SPEC = {
  id: 'gujik',
  menuKey: 'gujik',
  matchMenuKey: 'gujik_match',
  sourcePage: '구직',
  listPageTitle: '구직',
  apiPrefix: '/api/gujik',
  finalizeMhStatus: RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
  applyGuinLifecycle: false,
  narrowWantType: 'seeker',
  logTag: 'gujikMatch',
  matchApplyFailMessage: '구직매칭 신청에 실패했습니다.',
};

/** @type {RecruitMenuSpec} */
export const DAILY_MENU_SPEC = {
  id: 'daily',
  menuKey: 'daily',
  matchMenuKey: 'daily_match',
  sourcePage: '일당',
  listPageTitle: '일당',
  apiPrefix: '/api/daily',
  finalizeMhStatus: RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
  applyGuinLifecycle: false,
  narrowWantType: '_full',
  logTag: 'dailyMatch',
  matchApplyFailMessage: '일당매칭 신청에 실패했습니다.',
};

/** @type {RecruitMenuSpec} */
export const ALBA_MENU_SPEC = {
  id: 'alba',
  menuKey: 'alba',
  matchMenuKey: 'alba_match',
  sourcePage: '아르바이트',
  listPageTitle: '아르바이트',
  apiPrefix: '/api/alba',
  finalizeMhStatus: RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
  applyGuinLifecycle: false,
  narrowWantType: '_full',
  logTag: 'albaMatch',
  matchApplyFailMessage: '아르바이트매칭 신청에 실패했습니다.',
};

/** @type {RecruitMenuSpec} */
export const STORE_TRANSFER_MENU_SPEC = {
  id: 'store',
  menuKey: 'store',
  matchMenuKey: 'store_match',
  sourcePage: '부동산',
  listPageTitle: '부동산',
  apiPrefix: '/api/store-transfer',
  finalizeMhStatus: '매칭완료',
  applyGuinLifecycle: false,
  narrowWantType: '_full',
  logTag: 'storeTransferMatch',
  matchApplyFailMessage: '부동산 진행 신청에 실패했습니다.',
};

/** @type {RecruitMenuSpec[]} */
export const ALL_RECRUIT_MENU_SPECS = [
  GUIN_MENU_SPEC,
  GUJIK_MENU_SPEC,
  DAILY_MENU_SPEC,
  ALBA_MENU_SPEC,
  STORE_TRANSFER_MENU_SPEC,
];

const SOURCE_PAGE_ALIASES = new Map([
  ['매장 양도양수', STORE_TRANSFER_MENU_SPEC],
  ['상점임대', STORE_TRANSFER_MENU_SPEC],
  ['상가임대', STORE_TRANSFER_MENU_SPEC],
  ['점포임대', STORE_TRANSFER_MENU_SPEC],
]);

/** @param {string} sourcePage */
export function resolveRecruitMenuSpecBySourcePage(sourcePage) {
  const sp = String(sourcePage || '').trim();
  const alias = SOURCE_PAGE_ALIASES.get(sp);
  if (alias) return alias;
  const hit = ALL_RECRUIT_MENU_SPECS.find((spec) => spec.sourcePage === sp);
  return hit || GUIN_MENU_SPEC;
}
