import { getItemId } from '../../components/mobile/utils/itemHelpers';
/**
 * 구직 메뉴 등록 주소 / 회원 가입 주소 — 지도·매칭상세 공통.
 */

import {
  memberSignupAddressFromProfile,
  memberSignupAddressFromUserInfo,
  memberSignupGeoFromProfile,
  fetchMemberSignupAddress,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
  type MemberSignupGeo,
} from './gujikProfileAccess';

export {
  memberSignupAddressFromProfile,
  memberSignupAddressFromUserInfo,
  memberSignupGeoFromProfile,
  fetchMemberSignupAddress,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
  type MemberSignupGeo,
};

/** 구직 상세 — 등록자(출발지) 가입 주소·좌표 */
export function fetchGujikDetailRegistrantAddressBundle(
  authorLoginId: string,
): Promise<MemberSignupAddressBundle> {
  return fetchMemberSignupAddressBundle(authorLoginId);
}

/** 구직 상세 — 열람 회원(도착지) 가입·사업장 주소·좌표 */
export function fetchGujikDetailViewerAddressBundle(
  viewerLoginId: string,
): Promise<MemberSignupAddressBundle> {
  return fetchMemberSignupAddressBundle(viewerLoginId);
}

/** 기업·구인 등 — 메뉴 등록 시 입력한 근무/매물 주소 (목록 API는 `address` 대신 분해 필드만 내려줌) */
export function resolveGujikListingAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  // 우선: 구인등록 시 입력한 상세 주소 (recruitWorkRoad + recruitWorkDetail)
  // 이것이 회원가입 주소(address)보다 우선되어야 함 — 기업회원은 사업장이 여러 군데일 수 있음
  const road = String((row as any).recruitWorkRoad || '').trim();
  const detail = String((row as any).recruitWorkDetail || '').trim();
  const joined = [road, detail].filter(Boolean).join(' ').trim();
  if (joined) return joined;
  // Fallback: 전체 주소 필드 (회원가입 주소 등)
  const full = String((row as any).address || '').trim();
  if (full) return full;
  return String((row as any).addressListSummary || '').trim();
}

/** 구직 등록자(개인회원) 가입 주소 — 상세 지도 출발지 SSOT */
export function resolveGujikRegistrantSignupAddress(
  row: Record<string, unknown> | null | undefined,
  opts?: {
    mySignupAddress?: string;
    isOwner?: boolean;
    /** fetchMemberSignupAddress 로 보강한 값 */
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
  /** 등록 시점 스냅샷 — 관리자 프로필 수정 후 stale 일 수 있음 */
  const fromListingSnapshot = String(
    (row as { registrantSignupAddress?: string }).registrantSignupAddress || '',
  ).trim();
  if (fromListingSnapshot) return fromListingSnapshot;
  // 구직 등록 폼에 주소란 없음 — listing.address/recruitWork* 는 지도에 사용하지 않음
  return '';
}

/** 구직등록 근무지 — recruitWork*·summary 만 (MH 신청자 address 혼입 방지) */
export function resolveGujikRecruitWorkAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  const road = String((row as any).recruitWorkRoad || '').trim();
  const detail = String((row as any).recruitWorkDetail || '').trim();
  const joined = [road, detail].filter(Boolean).join(' ').trim();
  if (joined) return joined;
  return String((row as any).addressListSummary || '').trim();
}

/** 목록·상세 카드 — 시·도 + 시·군·구 (목록 API는 `address` 대신 summary·recruitWork* 사용) */
export function formatGujikListingAddressSidoSigungu(
  row: Record<string, unknown> | null | undefined,
): string {
  const raw = String(resolveGujikListingAddress(row) || '')
    .trim()
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  if (!raw) return '';
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];

  const out: string[] = [parts[0]];
  let i = 1;
  while (i < parts.length) {
    const p = parts[i];
    out.push(p);
    if (/(시|군|구)$/.test(p)) {
      if (p.endsWith('시') && i + 1 < parts.length && /구$/.test(parts[i + 1])) {
        out.push(parts[i + 1]);
      }
      return out.join('');
    }
    i += 1;
    if (i > 8) break;
  }
  return out.join('');
}

export function jobRowHasMatchingApplicantSignals(
  row: Record<string, unknown>,
): boolean {
  return (
    Number((row as any)?.recruitCurrent ?? 0) > 0 ||
    !!String((row as any)?.matchRequesterName || '').trim() ||
    !!String((row as any)?.matchedPartner?.name || '').trim()
  );
}

export type GujikMapRouteInput = {
  item: Record<string, unknown>;
  mySignupAddress: string;
  userName?: string;
  authUserId?: string;
  isOwner: boolean;
  /** 매칭내역·목록 풀 — 원글에 주소가 없을 때 MH 행에서 보강 */
  relatedItems?: ReadonlyArray<Record<string, unknown>>;
};

function signupAddressFromMatchHistoryPool(
  item: Record<string, unknown>,
  pool?: ReadonlyArray<Record<string, unknown>>,
): string {
  if (!pool?.length) return '';
  const oid = String(getItemId(item) || '').trim();
  if (!oid) return '';
  for (const row of pool) {
    if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) continue;
    const originId = String((row as { matchOriginId?: unknown }).matchOriginId || '').trim();
    if (originId !== oid) continue;
    const addr = String(
      (row as { matchRequesterSignupAddress?: unknown }).matchRequesterSignupAddress || '',
    ).trim();
    if (addr) return addr;
  }
  return '';
}

/**
 * 구직 상세 지도 — 출발=매칭신청자 가입 주소, 도착=구직등록 주소.
 */
export function resolveGujikMapRouteEndpoints(input: GujikMapRouteInput): {
  originAddress: string;
  destinationAddress: string;
  counterpartRouteHidden: boolean;
} {
  const listingAddr =
    resolveGujikListingAddress(input.item) || '—';

  const reqUid = String(
    (input.item as any).matchRequesterUserId ||
      (input.item as any).matchedPartner?.userId ||
      '',
  ).trim();
  const reqName = String(
    (input.item as any).matchRequesterName ||
      (input.item as any).matchedPartner?.name ||
      '',
  ).trim();
  const viewerName = String(input.userName || '').trim();
  const viewerUid = String(input.authUserId || '').trim();
  const hasApplicant = jobRowHasMatchingApplicantSignals(input.item);

  let applicantAddr = String((input.item as any).matchRequesterSignupAddress || '').trim();
  if (!applicantAddr && input.relatedItems?.length) {
    applicantAddr = signupAddressFromMatchHistoryPool(input.item, input.relatedItems);
  }
  if (!applicantAddr && reqUid) {
    applicantAddr = memberSignupAddressFromProfile(reqUid);
  }
  if (
    !applicantAddr &&
    ((reqName && viewerName && reqName === viewerName) ||
      (reqUid && viewerUid && reqUid === viewerUid))
  ) {
    applicantAddr = String(input.mySignupAddress || '').trim();
  }
  if (!applicantAddr && !input.isOwner) {
    applicantAddr = String(input.mySignupAddress || '').trim();
  }

  if (input.isOwner && !hasApplicant) {
    return {
      originAddress: listingAddr,
      destinationAddress: listingAddr,
      counterpartRouteHidden: true,
    };
  }

  const origin =
    applicantAddr ||
    String(input.mySignupAddress || '').trim() ||
    '—';

  return {
    originAddress: origin,
    destinationAddress: listingAddr,
    counterpartRouteHidden: false,
  };
}
