/**
 * 구직 전용 도메인 타입 + 경계 어댑터.
 *
 * 목적: 구직 UI/서비스가 공통 `Job` 블롭(Record<string, unknown>) 대신 구직 전용 타입을 읽도록 하기 위한 SSOT.
 * - 데이터는 원본 1벌(mobile_jobs_recruit / mobile_jobs_match)만 유지하고, 매칭·채팅은 ID로 원글을 참조합니다.
 * - 어댑터는 무손실(raw 를 그대로 spread) 로 변환해 점진 이관 중에도 기존 필드 접근을 깨지 않습니다.
 * - 상태 문자열은 DB 공용 어휘라 값은 유지하되, 구직 로컬 enum(SEEKER_STATUS)로 재export 합니다.
 */
import { SEEKER_STATUS as SEEKER_STATUS_VALUES } from './gujikUiCanonical';

/** 구직 원글(모집 공고) — mobile_jobs_recruit(type='posting') */
export type GujikListing = Record<string, unknown> & {
  id: string;
  type?: 'posting';
  /** 식별·접수 */
  listingReceiptNo?: string;
  /** 내용 */
  name?: string;
  category?: string;
  description?: string;
  /** 주소 */
  address?: string;
  recruitWorkZonecode?: string;
  recruitWorkRoad?: string;
  recruitWorkDetail?: string;
  /** 미디어 */
  image?: string;
  storeMainPhoto?: string;
  images?: unknown;
  /** 작성자 */
  authorUserId?: string;
  userId?: string;
  authorAccountType?: string;
  /** 모집·상태 */
  status?: string;
  recruitTotal?: number;
  recruitCurrent?: number;
  /** 보수 */
  payType?: string;
  pay?: number;
  payAmount?: string | number;
  /** 광고·라이프사이클 */
  adEndDate?: string;
  createdAt?: string;
  updatedAt?: string;
  isDeleted?: boolean;
};

/** 구직 매칭내역(MH) — mobile_jobs_match(isMatchHistory=true, matchSourcePage='구직') */
export type GujikMatch = Record<string, unknown> & {
  id: string;
  isMatchHistory: true;
  /** 원글 참조(단일 소스) */
  matchOriginId: string;
  listingReceiptNo?: string;
  matchSourcePage?: string;
  /** 신청자 신원 */
  matchRequesterUserId?: string;
  matchRequesterName?: string;
  matchRequesterMemberNo?: string;
  /** 등록자(원글 작성자) 신원 스냅샷 */
  matchOriginAuthorUserId?: string;
  matchOriginAuthorName?: string;
  /** 진행 상태 */
  status?: string;
  matchRegistrantAckAt?: string;
  matchCompletedAt?: string;
  matchLost?: boolean;
  /** 슬롯 카운터(원글 스냅샷) */
  recruitTotal?: number;
  recruitCurrent?: number;
};

/** 구직 상태 어휘 — gujikUiCanonical 재export */
export const SEEKER_STATUS = SEEKER_STATUS_VALUES;

function toIdString(raw: Record<string, unknown>): string {
  return String((raw as { id?: unknown }).id ?? '').trim();
}

/** API/캐시 raw → GujikListing (무손실) */
export function gujikListingFromApi(raw: Record<string, unknown>): GujikListing {
  return {
    ...raw,
    id: toIdString(raw),
    type: 'posting',
  } as GujikListing;
}

/** GujikListing(부분) → PATCH 페이로드. id/스냅샷 파생 필드는 서버가 관리하므로 제외 */
export function gujikListingToApiPatch(
  x: Partial<GujikListing>,
): Record<string, unknown> {
  const { id: _id, type: _type, isMatchHistory: _mh, ...rest } = x as Record<string, unknown>;
  return rest;
}

/** API/캐시 raw → GujikMatch (무손실) */
export function gujikMatchFromApi(raw: Record<string, unknown>): GujikMatch {
  return {
    ...raw,
    id: toIdString(raw),
    isMatchHistory: true,
    matchOriginId: String((raw as { matchOriginId?: unknown }).matchOriginId ?? '').trim(),
  } as GujikMatch;
}

/** 매칭 원글 참조 키 — 채팅방/원글 지연로딩에 사용 (필드 복사 대신 ID 참조) */
export function gujikMatchOriginRef(match: Pick<GujikMatch, 'matchOriginId' | 'listingReceiptNo'>): {
  originId: string;
  listingReceiptNo: string;
} {
  return {
    originId: String(match.matchOriginId ?? '').trim(),
    listingReceiptNo: String(match.listingReceiptNo ?? '').trim(),
  };
}
