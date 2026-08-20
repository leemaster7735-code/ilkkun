import {
  subscribeDailyMhSyncDirect,
  type DailyMhSyncDetail,
} from './dailyMhSyncEvents';

export type { DailyMhSyncDetail };

/** 일당 MH 동기화 이벤트 구독 */
export function subscribeDailyMhSync(
  handler: (detail: DailyMhSyncDetail) => void,
): () => void {
  return subscribeDailyMhSyncDirect(handler);
}
