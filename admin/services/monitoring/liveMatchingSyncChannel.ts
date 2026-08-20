import type { MockUser } from '../../components/admin/types';
import { ADMIN_API_BC_STALE_MS } from '../admin/adminApiPollInterval';

/** 메인 관리자 창 ↔ 실시간매칭(개인/기업) 분리 창 동기화 */
export const LIVE_MATCHING_BROADCAST_CHANNEL = 'ilkkun-admin-live-matching-v1';

export const LIVE_MATCHING_BC_STALE_MS = ADMIN_API_BC_STALE_MS;

export type LiveMatchingBroadcastMessage =
  | {
      type: 'snapshot';
      workers: MockUser[];
      employers: MockUser[];
      error?: string | null;
    }
  | { type: 'requestSnapshot' }
  | { type: 'requestDataRefresh' };
