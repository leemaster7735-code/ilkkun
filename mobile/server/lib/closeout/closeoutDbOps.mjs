/** @deprecated 상품판매 원글은 auctionDbOps (mobile_jobs_auction) 를 사용합니다. */
export {
  readAuctionJobsList as readCloseoutJobsList,
  getAuctionJobById as getCloseoutJobById,
  insertAuctionJob as insertCloseoutJob,
  updateAuctionJob as updateCloseoutJob,
  deleteAuctionJob as deleteCloseoutJob,
} from '../auction/auctionDbOps.mjs';
