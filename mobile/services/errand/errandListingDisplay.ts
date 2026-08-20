/**
 * 심부름 카드/모달 공용 표시 헬퍼.
 *
 * SubPageView(목록 카드) · ErrandMatchingModal(심부름상세 페이지) 가 *동일한* 데이터
 * 가공 규칙을 쓰도록 한 곳에 모아 두었습니다. 화면별로 따로 if/else 를 두지 말고,
 * 여기 함수만 호출해서 「출발/도착 두 줄」「심부름일정」「심부름마감일」「직선거리」
 * 「상호명·접수번호」를 만드세요.
 */

import { formatListingReceivedKorean } from './errandPlatform';
import { isErrandMatchHistoryRow, isErrandOriginListingRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** 카드 출발지 한 줄 — 도로명/상세 우선, 폴백으로 요약 address */
export function getErrandDepartureDisplay(item: any): string {
  const x = [item?.errandDepartureRoad, item?.errandDepartureDetail]
    .filter(Boolean)
    .join(' ')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (x) return x;
  const addr = String(item?.address || '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = addr.match(/^출발\s+(.+?)\s*→\s*도착\s+(.+)$/);
  if (m) return m[1].trim();
  return addr.trim() || '—';
}

/** 카드 도착지 한 줄 */
export function getErrandDestinationDisplay(item: any): string {
  const x = [item?.errandDestinationRoad, item?.errandDestinationDetail]
    .filter(Boolean)
    .join(' ')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (x) return x;
  const addr = String(item?.address || '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = addr.match(/^출발\s+(.+?)\s*→\s*도착\s+(.+)$/);
  if (m) return m[2].trim();
  return '—';
}

/** 카드·상세 — 도로명 필드에서 `[12345]` 접두·본문 우편번호 제거 */
function stripZoneFromRoad(road: string): string {
  return String(road || '')
    .replace(/^\[\d{4,5}\]\s*/, '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 전용 zonecode 필드가 없을 때 도로명 `[12345]` 접두에서 추출 */
function extractZonecodeFromRoad(road: string): string {
  const m = String(road || '').match(/^\[(\d{4,5})\]/);
  return m ? m[1] : '';
}

function resolveErrandEndpointZonecode(explicit: unknown, rawRoad: string): string {
  const z = String(explicit ?? '').trim();
  if (z) return z;
  return extractZonecodeFromRoad(rawRoad);
}

export type ErrandEndpointAddressLines = {
  /** 5자리 우편번호 — 등록 폼 1줄과 동일, 별도 표시 */
  zonecode: string;
  /** 도로명·지번 */
  line1: string;
  /** 상세 주소 */
  line2: string;
};

/** 목록 시/군 필터 — 출발·도착 주소를 합쳐 substring 매칭 */
export function resolveErrandListingAddress(item: Record<string, unknown>): string {
  const dep = getErrandDepartureDisplay(item);
  const dest = getErrandDestinationDisplay(item);
  return [dep, dest]
    .filter((s) => s && s !== '—')
    .join(' ')
    .trim();
}

/** 출발지: 1줄 우편번호 · 2줄 도로명 · 3줄 상세 */
export function getErrandDepartureLines(item: any): ErrandEndpointAddressLines {
  const rawRoad = String(item?.errandDepartureRoad || '').trim();
  const zonecode = resolveErrandEndpointZonecode(item?.errandDepartureZonecode, rawRoad);
  const road = stripZoneFromRoad(rawRoad);
  const detail = String(item?.errandDepartureDetail || '').trim();
  if (road || detail || zonecode) {
    return {
      zonecode,
      line1: road || detail || '—',
      line2: road && detail ? detail : '',
    };
  }
  const full = stripZoneFromRoad(getErrandDepartureDisplay(item));
  if (full && full !== '—') return { zonecode: '', line1: full, line2: '' };
  return { zonecode: '', line1: '—', line2: '' };
}

export function getErrandDestinationLines(item: any): ErrandEndpointAddressLines {
  const rawRoad = String(item?.errandDestinationRoad || '').trim();
  const zonecode = resolveErrandEndpointZonecode(item?.errandDestinationZonecode, rawRoad);
  const road = stripZoneFromRoad(rawRoad);
  const detail = String(item?.errandDestinationDetail || '').trim();
  if (road || detail || zonecode) {
    return {
      zonecode,
      line1: road || detail || '—',
      line2: road && detail ? detail : '',
    };
  }
  const full = stripZoneFromRoad(getErrandDestinationDisplay(item));
  if (full && full !== '—') return { zonecode: '', line1: full, line2: '' };
  return { zonecode: '', line1: '—', line2: '' };
}

/**
 * 모달·지도용 출발지 한 줄 — 카드와 *동일한* 규칙(`getErrandDepartureDisplay`,
 * 도로명+상세 → `address`("출발 X → 도착 Y") 폴백)으로 해석하되, 없으면 빈 문자열.
 *  - origin(원글) 이 주어지면 행에 없을 때 원글 값으로 채웁니다(진행내역 매칭 행 호환).
 *  - 지도는 출발·도착 두 줄이 모두 있어야 렌더되므로 미해석 시 '' 를 반환해야 합니다.
 */
export function getErrandDepartureLineForMap(item: any, origin?: any | null): string {
  const a = getErrandDepartureDisplay(item);
  if (a && a !== '—') return a;
  if (origin) {
    const b = getErrandDepartureDisplay(origin);
    if (b && b !== '—') return b;
  }
  return '';
}

/** 모달·지도용 도착지 한 줄 — 카드와 동일 규칙, 미해석 시 ''(지도 게이팅용). */
export function getErrandDestinationLineForMap(item: any, origin?: any | null): string {
  const a = getErrandDestinationDisplay(item);
  if (a && a !== '—') return a;
  if (origin) {
    const b = getErrandDestinationDisplay(origin);
    if (b && b !== '—') return b;
  }
  return '';
}

/**
 * 심부름 의뢰 본문 — 등록 폼은 내용을 `message`/`comment` 양쪽에 저장합니다.
 * 레거시·외부 유입 데이터 호환으로 추가 필드도 폴백하고, 원글 병합도 지원합니다.
 */
export function getErrandBodyContent(item: any, origin?: any | null): string {
  const pick = (o: any): string => {
    if (!o || typeof o !== 'object') return '';
    return String(
      o.comment ||
        o.message ||
        o.errandContent ||
        o.errandDetail ||
        o.description ||
        o.body ||
        '',
    ).trim();
  };
  const fromFields = pick(item) || pick(origin) || '';
  if (fromFields) return fromFields;
  /**
   * 일부 저장·슬림 캐시는 본문을 title 에만 남기고 comment/message 가 빈 문자열.
   * 웹 SW·오프라인 캐시 폴백 시 「내용 —」만 보이던 문제를 앱과 동일하게 보정.
   * (제목 박스와 동일 문구가 될 수 있으나, 빈 본문보다 등록 당시 입력을 우선)
   */
  const titleFallback = String(
    item?.errandTitle || item?.title || origin?.errandTitle || origin?.title || '',
  ).trim();
  return titleFallback;
}

/** 심부름 등록 저장용 authorAccountType — 회원번호 prefix·폼 값 우선 */
export function resolveErrandAuthorAccountType(
  jobData: Record<string, unknown> | null | undefined,
  userRoleIsEmployer: boolean,
): 'personal' | 'corporate' {
  const fromForm = String(jobData?.authorAccountType || '').trim().toLowerCase();
  if (fromForm === 'personal' || fromForm === 'worker' || fromForm === 'individual') return 'personal';
  if (
    fromForm === 'corporate' ||
    fromForm === 'company' ||
    fromForm === 'enterprise' ||
    fromForm.includes('employ')
  ) {
    return 'corporate';
  }
  const mid = String(
    jobData?.memberNo ||
      jobData?.authorMemberNo ||
      jobData?.personalMemberNo ||
      jobData?.employerMemberNo ||
      '',
  )
    .trim()
    .toUpperCase();
  if (mid.startsWith('IL-')) return 'personal';
  if (mid.startsWith('UN-')) return 'corporate';
  return userRoleIsEmployer ? 'corporate' : 'personal';
}

/**
 * 심부름 카드 상단 표시명 — 「글 제목(errandTitle/title)」 만 사용합니다.
 *
 *   ⚠ 과거(~2026-04)에는 기업회원이 등록한 글이면 상호명(`registrantDisplayName`)을
 *     섞어 보여줬으나, 데이터 enrich 가 *type=posting* 만 먼저 도착하고
 *     *authorAccountType* 가 뒤늦게 채워지는 시점차로 「상호명 → 제목」 깜빡임이 발생.
 *     2026-05 부로 어떤 상황에서도 상호명을 반환하지 않도록 단일 출력으로 통일했습니다.
 *
 *   ⓘ 필드가 모두 비어 있으면 「심부름」 폴백 — 상호명을 절대 반환하지 않습니다.
 */
export function getErrandListTitle(item: any): string {
  return String(item?.errandTitle || item?.title || '').trim() || ERRAND_CATEGORY_CANONICAL;
}

/** 기업회원이 등록한 심부름인지 — 원글·MH(등록자 스냅샷) 모두 판정 */
export function isEnterpriseErrandListing(item: any): boolean {
  if (!item || typeof item !== 'object') return false;
  /**
   * ⚠️ 심부름은 개인회원·기업회원 모두 `type: 'posting'` 으로 저장됩니다.
   *    `type === 'posting'` 으로는 판정하지 않습니다.
   *    회원번호 prefix(IL-/UN-)가 authorAccountType 보다 우선 — enrich 지연·오저장 보정.
   *    MH 행은 신청자 memberNo 가 덮일 수 있어 등록자 스냅샷 필드를 우선한다.
   */
  const memberRaw = String(
    item?.matchOriginAuthorMemberNo ||
      item?.authorMemberNo ||
      item?.memberNo ||
      item?.personalMemberNo ||
      item?.enterpriseMemberNo ||
      item?.employerMemberNo ||
      '',
  )
    .trim()
    .toUpperCase();
  if (memberRaw.startsWith('IL-')) return false;
  if (memberRaw.startsWith('UN-')) return true;
  const aat = String(
    item?.matchOriginAuthorAccountType || item?.authorAccountType || '',
  ).toUpperCase();
  if (aat) {
    if (aat === 'PERSONAL' || aat === 'WORKER' || aat === 'INDIVIDUAL') return false;
    if (
      aat === 'CORPORATE' ||
      aat === 'COMPANY' ||
      aat === 'ENTERPRISE' ||
      aat.includes('EMPLOY')
    ) {
      return true;
    }
  }
  return false;
}

export function getEnterpriseErrandReceiptNo(item: any): string {
  const raw = String(
    item?.listingReceiptNo || item?.matchListingReceiptNo || '',
  ).trim();
  return raw || '—';
}

/** 목록·상세 카드 — 기업은 상호명, 개인은 성명 (등록자 표시 SSOT) */
export function getErrandRegistrantDisplayName(item: any): string {
  if (!item || typeof item !== 'object') return '';
  const enterprise = isEnterpriseErrandListing(item);
  if (enterprise) {
    return String(
      item.storeName ||
        item.businessName ||
        item.tradeName ||
        item.companyName ||
        item.authorStoreName ||
        item.registrantStoreName ||
        item.authorName ||
        item.name ||
        item.matchOriginAuthorName ||
        '',
    ).trim();
  }
  return String(
    item.name ||
      item.authorName ||
      item.registrantName ||
      item.userName ||
      item.matchOriginAuthorName ||
      item.matchRequesterName ||
      '',
  ).trim();
}

export type ErrandEndpointCoords = { lat: number; lng: number };

/** 저장된 출발/도착 좌표 — 유효할 때만 반환(지도 핀용). 없으면 null → 주소 geocode/폴백 */
export function readErrandEndpointCoords(
  row: unknown,
  which: 'departure' | 'destination',
): ErrandEndpointCoords | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const latKeys =
    which === 'departure'
      ? ['errandDepartureLat', 'dep_lat', 'depLat', 'departureLat', 'latitude']
      : ['errandDestinationLat', 'dest_lat', 'destLat', 'destinationLat'];
  const lngKeys =
    which === 'departure'
      ? ['errandDepartureLng', 'dep_lng', 'depLng', 'departureLng', 'longitude']
      : ['errandDestinationLng', 'dest_lng', 'destLng', 'destinationLng'];
  const pick = (keys: string[]): number => {
    for (const k of keys) {
      if (r[k] === undefined || r[k] === null || r[k] === '') continue;
      const n = Number(r[k]);
      if (Number.isFinite(n)) return n;
    }
    return NaN;
  };
  const lat = pick(latKeys);
  const lng = pick(lngKeys);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

export function getEnterpriseErrandReceivedAtLabel(item: any): string | null {
  const ms = Number(item?.listingReceivedAt || 0);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return formatListingReceivedKorean(ms);
}

function formatErrandAmPmTimeLine(item: any, prefix: 'errandTask' | 'errandListingDeadline'): string {
  const dateKey = prefix === 'errandTask' ? 'errandTaskStartDate' : 'errandListingDeadlineDate';
  const endKey = prefix === 'errandTask' ? 'errandTaskEndDate' : '';
  const s = String(item?.[dateKey] || '').trim();
  const e = endKey ? String(item?.[endKey] || '').trim() : '';
  let datePart = '';
  if (prefix === 'errandTask' && s && e && s !== e) datePart = `${s} ~ ${e}`;
  else if (s) datePart = s;
  else if (e) datePart = e;

  const apKey =
    prefix === 'errandTask' ? 'errandTaskTimeAmPm' : 'errandListingDeadlineTimeAmPm';
  const hhKey =
    prefix === 'errandTask' ? 'errandTaskTimeHour' : 'errandListingDeadlineTimeHour';
  const mmKey =
    prefix === 'errandTask' ? 'errandTaskTimeMinute' : 'errandListingDeadlineTimeMinute';
  const ap = String(item?.[apKey] || '').trim();
  const hhRaw = String(item?.[hhKey] ?? '').trim();
  const mmRaw = String(item?.[mmKey] ?? '').trim();
  const hh = /^\d{1,2}$/.test(hhRaw) ? hhRaw.padStart(2, '0') : '';
  const mm = /^\d{1,2}$/.test(mmRaw) ? mmRaw.padStart(2, '0') : '';
  const hasTime =
    (ap === '오전' || ap === '오후') && /^\d{2}$/.test(hh) && /^\d{2}$/.test(mm);
  const timePart = hasTime ? `${ap} ${hh}시 ${mm}분` : '';

  if (datePart && timePart) return `${datePart} · ${timePart}`;
  if (datePart) return datePart;
  if (timePart) return timePart;
  return '';
}

/** 수행일(기간) + 희망 시각 한 줄 — 카드의 「심부름일정」 박스 */
export function formatErrandTaskDateTimeLine(item: any): string {
  return formatErrandAmPmTimeLine(item, 'errandTask');
}

/** 목록 마감일 + 시각 한 줄 — 카드의 「심부름마감일」 박스 (협상 errandDeadlineAt 과 별개) */
export function formatErrandListingDeadlineLine(item: any): string {
  const fromFields = formatErrandAmPmTimeLine(item, 'errandListingDeadline');
  if (fromFields) return fromFields;
  const ms = Number(item?.errandListingDeadlineAt || 0);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

/** 출발·도착 좌표가 있으면 직선 거리 라벨 (카드 좌측 컬럼) */
export function getErrandStraightLineLabel(item: any): string | null {
  const dLat = Number(item?.errandDepartureLat);
  const dLng = Number(item?.errandDepartureLng);
  const aLat = Number(item?.errandDestinationLat);
  const aLng = Number(item?.errandDestinationLng);
  if (![dLat, dLng, aLat, aLng].every((n) => Number.isFinite(n))) return null;
  const km = haversineKm(dLat, dLng, aLat, aLng);
  if (km < 0.1) return `직선 약 ${Math.round(km * 1000)}m`;
  if (km < 10) return `직선 약 ${km.toFixed(1)}km`;
  return `직선 약 ${Math.round(km)}km`;
}

/** 카드 좌측 글리프 톤 — 진행내역(매칭 행) 은 신청자 톤 */
export function getErrandGlyphVariant(item: any): 'poster' | 'applicant' {
  return isErrandMatchHistoryRow(item) ? 'applicant' : 'poster';
}

/** 카드 푸터: 현재 합의/등록자 제시 금액(원) — 콤마 포함, 없으면 '—' */
export function getErrandCardPosterAmountDisplay(item: any): string {
  const digits = String(
    item?.errandCurrentOfferDigits ||
      item?.errandPriceDigits ||
      item?.payAmount ||
      '',
  ).replace(/\D/g, '');
  if (!digits) return '—';
  try {
    return Number(digits).toLocaleString('ko-KR');
  } catch {
    return digits;
  }
}

const ERRAND_MERGE_PREFER_ORIGIN_KEYS = [
  'errandDepartureRoad',
  'errandDepartureDetail',
  'errandDepartureZonecode',
  'errandDestinationRoad',
  'errandDestinationDetail',
  'errandDestinationZonecode',
  'errandDepartureLat',
  'errandDepartureLng',
  'errandDestinationLat',
  'errandDestinationLng',
  'errandPriceDigits',
  'title',
  'message',
  'comment',
  'name',
  'errandTaskAt',
  'errandTaskDate',
  'listingReceiptNo',
  'listingReceivedAt',
  'storeName',
  'businessName',
  'tradeName',
  'memberNo',
  'authorMemberNo',
  'authorAccountType',
] as const;

function hasMeaningfulMergeValue(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (typeof v === 'number') return Number.isFinite(v) && v !== 0;
  return true;
}

const ERRAND_LIST_ORIGIN_LOCAL_KEYS = [
  ...ERRAND_MERGE_PREFER_ORIGIN_KEYS,
  'errandTaskStartDate',
  'errandTaskEndDate',
  'errandTaskTimeAmPm',
  'errandTaskTimeHour',
  'errandTaskTimeMinute',
  'errandReservation',
] as const;

/** 등록 직후 서버 GET 이 주소·일정 필드를 비워 보낼 때 로컬 prev 필드 유지 */
export function mergeErrandListOriginWithLocalPrev(
  prev: Record<string, unknown>,
  server: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...server };
  for (const key of ERRAND_LIST_ORIGIN_LOCAL_KEYS) {
    const sv = server[key];
    const pv = prev[key];
    if (hasMeaningfulMergeValue(sv)) {
      merged[key] = sv;
    } else if (hasMeaningfulMergeValue(pv)) {
      merged[key] = pv;
    }
  }
  merged._localUpdatedAt = Math.max(
    Number(prev._localUpdatedAt || 0),
    Number(server._localUpdatedAt || 0),
  );
  return merged;
}

/** 진행내역 매칭 행에 원글 필드를 합쳐 목록·악수 카드와 동일 UI로 쓸 때 사용 */
export function mergeErrandOriginIntoMatchRow(row: any, origin: any | null | undefined): any {
  if (!row) return row;
  if (!origin || typeof origin !== 'object') return row;
  const merged = { ...origin, ...row };
  for (const key of ERRAND_MERGE_PREFER_ORIGIN_KEYS) {
    const ov = (origin as Record<string, unknown>)[key];
    const rv = (row as Record<string, unknown>)[key];
    if (hasMeaningfulMergeValue(ov) && !hasMeaningfulMergeValue(rv)) {
      (merged as Record<string, unknown>)[key] = ov;
    }
  }
  if (!hasMeaningfulMergeValue((merged as any).payAmount)) {
    const posterDigits = String((origin as any).errandPriceDigits || '').replace(/\D/g, '');
    if (posterDigits) {
      (merged as any).payAmount = Number(posterDigits).toLocaleString('ko-KR');
    }
  }
  (merged as any).payType = '제시';
  (merged as any).employmentType = ERRAND_CATEGORY_CANONICAL;
  return merged;
}

/** 등록 시 「즉시가능」 체크(`errandReservation`) 여부 */
export function isErrandImmediateAvailable(item: any): boolean {
  const v = item?.errandReservation;
  return v === true || v === 'true' || v === 1 || v === '1';
}

/** 12시간제(h12)+오전/오후 → 24시간제 — 등록 폼과 동일 */
function toH24FromAmPm(h12: number, ampm: string): number | null {
  const ap = String(ampm || '').trim();
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) return null;
  if (ap === '오전' || /^am$/i.test(ap)) return h12 === 12 ? 0 : h12;
  if (ap === '오후' || /^pm$/i.test(ap)) return h12 === 12 ? 12 : h12 + 12;
  return null;
}

/**
 * 심부름 「시작일 + 시작 시각」 Date.
 * - 날짜: errandTaskStartDate (없으면 EndDate)
 * - 시각: 오전/오후·시·분 (등록 폼과 동일 규칙)
 * - 시각이 없으면 시작일 23:59:59 — 당일 종료 시에만 목록 제외
 */
export function getErrandTaskStartDateTime(item: any): Date | null {
  if (!item || typeof item !== 'object') return null;
  const startIso =
    normalizeErrandTaskDateIso(String(item.errandTaskStartDate || '').trim()) ||
    normalizeErrandTaskDateIso(String(item.errandTaskEndDate || '').trim());
  if (!startIso) return null;
  const [y, mo, d] = startIso.split('-').map(Number);
  const ap = String(item.errandTaskTimeAmPm || '').trim();
  const h12 = parseInt(String(item.errandTaskTimeHour ?? '').replace(/\D/g, ''), 10);
  const mi = parseInt(String(item.errandTaskTimeMinute ?? '').replace(/\D/g, ''), 10);
  const h24 = toH24FromAmPm(h12, ap);
  if (h24 != null && Number.isFinite(mi) && mi >= 0 && mi <= 59) {
    return new Date(y, mo - 1, d, h24, mi, 0, 0);
  }
  /** 시각 없음 → 시작일 하루가 끝난 뒤 만료 */
  return new Date(y, mo - 1, d, 23, 59, 59, 999);
}

/** `2026-07-17` · ISO 앞 10자 · 슬래시 날짜 */
function normalizeErrandTaskDateIso(raw: string): string | null {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoHead = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (isoHead) return isoHead[1];
  const slash = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(s);
  if (slash) {
    const [, y, mo, d] = slash;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return null;
}

/**
 * 심부름시작일·심부름시간이 현재보다 지났으면 true — 목록에서만 숨김(DB 유지).
 *
 * - 시작일·시각이 없으면 만료로 보지 않음(즉시가능-only 포함).
 * - 시작 시각이 있으면 「즉시가능」 체크와 무관하게 일정 기준 만료.
 */
export function isErrandScheduleExpired(item: any, now?: Date): boolean {
  if (!item || typeof item !== 'object') return false;
  const taskAt = getErrandTaskStartDateTime(item);
  if (!taskAt || !Number.isFinite(taskAt.getTime())) return false;
  const ref = now instanceof Date ? now : new Date();
  return ref.getTime() >= taskAt.getTime();
}
