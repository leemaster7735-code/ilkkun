import { createDailyMatchHttp } from './dailyMatchHttp.mjs';

export function createDailyMatchRouter(deps) {
  return createDailyMatchHttp(deps);
}
