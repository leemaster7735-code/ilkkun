import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { subscribeAlbaMhSyncDirect } from '../services/alba/albaMhSyncEvents';

export function useAlbaOriginSyncLive<T>(
  applyPendingFromQueue: (rows: T[]) => T[],
  setPostings: Dispatch<SetStateAction<T[]>>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    return subscribeAlbaMhSyncDirect(() => {
      setPostings((prev) => applyPendingFromQueue(prev));
    });
  }, [applyPendingFromQueue, setPostings, enabled]);
}
