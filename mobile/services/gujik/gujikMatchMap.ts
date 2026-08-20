import { isGeocodableAddress } from '../map/geocodeApi';
import { normalizeAddressForGeocode } from '../map/geocodeNormalize';
import { type ListingDetailMapRenderPlan } from '../map/recruitListingMapShared';
import {
  memberSignupGeoFromProfile,
  type MemberSignupGeo,
} from './gujikProfileAccess';
import {
  memberSignupAddressFromProfile,
  resolveGujikListingAddress,
  resolveGujikRecruitWorkAddress,
  resolveGujikRegistrantSignupAddress,
} from './gujikListingAddresses';
import {
  resolveGujikMhApplicantSnapshot,
  resolveGujikOriginListingSnapshot,
} from './gujikMhRows';

function pickRecruitMhStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function pickGeocodableAddress(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s && isGeocodableAddress(s)) return s;
  }
  return '';
}

export function normalizeGujikListingMapAddress(addr: unknown): string {
  const s = String(addr ?? '').trim();
  if (!s || s === '—' || s === '미입력' || s === '주소미입') return '';
  return s;
}

function pickSignupAddress(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = normalizeGujikListingMapAddress(v);
    if (s) return s;
  }
  return '';
}

function gujikListingEndpointReady(address: string, geo?: MemberSignupGeo): boolean {
  if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) return true;
  return Boolean(normalizeGujikListingMapAddress(address));
}

function pickGeo(...candidates: (MemberSignupGeo | undefined)[]): MemberSignupGeo | undefined {
  for (const g of candidates) {
    if (g && Number.isFinite(g.lat) && Number.isFinite(g.lng)) return g;
  }
  return undefined;
}

export type GujikMatchDetailMapRouteInput = {
  mhRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null | undefined;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  mySignupAddress?: string;
  authUserId?: string;
  isOwner: boolean;
  isApplicant: boolean;
  /** fetchMemberSignupAddressBundle 으로 보강한 신청자 가입 주소 */
  applicantSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 으로 보강한 신청자 profile.geo */
  applicantSignupGeo?: MemberSignupGeo;
};

/**
 * 구직매칭 상세 지도 SSOT — 출발=신청자 가입 주소, 도착=구직등록 근무지.
 * PC·앱 동일 규칙(등록자 화면에서 본인 가입 주소를 출발지로 쓰지 않음).
 */
export function resolveGujikMatchDetailMapRouteEndpoints(
  input: GujikMatchDetailMapRouteInput,
): { originAddress: string; destinationAddress: string } {
  if (!input.mhRow || typeof input.mhRow !== 'object') {
    return { originAddress: '', destinationAddress: '' };
  }
  const mh = resolveGujikMhApplicantSnapshot(input.mhRow, input.allItems);
  const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
  const listingSnap = resolveGujikOriginListingSnapshot(mh, origin);

  const destinationAddress =
    pickGeocodableAddress(
      resolveGujikRecruitWorkAddress(origin),
      resolveGujikRecruitWorkAddress(listingSnap),
      origin ? resolveGujikListingAddress(origin) : '',
      resolveGujikListingAddress(listingSnap),
    ) || '';

  const reqUid = pickRecruitMhStr(
    (mh as any).matchRequesterUserId,
    (mh as any).matchedPartner?.userId,
    (mh as any).applicantId,
  );
  const viewerUid = String(input.authUserId || '').trim();

  const originAddress =
    pickGeocodableAddress(
      (mh as any).matchRequesterSignupAddress,
      input.applicantSignupAddress,
      reqUid ? memberSignupAddressFromProfile(reqUid) : '',
      input.isApplicant ? input.mySignupAddress : '',
      !input.isOwner && viewerUid && reqUid && viewerUid === reqUid
        ? input.mySignupAddress
        : '',
    ) || '';

  return { originAddress, destinationAddress };
}

export type GujikMatchDetailMapPropsInput = GujikMatchDetailMapRouteInput;

