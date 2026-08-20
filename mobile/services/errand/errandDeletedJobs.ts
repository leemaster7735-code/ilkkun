/** 심부름 전용 — 삭제 차단 목록 */
import { createMenuDeletedJobs } from '../menuIsolation/createMenuDeletedJobs';

const api = createMenuDeletedJobs('errand');

export const markJobDeletedLocally = api.markJobDeletedLocally;
export const unmarkJobDeletedLocally = api.unmarkJobDeletedLocally;
export const isJobDeletedLocally = api.isJobDeletedLocally;
export const markListingReceiptDeletedLocally = api.markListingReceiptDeletedLocally;
export const filterOutDeletedJobs = api.filterOutDeletedJobs;
export const reconcileLocalDeleteBlocklistWithServerRows =
  api.reconcileLocalDeleteBlocklistWithServerRows;
