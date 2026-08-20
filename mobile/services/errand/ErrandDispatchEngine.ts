/**
 * 심부름 서버 배차 도메인 — API·DB 스키마 참고용.
 *
 * 배민식: 등록 시 PostGIS 엔진 → offer wave(SSE/FCM) → 모바일은 GPS·제안 UI·수락/거절만.
 * - GPS: `POST /api/errand/driver/location`
 * - 활성 제안: `GET /api/errand/dispatch/offer/active`
 * - 거절: `POST /api/errand/dispatch/offer/reject`
 * - 수락: `POST /api/errand/dispatch/accept` (활성 offer 필수) 후 MH 금액 협상
 */
export const ERRAND_DISPATCH_DOMAIN = 'errandDispatch';

export interface DriverLocationReportBody {
  lat: number;
  lng: number;
  isOnline?: boolean;
  headingDeg?: number;
  speedMps?: number;
  accuracyM?: number;
  deviceId?: string;
  appVersion?: string;
}

export interface DispatchCandidateView {
  driverLoginId: string;
  stage: 1 | 2 | 3;
  source: 'nearby_online' | 'route_proximity' | 'destination_link';
  distanceM: number | null;
  score: number;
}

export interface DispatchAcceptBody {
  listingId: string;
}