export type GujikMatchDetailMapProps = {
  workplaceAddress: string;
  originAddress: string;
  workplaceCoords?: MemberSignupGeo;
  originCoords?: MemberSignupGeo;
  routeLineHidden: boolean;
  showMap: boolean;
};

/**
 * 구직매칭 상세 지도 렌더 SSOT — 컴포넌트에서 반환값만 사용.
 */
export function buildGujikMatchDetailMapProps(
  input: GujikMatchDetailMapPropsInput,
): GujikMatchDetailMapProps {
  const route = resolveGujikMatchDetailMapRouteEndpoints(input);
  const workplaceAddress = route.destinationAddress;
  const originAddress = route.originAddress;

  const workplaceGeocodable = Boolean(workplaceAddress && isGeocodableAddress(workplaceAddress));
  const originGeocodable = Boolean(originAddress && isGeocodableAddress(originAddress));

  return {
    workplaceAddress,
    originAddress,
    originCoords: pickGeo(input.applicantSignupGeo),
    routeLineHidden: !(workplaceGeocodable && originGeocodable),
    showMap: workplaceGeocodable,
  };
}

export type GujikListingDetailMapPropsInput = {
  item: Record<string, unknown>;
  mySignupAddress?: string;
  userName?: string;
  authUserId?: string;
  isOwner: boolean;
  relatedItems?: ReadonlyArray<Record<string, unknown>>;
  /** fetchMemberSignupAddressBundle 로 보강한 등록자 가입 주소 */
  registrantSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 로 보강한 등록자 profile.geo */
  registrantSignupGeo?: MemberSignupGeo;
  /** fetchMemberSignupAddressBundle 로 보강한 뷰어(기업) 가입·사업장 주소 — 도착지 */
  viewerSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 로 보강한 뷰어 profile.geo */
  viewerSignupGeo?: MemberSignupGeo;
};

function gujikListingMapVisible(address: string, geo?: MemberSignupGeo): boolean {
  return gujikListingEndpointReady(address, geo);
}

/**
 * 구직 상세 지도 SSOT — 등록자 가입 주소 = 출발지.
 * - 등록자(본인 열람): 출발지 단일 핀
 * - 타 회원 열람: 출발지=등록자 가입 주소, 도착지=열람 회원 가입·사업장 주소
 */
export function buildGujikListingDetailMapProps(
  input: GujikListingDetailMapPropsInput,
): GujikMatchDetailMapProps {
  const registrantAddress =
    pickSignupAddress(
      input.registrantSignupAddress,
      resolveGujikRegistrantSignupAddress(input.item, {
        mySignupAddress: input.mySignupAddress,
        isOwner: input.isOwner,
        fetchedSignupAddress: input.registrantSignupAddress,
      }),
    ) || '';

  const registrantGeo = pickGeo(input.registrantSignupGeo);
  const originReady = gujikListingMapVisible(registrantAddress, registrantGeo);

  if (input.isOwner) {
    return {
      workplaceAddress: registrantAddress,
      workplaceCoords: registrantGeo,
      originAddress: '',
      originCoords: undefined,
      routeLineHidden: true,
      showMap: originReady,
    };
  }

  const viewerAddress =
    pickSignupAddress(
      input.viewerSignupAddress,
      input.authUserId && !input.isOwner
        ? memberSignupAddressFromProfile(String(input.authUserId))
        : '',
      String(input.mySignupAddress || '').trim(),
    ) || '';
  const viewerGeo = pickGeo(
    input.viewerSignupGeo,
    input.authUserId && !input.isOwner
      ? memberSignupGeoFromProfile(String(input.authUserId))
      : undefined,
  );
  const destReady = gujikListingMapVisible(viewerAddress, viewerGeo);

  return {
    workplaceAddress: viewerAddress,
    workplaceCoords: viewerGeo,
    originAddress: originReady ? registrantAddress : '',
    originCoords: originReady ? registrantGeo : undefined,
    routeLineHidden: !(originReady && destReady),
    showMap: originReady || destReady,
  };
}

