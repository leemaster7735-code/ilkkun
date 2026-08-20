import { isGeocodableAddress } from '../map/geocodeApi';
import type { MemberSignupGeo } from './guinProfileAccess';
import {
  jobRowHasMatchingApplicantSignals,
  memberSignupAddressFromProfile,
  resolveGuinListingAddress,
  resolveGuinRecruitWorkAddress,
  resolveGuinMapRouteEndpoints,
} from './guinListingAddresses';
import {
  listingEndpointReady,
  listingMapVisible,
  parseListingGeo,
  pickGeocodableAddress,
  pickGeo,
} from '../map/recruitListingMapShared';
import {
  resolveRecruitMhApplicantSnapshot,
  resolveRecruitOriginListingSnapshot,
} from './guinMhRows';
import { measureRecruitOp } from './guinPerf';

function pickRecruitMhStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

export type GuinMatchDetailMapRouteInput = {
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
 * 구인매칭 상세 지도 SSOT — 출발=신청자 가입 주소, 도착=구인등록 근무지.
 * PC·앱 동일 규칙(등록자 화면에서 본인 가입 주소를 출발지로 쓰지 않음).
 */
export function resolveGuinMatchDetailMapRouteEndpoints(
  input: GuinMatchDetailMapRouteInput,
): { originAddress: string; destinationAddress: string } {
  return measureRecruitOp('resolveGuinMatchDetailMapRouteEndpoints', () => {
    if (!input.mhRow || typeof input.mhRow !== 'object') {
      return { originAddress: '', destinationAddress: '' };
    }
    const mh = resolveRecruitMhApplicantSnapshot(input.mhRow, input.allItems);
    const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
    const listingSnap = resolveRecruitOriginListingSnapshot(mh, origin);

    const destinationAddress =
      pickGeocodableAddress(
        resolveGuinRecruitWorkAddress(origin),
        resolveGuinRecruitWorkAddress(listingSnap),
        origin ? resolveGuinListingAddress(origin) : '',
        resolveGuinListingAddress(listingSnap),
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
  });
}

export type GuinMatchDetailMapPropsInput = GuinMatchDetailMapRouteInput;

export type GuinMatchDetailMapProps = {
  workplaceAddress: string;
  originAddress: string;
  workplaceCoords?: MemberSignupGeo;
  originCoords?: MemberSignupGeo;
  routeLineHidden: boolean;
  showMap: boolean;
};

/**
 * 구인매칭 상세 지도 렌더 SSOT — 컴포넌트에서는 반환값만 사용.
 */
export function buildGuinMatchDetailMapProps(
  input: GuinMatchDetailMapPropsInput,
): GuinMatchDetailMapProps {
  return measureRecruitOp('buildGuinMatchDetailMapProps', () => {
    const route = resolveGuinMatchDetailMapRouteEndpoints(input);
    const workplaceAddress = route.destinationAddress;
    const originAddress = route.originAddress;

    const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
    const mh = input.mhRow && typeof input.mhRow === 'object' ? input.mhRow : null;
    const listingSnap = mh ? resolveRecruitOriginListingSnapshot(mh, origin) : origin;
    const workplaceCoords = pickGeo(
      parseListingGeo(origin),
      parseListingGeo(listingSnap),
    );
    const originCoords = pickGeo(input.applicantSignupGeo);

    const workplaceReady = listingEndpointReady(workplaceAddress, workplaceCoords);
    const originReady = listingEndpointReady(originAddress, originCoords);

    return {
      workplaceAddress,
      originAddress,
      workplaceCoords,
      originCoords: originReady ? originCoords : undefined,
      routeLineHidden: !(workplaceReady && originReady),
      showMap: workplaceReady,
    };
  });
}

export type GuinListingDetailMapPropsInput = {
  item: Record<string, unknown>;
  mySignupAddress?: string;
  userName?: string;
  authUserId?: string;
  isOwner: boolean;
  relatedItems?: ReadonlyArray<Record<string, unknown>>;
  /** fetchMemberSignupAddressBundle 로 보강한 신청자 가입 주소 */
  applicantSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 로 보강한 신청자 profile.geo */
  applicantSignupGeo?: MemberSignupGeo;
};

/**
 * 구인 상세 지도 SSOT —
 * 도착지=구인등록 근무지(recruitWork*·등록 주소). 가입 주소는 도착지로 쓰지 않음.
 * 등록자(매칭 전): 근무지 단일 핀. 매칭 중: 출발=신청자 가입, 도착=근무지.
 */
export function buildGuinListingDetailMapProps(
  input: GuinListingDetailMapPropsInput,
): GuinMatchDetailMapProps {
  const destinationAddress =
    pickGeocodableAddress(
      resolveGuinRecruitWorkAddress(input.item),
      resolveGuinListingAddress(input.item),
    ) || '';
  const workplaceCoords = pickGeo(parseListingGeo(input.item));
  const hasApplicant = jobRowHasMatchingApplicantSignals(input.item);

  if (input.isOwner && !hasApplicant) {
    return {
      workplaceAddress: destinationAddress,
      workplaceCoords,
      originAddress: '',
      routeLineHidden: true,
      showMap: listingMapVisible(destinationAddress, workplaceCoords),
    };
  }

  if (hasApplicant) {
    const route = resolveGuinMapRouteEndpoints({
      item: input.item,
      mySignupAddress: String(input.mySignupAddress || ''),
      userName: input.userName,
      authUserId: input.authUserId,
      isOwner: input.isOwner,
      relatedItems: input.relatedItems,
    });
    const originAddress =
      pickGeocodableAddress(route.originAddress, input.applicantSignupAddress) || '';
    const originCoords = pickGeo(input.applicantSignupGeo);
    const originReady = listingEndpointReady(originAddress, originCoords);
    const destReady = listingEndpointReady(destinationAddress, workplaceCoords);

    return {
      workplaceAddress: destinationAddress,
      workplaceCoords,
      originAddress: originReady ? originAddress : '',
      originCoords: originReady ? originCoords : undefined,
      routeLineHidden: !(originReady && destReady),
      showMap: destReady || originReady,
    };
  }

  return {
    workplaceAddress: destinationAddress,
    workplaceCoords,
    originAddress: '',
    routeLineHidden: true,
    showMap: listingMapVisible(destinationAddress, workplaceCoords),
  };
}
