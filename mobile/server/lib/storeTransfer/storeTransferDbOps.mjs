/** @deprecated 부동산 원글은 storeDbOps (mobile_jobs_store) 를 사용합니다. */
export {
  readStoreJobsList as readStoreTransferJobsList,
  getStoreJobById as getStoreTransferJobById,
  insertStoreJob as insertStoreTransferJob,
  updateStoreJob as updateStoreTransferJob,
  deleteStoreJob as deleteStoreTransferJob,
} from '../store/storeDbOps.mjs';
