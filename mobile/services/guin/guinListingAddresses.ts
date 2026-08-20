/**
 * 구인·구직 등 메뉴 등록 주소 / 회원 가입 주소 — 지도·관리자 API 공통.
 */

import {
  memberSignupAddressFromProfile,
  memberSignupAddressFromUserInfo,
  fetchMemberSignupAddress,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
} from './guinProfileAccess';

export {
  memberSignupAddressFromProfile,
  memberSignupAddressFromUserInfo,
  fetchMemberSignupAddress,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
};
export type { MemberSignupGeo } from './guinProfileAccess';

/** @deprecated fetchMemberSignupAddress 사용 */
export async function fetchViewerSignupAddress(loginId: string): Promise<string> {
  return fetchMemberSignupAddress(loginId);
}
/** 구인등록 근무지 — recruitWork*·summary 만 (MH 신청자 address 혼입 방지) */
export function resolveGuinRecruitWorkAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  const road = String((row as any).recruitWorkRoad || '').trim();
  const detail = String((row as any).recruitWorkDetail || '').trim();
  const joined = [road, detail].filter(Boolean).join(' ').trim();
  if (joined) return joined;
  return String((row as any).addressListSummary || '').trim();
}

/** 기업·구인 등 — 메뉴 등록 시 입력한 근무/매물 주소 (목록 API는 `address` 대신 분해 필드만 내려줌) */
export function resolveGuinListingAddress(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return '';
  const work = resolveGuinRecruitWorkAddress(row);
  if (work) return work;
  // Fallback: 원글 전체 주소 (구인등록 시 단일 address 필드만 있는 레거시)
  const full = String((row as any).address || '').trim();
  if (full) return full;
  return '';
}

/** 목록·상세 카드 — 시·도 + 시·군·구 (목록 API는 `address` 대신 summary·recruitWork* 사용) */
export function formatGuinListingAddressSidoSigungu(
  row: Record<string, unknown> | null | undefined,
): string {
  const raw = String(resolveGuinListingAddress(row) || '')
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

import { getItemId } from '../../components/mobile/utils/itemHelpers';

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
    const addr = String((row as { matchRequesterSignupAddress?: unknown }).matchRequesterSignupAddress || '').trim();
    if (addr) return addr;
  }
  return '';
}

export type GuinMapRouteInput = {
  item: Record<string, unknown>;
  mySignupAddress: string;
  userName?: string;
  authUserId?: string;
  isOwner: boolean;
  /** 매칭내역·목록 풀 — 원글에 주소가 없을 때 MH 행에서 보강 */
  relatedItems?: ReadonlyArray<Record<string, unknown>>;
};

/**
 * 구인 상세 지도 — 출발=매칭신청자(개인 가입 주소), 도착=등록자(메뉴 등록 주소, 기업은 가입주소 X).
 */
export function resolveGuinMapRouteEndpoints(input: GuinMapRouteInput): {
  originAddress: string;
  destinationAddress: string;
  counterpartRouteHidden: boolean;
} {
  const listingAddr =
    resolveGuinListingAddress(input.item) || '—';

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
    // 구인 상세: 기업회원이 본인의 등록글을 볼 때는 회원가입 주소 대신 구인등록 시 입력한 근무지 주소를 표시
    // (기업회원은 사업장이 여러 군데일 수 있어서 구인등록 주소를 사용해야 함)
    return {
      originAddress: listingAddr,
      destinationAddress: listingAddr,
      counterpartRouteHidden: true, // 도착지와 출발지가 같으므로 경로 숨김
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
