import type { MemberSignupGeo } from './albaProfileAccess';
import {
  memberSignupAddressFromProfile,
  resolveAlbaListingAddress,
  resolveAlbaRecruitWorkAddress,
} from './albaListingAddresses';
import {
  listingEndpointReady,
  listingHasMenuRegistrationAddress,
  listingMapVisible,
  parseListingGeo,
  pickGeocodableAddress,
  pickGeo,
} from '../map/recruitListingMapShared';
import {
  resolveRecruitMhApplicantSnapshot,
  resolveRecruitOriginListingSnapshot,
} from './albaMhRows';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

export type AlbaMatchDetailMapRouteInput = {
  mhRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null | undefined;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  mySignupAddress?: string;
  authUserId?: string;
  isOwner: boolean;
  isApplicant: boolean;
  /** fetchMemberSignupAddressBundle 으로 보강된 신청자 가입 주소 */
  applicantSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 으로 보강된 신청자 profile.geo */
  applicantSignupGeo?: MemberSignupGeo;
};

/**
 * 아르바이트 매칭 상세 지도 SSOT 계산 — 출발=신청자 가입 주소, 도착=아르바이트 등록 근무지.
 */
export function resolveAlbaMatchDetailMapRouteEndpoints(
  input: AlbaMatchDetailMapRouteInput,
): { originAddress: string; destinationAddress: string } {
  if (!input.mhRow || typeof input.mhRow !== 'object') {
    return { originAddress: '', destinationAddress: '' };
  }
  const mh = resolveRecruitMhApplicantSnapshot(input.mhRow, input.allItems);
  const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
  const listingSnap = resolveRecruitOriginListingSnapshot(mh, origin);

  const destinationAddress =
    pickGeocodableAddress(
      resolveAlbaRecruitWorkAddress(origin),
      resolveAlbaRecruitWorkAddress(listingSnap),
      resolveAlbaListingAddress(origin),
      resolveAlbaListingAddress(listingSnap),
    ) || '';

  const reqUid = pickStr(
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

export type AlbaMatchDetailMapPropsInput = AlbaMatchDetailMapRouteInput;

export type AlbaMatchDetailMapProps = {
  workplaceAddress: string;
  originAddress: string;
  workplaceCoords?: MemberSignupGeo;
  originCoords?: MemberSignupGeo;
  routeLineHidden: boolean;
  showMap: boolean;
};

/**
 * 아르바이트 매칭 상세 지도 props SSOT — 컴포넌트는 반환값만 사용.
 */
export function buildAlbaMatchDetailMapProps(
  input: AlbaMatchDetailMapPropsInput,
): AlbaMatchDetailMapProps {
  const route = resolveAlbaMatchDetailMapRouteEndpoints(input);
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
}

function resolveAlbaRegistrantSignupAddress(
  row: Record<string, unknown> | null | undefined,
  opts?: {
    mySignupAddress?: string;
    isOwner?: boolean;
    fetchedSignupAddress?: string;
  },
): string {
  if (!row) return '';
  const fetched = String(opts?.fetchedSignupAddress || '').trim();
  if (fetched) return fetched;
  const authorUid = String(
    (row as { authorUserId?: string; userId?: string }).authorUserId ||
      (row as { userId?: string }).userId ||
      '',
  ).trim();
  if (authorUid) {
    const cached = memberSignupAddressFromProfile(authorUid);
    if (cached) return cached;
  }
  if (opts?.isOwner) {
    const mine = String(opts?.mySignupAddress || '').trim();
    if (mine) return mine;
  }
  const fromListingSnapshot = String(
    (row as { registrantSignupAddress?: string }).registrantSignupAddress || '',
  ).trim();
  if (fromListingSnapshot) return fromListingSnapshot;
  return pickGeocodableAddress(String((row as { address?: string }).address || '').trim()) || '';
}

export type AlbaListingDetailMapPropsInput = {
  item: Record<string, unknown>;
  mySignupAddress?: string;
  isOwner: boolean;
  registrantSignupAddress?: string;
  registrantSignupGeo?: MemberSignupGeo;
};

/**
 * 아르바이트 상세 지도 SSOT — 일당과 동일 규칙.
 */
export function buildAlbaListingDetailMapProps(
  input: AlbaListingDetailMapPropsInput,
): AlbaMatchDetailMapProps {
  const hasRegAddr = listingHasMenuRegistrationAddress(input.item);

  if (hasRegAddr) {
    const addr =
      pickGeocodableAddress(
        resolveAlbaRecruitWorkAddress(input.item),
        resolveAlbaListingAddress(input.item),
      ) || '';
    const geo = pickGeo(parseListingGeo(input.item));
    return {
      workplaceAddress: addr,
      workplaceCoords: geo,
      originAddress: addr,
      originCoords: geo,
      routeLineHidden: true,
      showMap: listingMapVisible(addr, geo),
    };
  }

  const signupAddr =
    pickGeocodableAddress(
      input.registrantSignupAddress,
      resolveAlbaRegistrantSignupAddress(input.item, {
        mySignupAddress: input.mySignupAddress,
        isOwner: input.isOwner,
        fetchedSignupAddress: input.registrantSignupAddress,
      }),
    ) || '';
  const signupGeo = pickGeo(input.registrantSignupGeo);

  return {
    workplaceAddress: signupAddr,
    workplaceCoords: signupGeo,
    originAddress: signupAddr,
    originCoords: signupGeo,
    routeLineHidden: true,
    showMap: listingMapVisible(signupAddr, signupGeo),
  };
}
