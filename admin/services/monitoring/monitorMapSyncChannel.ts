import type { MonitorMatchArrow, MonitorMemberPin, MonitorTradePin } from './realtimeMonitoringPayload';
import { ADMIN_API_POLL_MS } from '../admin/adminApiPollInterval';

/** 메인 관리자 창 ↔ 지도 분리 창 간 실시간 동기화 (동일 origin) */
export const MONITOR_MAP_BROADCAST_CHANNEL = 'ilkkun-admin-monitor-map-v1';

/** 분리 창·메인 공통: 서버/목록 기준 관제 데이터 자동 갱신 주기(ms) */
export const MONITOR_MAP_AUTO_SYNC_MS = ADMIN_API_POLL_MS;

export type MonitorMapBroadcastMessage =
  | {
      type: 'snapshot';
      matchArrows: MonitorMatchArrow[];
      tradePins: MonitorTradePin[];
      memberPins: MonitorMemberPin[];
      error?: string | null;
    }
  | { type: 'requestSnapshot' }
  /** 분리 창 → 메인: `loadRealtimeMonitoringPayload` 재실행 요청(자동 새로고침) */
  | { type: 'requestDataRefresh' };
