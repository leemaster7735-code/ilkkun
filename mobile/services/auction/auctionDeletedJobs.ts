/** 상품경매 전용 삭제 차단 */
import { createMenuDeletedJobs } from '../menuIsolation/createMenuDeletedJobs';

const api = createMenuDeletedJobs('auction');

export const markJobDeletedLocally = api.markJobDeletedLocally;
export const unmarkJobDeletedLocally = api.unmarkJobDeletedLocally;
export const isJobDeletedLocally = api.isJobDeletedLocally;
export const filterOutDeletedJobs = api.filterOutDeletedJobs;
