import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { subscribeGuinMhSyncDirect } from '../services/guin/guinMhSyncEvents';

export function useGuinOriginSyncLive<T>(
  applyPendingFromQueue: (rows: T[]) => T[],
  setPostings: Dispatch<SetStateAction<T[]>>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    return subscribeGuinMhSyncDirect(() => {
      setPostings((prev) => applyPendingFromQueue(prev));
    });
  }, [applyPendingFromQueue, setPostings, enabled]);
}