export type GujikListingDetailMapRenderPlanInput = {
  isOwner: boolean;
  registrantAddress: string;
  registrantCoords?: MemberSignupGeo;
  viewerAddress?: string;
  viewerCoords?: MemberSignupGeo;
};

/**
 * 구직 상세 지도 핀·라벨 SSOT — 등록자=출발지, 열람 회원=도착지.
 * 등록자 주소를 도착지로 쓰지 않으며, 부분 로딩 시 출발지 핀을 우선한다.
 */
function gujikMapEndpointsSame(
  originAddress: string,
  destAddress: string,
  originCoords?: MemberSignupGeo,
  destCoords?: MemberSignupGeo,
): boolean {
  const originNorm = normalizeAddressForGeocode(originAddress);
  const destNorm = normalizeAddressForGeocode(destAddress);
  if (originNorm && destNorm && originNorm === destNorm) return true;
  if (
    originCoords &&
    destCoords &&
    Number.isFinite(originCoords.lat) &&
    Number.isFinite(originCoords.lng) &&
    Number.isFinite(destCoords.lat) &&
    Number.isFinite(destCoords.lng) &&
    Math.abs(originCoords.lat - destCoords.lat) < 1e-6 &&
    Math.abs(originCoords.lng - destCoords.lng) < 1e-6
  ) {
    return true;
  }
  return false;
}

