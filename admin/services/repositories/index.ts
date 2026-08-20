import { jobsRealRepo } from './jobsRepo';
import { notificationsRealRepo } from './notificationsRepo';
import { statsRealRepo } from './statsRepo';
import { chatRealRepo } from './chatRepo';
import { jobsMockRepo, matchesMockRepo, usersMockRepo, notificationsMockRepo, statsMockRepo, chatMockRepo } from '../mock/mockRepos';

/**
 * ✅ 안정성: 기존 코드는 `|| true` 때문에 항상 Mock만 사용되는 버그가 있었습니다.
 * - 기본값은 'false'(실데이터). Mock이 필요하면 VITE_USE_MOCK=true 로 명시
 */
const resolvedUseMock =
  (import.meta as any)?.env?.VITE_USE_MOCK ??
  (import.meta as any)?.env?.USE_MOCK ??
  (process as any)?.env?.USE_MOCK;

const USE_MOCK = String(resolvedUseMock ?? 'false') === 'true';

export const jobsRepo = USE_MOCK ? jobsMockRepo : jobsRealRepo;
// NOTE: 현재 ZIP에는 matches/users 실서버 repo 구현이 없어서 mock 유지
export const matchesRepo = matchesMockRepo;
export const usersRepo = usersMockRepo;
export const notificationsRepo = USE_MOCK ? notificationsMockRepo : notificationsRealRepo;
export const statsRepo = USE_MOCK ? statsMockRepo : statsRealRepo;
export const chatRepo = USE_MOCK ? chatMockRepo : chatRealRepo;
