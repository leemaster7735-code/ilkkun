import { isGeocodableAddress } from './geocodeApi';
import type { MemberSignupGeo } from '../profile/memberSignupAddressLine';
import { parseMemberSignupGeo } from '../profile/memberSignupAddressLine';

export function pickGeocodableAddress(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s && isGeocodableAddress(s)) return s;
  }
  return '';
}

export function pickGeo(...candidates: (MemberSignupGeo | undefined)[]): MemberSignupGeo | undefined {
  for (const g of candidates) {
    if (g && Number.isFinite(g.lat) && Number.isFinite(g.lng)) return g;
  }
  return undefined;
}

/** listing row에 저장된 좌표 — detail API·등록 payload */
export function parseListingGeo(
  row: Record<string, unknown> | null | undefined,
): MemberSignupGeo | undefined {
  if (!row || typeof row !== 'object') return undefined;
  const fromGeo = parseMemberSignupGeo(row);
  if (fromGeo) return fromGeo;
  const rwGeo = (row as { recruitWorkGeo?: unknown }).recruitWorkGeo;
  if (rwGeo && typeof rwGeo === 'object') {
    const parsed = parseMemberSignupGeo({ geo: rwGeo });
    if (parsed) return parsed;
  }
  const lat = Number((row as { latitude?: unknown }).latitude ?? (row as { lat?: unknown }).lat);
  const lng = Number(
    (row as { longitude?: unknown }).longitude ?? (row as { lng?: unknown }).lng,
  );
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return undefined;
}

export function listingMapVisible(address: string, geo?: MemberSignupGeo): boolean {
  if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) return true;
  const s = String(address || '').trim();
  if (!s || !isGeocodableAddress(s)) return false;
  if (s === '—' || s === '미입력' || s === '주소미입') return false;
  return true;
}

export function listingEndpointReady(address: string, geo?: MemberSignupGeo): boolean {
  return listingMapVisible(address, geo);
}

/** 일당·아르바이트 — 등록 폼에 주소 입력 필드(recruitWork*)가 있는 글 */
export function listingHasMenuRegistrationAddress(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const road = String((row as { recruitWorkRoad?: unknown }).recruitWorkRoad || '').trim();
  const detail = String((row as { recruitWorkDetail?: unknown }).recruitWorkDetail || '').trim();
  if (road || detail) return true;
  const type = String((row as { type?: unknown }).type || '').trim();
  if (type === 'seeker') return false;
  if (type === 'posting') return true;
  return false;
}

function normalizeListingMapAddress(addr: unknown): string {
  const s = String(addr ?? '').trim();
  if (!s || s === '—' || s === '미입력' || s === '주소미입') return '';
  return s;
}

export type ListingDetailMapPinLabel = '출발지' | '도착지' | '근무지';

/** JobLocationMap 에 넘길 상세 지도 렌더 계획 — 출발/도착 SSOT */
export type ListingDetailMapRenderPlan = {
  pinAddress: string;
  pinCoords?: MemberSignupGeo;
  originAddress?: string;
  originCoords?: MemberSignupGeo;
  twoPointRoute: boolean;
  badgeLabel: ListingDetailMapPinLabel;
  showMap: boolean;
};

/**
 * 채용 상세 지도 SSOT — 등록자·열람자 역할에 따라 출발/도착 핀·라벨을 한곳에서 결정.
 * - 등록자(본인): 가입/근무지 단일 핀 (출발지 또는 근무지)
 * - 타 회원 열람: 출발=origin, 도착=dest (양쪽 준비 시 2핀+경로)
 */
export function buildListingDetailMapRenderPlan(input: {
  isOwner: boolean;
  originAddress: string;
  originCoords?: MemberSignupGeo;
  destAddress: string;
  destCoords?: MemberSignupGeo;
  ownerPinLabel?: ListingDetailMapPinLabel;
  destPinLabel?: ListingDetailMapPinLabel;
}): ListingDetailMapRenderPlan {
  const originAddress = normalizeListingMapAddress(input.originAddress);
  const destAddress = normalizeListingMapAddress(input.destAddress);
  const originReady = listingEndpointReady(originAddress, input.originCoords);
  const destReady = listingEndpointReady(destAddress, input.destCoords);
  const ownerLabel = input.ownerPinLabel || '출발지';
  const destLabel = input.destPinLabel || '도착지';

  if (input.isOwner) {
    if (originReady) {
      return {
        pinAddress: originAddress,
        pinCoords: input.originCoords,
        twoPointRoute: false,
        badgeLabel: ownerLabel,
        showMap: true,
      };
    }
    if (destReady) {
      return {
        pinAddress: destAddress,
        pinCoords: input.destCoords,
        twoPointRoute: false,
        badgeLabel: ownerLabel,
        showMap: true,
      };
    }
    return {
      pinAddress: '',
      twoPointRoute: false,
      badgeLabel: ownerLabel,
      showMap: false,
    };
  }

  const twoPointRoute = Boolean(originReady && destReady);

  if (twoPointRoute) {
    return {
      pinAddress: destAddress,
      pinCoords: input.destCoords,
      originAddress,
      originCoords: input.originCoords,
      twoPointRoute: true,
      badgeLabel: destLabel,
      showMap: true,
    };
  }

  if (destReady) {
    return {
      pinAddress: destAddress,
      pinCoords: input.destCoords,
      twoPointRoute: false,
      badgeLabel: destLabel,
      showMap: true,
    };
  }

  if (originReady) {
    return {
      pinAddress: originAddress,
      pinCoords: input.originCoords,
      twoPointRoute: false,
      badgeLabel: '출발지',
      showMap: true,
    };
  }

  return {
    pinAddress: '',
    twoPointRoute: false,
    badgeLabel: '출발지',
    showMap: false,
  };
}