export function buildGujikListingDetailMapRenderPlan(
  input: GujikListingDetailMapRenderPlanInput,
): ListingDetailMapRenderPlan {
  const originAddress = normalizeGujikListingMapAddress(input.registrantAddress);
  const rawViewerAddress = normalizeGujikListingMapAddress(input.viewerAddress || '');
  let destAddress = rawViewerAddress;
  let viewerCoords = input.viewerCoords;
  const endpointsSame = gujikMapEndpointsSame(
    originAddress,
    rawViewerAddress,
    input.registrantCoords,
    viewerCoords,
  );

  if (endpointsSame) {
    destAddress = '';
    viewerCoords = undefined;
  }

  const originReady = gujikListingEndpointReady(originAddress, input.registrantCoords);
  const destReady = !endpointsSame && gujikListingEndpointReady(destAddress, viewerCoords);
  const hasDistinctViewerEndpoint = Boolean(
    rawViewerAddress || input.viewerCoords,
  ) && !endpointsSame;

  if (input.isOwner) {
    if (originReady) {
      return {
        pinAddress: originAddress,
        pinCoords: input.registrantCoords,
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

  if (originReady && hasDistinctViewerEndpoint) {
    return {
      pinAddress: destAddress || rawViewerAddress,
      pinCoords: viewerCoords || input.viewerCoords,
      originAddress,
      originCoords: input.registrantCoords,
      twoPointRoute: true,
      badgeLabel: '도착지',
      showMap: true,
    };
  }

  if (originReady && destReady) {
    return {
      pinAddress: destAddress || rawViewerAddress,
      pinCoords: viewerCoords || input.viewerCoords,
      originAddress,
      originCoords: input.registrantCoords,
      twoPointRoute: true,
      badgeLabel: '도착지',
      showMap: true,
    };
  }

  if (input.isOwner && originReady) {
    return {
      pinAddress: originAddress,
      pinCoords: input.registrantCoords,
      twoPointRoute: false,
      badgeLabel: '출발지',
      showMap: true,
    };
  }

  if (!input.isOwner && destReady) {
    return {
      pinAddress: destAddress || rawViewerAddress,
      pinCoords: viewerCoords,
      twoPointRoute: false,
      badgeLabel: '도착지',
      showMap: true,
    };
  }

  if (!input.isOwner && originReady && !endpointsSame && !destReady && !hasDistinctViewerEndpoint) {
    return {
      pinAddress: originAddress,
      pinCoords: input.registrantCoords,
      twoPointRoute: false,
      badgeLabel: '출발지',
      showMap: true,
    };
  }

  if (!input.isOwner && endpointsSame && originReady) {
    return {
      pinAddress: originAddress,
      pinCoords: input.registrantCoords,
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

export type GujikDetailMapResolvedState = {
  plan: ListingDetailMapRenderPlan;
  registrantAddress: string;
  viewerAddress: string;
  registrantCoords?: MemberSignupGeo;
  viewerCoords?: MemberSignupGeo;
  mapAddressReady: boolean;
  showMapLoading: boolean;
  viewerEndpointMissing: boolean;
  /** 타 회원 2핀(출발+도착) — geo-only 도착지 포함 */
  showTwoPointMap: boolean;
  /** 주소·좌표 해석 실패 — UI는 기본 지도 + 안내 배너 */
  addressUnresolved: boolean;
};

/** 구직 상세 지도 — 주소·좌표 해석 + 렌더 계획 SSOT */
export function resolveGujikDetailMapState(input: {
  isOwner: boolean;
  open: boolean;
  hasItem: boolean;
  viewerUid: string;
  registrantFetchDone: boolean;
  viewerFetchDone: boolean;
  registrantBundle?: { address?: string; geo?: MemberSignupGeo } | null;
  viewerBundle?: { address?: string; geo?: MemberSignupGeo } | null;
  mySignupAddress?: string;
  /** listing.registrantSignupAddress — API·프로필 실패 시 출발지 스냅샷 */
  listingRegistrantSignupAddress?: string;
  mapProps: GujikMatchDetailMapProps;
}): GujikDetailMapResolvedState {
  const viewerUid = String(input.viewerUid || '').trim();
  const profileViewerAddr = viewerUid ? memberSignupAddressFromProfile(viewerUid) : '';
  const profileViewerGeo = viewerUid ? memberSignupGeoFromProfile(viewerUid) : undefined;
  const listingSnap = normalizeGujikListingMapAddress(input.listingRegistrantSignupAddress || '');

  const registrantAddress = normalizeGujikListingMapAddress(
    String(
      input.registrantBundle?.address ||
        listingSnap ||
        input.mapProps.originAddress ||
        (input.isOwner ? input.mapProps.workplaceAddress : ''),
    ).trim(),
  );

  const viewerAddress = input.isOwner
    ? ''
    : String(
        input.viewerBundle?.address ||
          input.mapProps.workplaceAddress ||
          input.mySignupAddress ||
          profileViewerAddr ||
          '',
      ).trim();

  const registrantCoords =
    input.registrantBundle?.geo ||
    input.mapProps.originCoords ||
    (input.isOwner ? input.mapProps.workplaceCoords : undefined);

  const viewerCoords = input.isOwner
    ? undefined
    : input.viewerBundle?.geo || input.mapProps.workplaceCoords || profileViewerGeo;

  const plan = buildGujikListingDetailMapRenderPlan({
    isOwner: input.isOwner,
    registrantAddress,
    registrantCoords,
    viewerAddress,
    viewerCoords,
  });

  const mapAddressReady =
    input.registrantFetchDone && (input.isOwner || input.viewerFetchDone);

  const showMapLoading = Boolean(
    input.open &&
      input.hasItem &&
      (!input.registrantFetchDone || (!input.isOwner && viewerUid && !input.viewerFetchDone)),
  );

  const viewerEndpointMissing =
    !input.isOwner &&
    input.viewerFetchDone &&
    !viewerAddress &&
    !viewerCoords;

  const showTwoPointMap = !input.isOwner && plan.twoPointRoute;
  const addressUnresolved = mapAddressReady && !plan.showMap;

  return {
    plan,
    registrantAddress,
    viewerAddress,
    registrantCoords,
    viewerCoords,
    mapAddressReady,
    showMapLoading,
    viewerEndpointMissing,
    showTwoPointMap,
    addressUnresolved,
  };
}
