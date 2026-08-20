/**
 * 운영에서 수동 삭제 요청한 구인 접수번호.
 * 구인 탭 진입 시 로컬 blocklist만 적용(`purgeGuinByListingReceipt(..., { server: false })`).
 * 서버 DB 정리는 PC 관리자·등록자 본인 삭제 또는 admin purge API로 처리.
 */
export const GUIN_MAINTENANCE_PURGE_RECEIPTS = ['20260522-L3PAVL'] as const;
