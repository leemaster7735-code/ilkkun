import type { MemberSignupGeo } from './dailyProfileAccess';
import {
  memberSignupAddressFromProfile,
  resolveDailyListingAddress,
  resolveDailyRecruitWorkAddress,
} from './dailyListingAddresses';
import {
  listingEndpointReady,
  listingHasMenuRegistrationAddress,
  listingMapVisible,
  parseListingGeo,
  pickGeocodableAddress,
  pickGeo,
} from '../map/recruitListingMapShared';
import {
  resolveDailyMhApplicantSnapshot,
  resolveDailyOriginListingSnapshot,
} from './dailyMhRows';

function pickRecruitMhStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

export type DailyMatchDetailMapRouteInput = {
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
 * 일당매칭 상세 지도 SSOT — 출발=신청자 가입 주소, 도착=일당등록 근무지.
 */
export function resolveDailyMatchDetailMapRouteEndpoints(
  input: DailyMatchDetailMapRouteInput,
): { originAddress: string; destinationAddress: string } {
  if (!input.mhRow || typeof input.mhRow !== 'object') {
    return { originAddress: '', destinationAddress: '' };
  }
  const mh = resolveDailyMhApplicantSnapshot(input.mhRow, input.allItems);
  const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
  const listingSnap = resolveDailyOriginListingSnapshot(mh, origin);

  const destinationAddress =
    pickGeocodableAddress(
      resolveDailyRecruitWorkAddress(origin),
      resolveDailyRecruitWorkAddress(listingSnap),
      origin ? resolveDailyListingAddress(origin) : '',
      resolveDailyListingAddress(listingSnap),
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

export type DailyMatchDetailMapPropsInput = DailyMatchDetailMapRouteInput;

export type DailyMatchDetailMapProps = {
  workplaceAddress: string;
  originAddress: string;
  workplaceCoords?: MemberSignupGeo;
  originCoords?: MemberSignupGeo;
  routeLineHidden: boolean;
  showMap: boolean;
};

/**
 * 일당매칭 상세 지도 렌더 SSOT — 컴포넌트에서 반환값만 사용.
 */
export function buildDailyMatchDetailMapProps(
  input: DailyMatchDetailMapPropsInput,
): DailyMatchDetailMapProps {
  const route = resolveDailyMatchDetailMapRouteEndpoints(input);
  const workplaceAddress = route.destinationAddress;
  const originAddress = route.originAddress;

  const origin = input.originRow && typeof input.originRow === 'object' ? input.originRow : null;
  const mh = input.mhRow && typeof input.mhRow === 'object' ? input.mhRow : null;
  const listingSnap = mh ? resolveDailyOriginListingSnapshot(mh, origin) : origin;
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

function resolveDailyRegistrantSignupAddress(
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

export type DailyListingDetailMapPropsInput = {
  item: Record<string, unknown>;
  mySignupAddress?: string;
  isOwner: boolean;
  /** fetchMemberSignupAddressBundle 로 보강한 등록자 가입 주소 */
  registrantSignupAddress?: string;
  /** fetchMemberSignupAddressBundle 로 보강한 등록자 profile.geo */
  registrantSignupGeo?: MemberSignupGeo;
};

/**
 * 일당 상세 지도 SSOT —
 * 등록 폼에 주소 필드가 있으면 등록 주소=출발·도착(단일 핀).
 * 없으면(seeker) 등록자 가입 주소=출발·도착.
 */
export function buildDailyListingDetailMapProps(
  input: DailyListingDetailMapPropsInput,
): DailyMatchDetailMapProps {
  const hasRegAddr = listingHasMenuRegistrationAddress(input.item);

  if (hasRegAddr) {
    const addr =
      pickGeocodableAddress(
        resolveDailyRecruitWorkAddress(input.item),
        resolveDailyListingAddress(input.item),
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
      resolveDailyRegistrantSignupAddress(input.item, {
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
