/**
 * 맛대맛 배달 상세 — 플랫폼 `LogisticsDualRouteMap` 래퍼.
 * 심부름 지도 컴포넌트를 import 하지 않는다.
 */
import React from 'react';
import LogisticsDualRouteMap, {
  type LogisticsDualRouteMapLatLng,
} from '../common/map/LogisticsDualRouteMap';

export type MatdaematDeliveryRouteMapProps = {
  origin: LogisticsDualRouteMapLatLng;
  destination: LogisticsDualRouteMapLatLng;
  originLabel?: string;
  destinationLabel?: string;
  uiRouteCoordinates?: unknown;
  height?: string;
  className?: string;
};

const MatdaematDeliveryRouteMap: React.FC<MatdaematDeliveryRouteMapProps> = (props) => (
  <LogisticsDualRouteMap accent="personal" mapInteractive {...props} />
);

export default MatdaematDeliveryRouteMap;
