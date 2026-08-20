/**
 * Native Map PoC — ErrandProgressMapRoute / 단일 경로 좌표 해석.
 * Naver Maps JS SDK 없이 REST geocode만 폴백으로 사용한다.
 */
import type { ErrandProgressMapRoute } from '../../components/common/map/ErrandProgressMultiRouteMap';
import {
  getCoordsFromAddressOrFallback,
  normalizeAddressForGeocode,
  ERRAND_PROGRESS_ROUTE_PAIR_COLORS,
} from './mapService';
import {
  getErrandDepartureLatLng,
  getErrandDestinationLatLng,
} from '../errand/errandAiGeo';
import type { NativeErrandMapLeg } from './nativeErrandMapBridge';
import { parseUiRouteCoordinates, snapUiRouteToEndpoints } from './logisticsDualRoute';
import { getErrandLiveRoute } from '../errand/errandLiveRouteStore';
import { getErrandMapRouteListingId } from '../errand/errandOriginListingId';

export type NativeSingleRouteInput = {
  departureLine?: string;
  destinationLine?: string;
  departureCoords?: { lat: number; lng: number } | null;
  destinationCoords?: { lat: number; lng: number } | null;
  uiRouteCoordinates?: unknown;
};

function isValidCoord(c: { lat: number; lng: number } | null | undefined): c is { lat: number; lng: number } {
  if (!c) return false;
  const lat = Number(c.lat);
  const lng = Number(c.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

async function resolveEndpoint(
  line: string | undefined,
  stored: { lat: number; lng: number } | null,
): Promise<{ lat: number; lng: number } | null> {
  if (isValidCoord(stored)) return stored;
  const q = normalizeAddressForGeocode(line || '');
  if (!q) return null;
  try {
    const { coords } = await getCoordsFromAddressOrFallback(q);
    return isValidCoord(coords) ? coords : null;
  } catch {
    return null;
  }
}

export async function resolveNativeErrandMapLegFromRoute(
  route: ErrandProgressMapRoute,
  index: number,
): Promise<NativeErrandMapLeg | null> {
  const fromStored = route.job ? getErrandDepartureLatLng(route.job) : null;
  const toStored = route.job ? getErrandDestinationLatLng(route.job) : null;
  const [from, to] = await Promise.all([
    resolveEndpoint(route.departureLine, fromStored),
    resolveEndpoint(route.destinationLine, toStored),
  ]);
  if (!from || !to) return null;
  return {
    id: route.id,
    fromLat: from.lat,
    fromLng: from.lng,
    toLat: to.lat,
    toLng: to.lng,
    color: ERRAND_PROGRESS_ROUTE_PAIR_COLORS[index % ERRAND_PROGRESS_ROUTE_PAIR_COLORS.length],
    fromLabel: route.departureLine?.trim() || '출발',
    toLabel: route.destinationLine?.trim() || '도착',
    path: snapUiRouteToEndpoints(
      parseUiRouteCoordinates(
        getErrandLiveRoute(getErrandMapRouteListingId(route.job || null) || route.id)?.coordinates ??
          route.job?.uiRouteCoordinates,
      ),
      from,
      to,
    ),
  };
}

export async function resolveNativeErrandMapLegs(
  routes: ReadonlyArray<ErrandProgressMapRoute>,
): Promise<NativeErrandMapLeg[]> {
  const legs: NativeErrandMapLeg[] = [];
  for (let i = 0; i < routes.length; i++) {
    const leg = await resolveNativeErrandMapLegFromRoute(routes[i], i);
    if (leg) legs.push(leg);
  }
  return legs;
}

export async function resolveNativeErrandMapSingleLeg(
  input: NativeSingleRouteInput,
): Promise<NativeErrandMapLeg | null> {
  const [from, to] = await Promise.all([
    resolveEndpoint(input.departureLine, input.departureCoords ?? null),
    resolveEndpoint(input.destinationLine, input.destinationCoords ?? null),
  ]);
  if (!from || !to) return null;
  return {
    fromLat: from.lat,
    fromLng: from.lng,
    toLat: to.lat,
    toLng: to.lng,
    color: ERRAND_PROGRESS_ROUTE_PAIR_COLORS[0],
    fromLabel: input.departureLine?.trim() || '출발',
    toLabel: input.destinationLine?.trim() || '도착',
    path: snapUiRouteToEndpoints(parseUiRouteCoordinates(input.uiRouteCoordinates), from, to),
  };
}
