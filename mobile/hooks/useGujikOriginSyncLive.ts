import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { subscribeGujikMhSyncDirect } from '../services/gujik/gujikMhSyncEvents';

export function useGujikOriginSyncLive<T>(
  applyPendingFromQueue: (rows: T[]) => T[],
  setPostings: Dispatch<SetStateAction<T[]>>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    return subscribeGujikMhSyncDirect(() => {
      setPostings((prev) => applyPendingFromQueue(prev));
    });
  }, [applyPendingFromQueue, setPostings, enabled]);
}
