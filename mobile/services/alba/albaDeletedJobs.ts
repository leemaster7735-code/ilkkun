/** 아르바이트 전용 — 삭제 차단 목록 */
import { createMenuDeletedJobs } from '../menuIsolation/createMenuDeletedJobs';

const api = createMenuDeletedJobs('alba');

export const markJobDeletedLocally = api.markJobDeletedLocally;
export const unmarkJobDeletedLocally = api.unmarkJobDeletedLocally;
export const isJobDeletedLocally = api.isJobDeletedLocally;
export const markListingReceiptDeletedLocally = api.markListingReceiptDeletedLocally;
export const isListingReceiptDeletedLocally = api.isListingReceiptDeletedLocally;
export const unmarkListingReceiptDeletedLocally = api.unmarkListingReceiptDeletedLocally;
export const reconcileLocalDeleteBlocklistWithServerRows =
  api.reconcileLocalDeleteBlocklistWithServerRows;
export const rowBlockedByLocalDelete = api.rowBlockedByLocalDelete;
export const filterOutDeletedJobs = api.filterOutDeletedJobs;
export const clearJobDeletedBlocklist = api.clearJobDeletedBlocklist;
