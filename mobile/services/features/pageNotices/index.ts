/**
 * 페이지 상단 공지 — 외부 모듈은 가능하면 이 배럴에서만 가져가면 됩니다.
 * (실제 구현은 `services/pageNotices/pageNoticeStore` 단일 소스)
 */
export {
  syncPageNoticesFromServer,
  getPageNoticesMerged,
  getPageNoticesForPage,
  subscribePageNotices,
  type PageNoticePageKey,
  type PageNoticeItem,
} from '../../pageNotices/pageNoticeStore';

export { API_PATHS, PAGE_NOTICE_SERVER_KEYS } from '@ilkkun/api';
