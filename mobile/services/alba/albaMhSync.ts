import {
  subscribeAlbaMhSyncDirect,
  type AlbaMhSyncDetail,
} from './albaMhSyncEvents';

export type { AlbaMhSyncDetail };

/** 아르바이트 MH 동기화 이벤트 구독 */
export function subscribeAlbaMhSync(
  handler: (detail: AlbaMhSyncDetail) => void,
): () => void {
  return subscribeAlbaMhSyncDirect(handler);
}
