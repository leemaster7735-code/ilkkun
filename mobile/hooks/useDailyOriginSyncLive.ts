import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { subscribeDailyMhSyncDirect } from '../services/daily/dailyMhSyncEvents';

export function useDailyOriginSyncLive<T>(
  applyPendingFromQueue: (rows: T[]) => T[],
  setPostings: Dispatch<SetStateAction<T[]>>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    return subscribeDailyMhSyncDirect(() => {
      setPostings((prev) => applyPendingFromQueue(prev));
    });
  }, [applyPendingFromQueue, setPostings, enabled]);
}
