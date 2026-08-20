/**
 * 심부름 트랜잭션 저장 — mobile_jobs_errand / mobile_jobs_errand_match 만.
 */
import { createMenuJobTxStorage } from '../createMenuJobTxStorage.mjs';

export const errandJobTx = createMenuJobTxStorage({
  menuKey: 'errand',
  matchMenuKey: 'errand_match',
  originTable: 'mobile_jobs_errand',
  originTableLegacy: null,
  matchTable: 'mobile_jobs_errand_match',
  matchTableLegacy: null,
});
