import {
  subscribeGujikMhSyncDirect,
  type GujikMhSyncDetail,
} from './gujikMhSyncEvents';

export type { GujikMhSyncDetail };

/** 구직 MH 동기화 이벤트 구독 */
export function subscribeGujikMhSync(
  handler: (detail: GujikMhSyncDetail) => void,
): () => void {
  return subscribeGujikMhSyncDirect(handler);
}
