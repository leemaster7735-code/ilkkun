import {
  subscribeGuinMhSyncDirect,
  type GuinMhSyncDetail,
} from './guinMhSyncEvents';

export type { GuinMhSyncDetail };

/** 구인 MH 동기화 이벤트 구독 */
export function subscribeGuinMhSync(
  handler: (detail: GuinMhSyncDetail) => void,
): () => void {
  return subscribeGuinMhSyncDirect(handler);
}
