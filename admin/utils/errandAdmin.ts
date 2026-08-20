/**
 * PC 관리자 심부름 화면 — 모바일 `SubPageView`·`ErrandMatchingModal` 필드·상태와 맞춤.
 *
 * ── Job JSON 무결성 (모바일 ↔ 관리자) ──
 * - 이 모듈은 **조회·표시**만 하며 원본 행 객체를 재구성하지 않습니다.
 * - 향후 관리자에서 `PATCH /api/jobs/:id` 등을 구현할 때는 JSON merge 시 **모바일 전용·알 수 없는 키를 삭제하지 말 것**.
 *   권장: `mergeErrandJobJsonForPatch` 로 `{ ...existing, ...patch }` 얕은 병합 후 서버로 전송.
 * - Node 쪽 `ERRAND_NEGOTIATION_PATCH_KEYS` 등 화이트리스트와 정책을 맞추고, 서버 저장 시에도 기존 문서와 merge 해 unknown 키를 유지하세요.
 *
 * 모바일이 쓰는 대표 키(삭제 금지 예시):
 *   status, errandStatus, errandApplyCount, recruitCurrent, errandCompletedAt,
 *   isMatchHistory, matchOriginId, matchRequesterUserId, matchRequesterName, matchRequesterMemberNo, matchRequesterPhone, …
 *   errandDepartureLat/Lng 등 AI·거리 필드
 *
 * 수수료(registerFee / applyFee)는 별도 관리자 API·모바일 연동 작업 묶음 — 현재 PC는 주로 GET 전용.
 */

import {
  isErrandCategoryRow,
  isErrandMatchHistoryRow as isErrandMatchHistoryRowFromRules,
  ERRAND_CATEGORY_CANONICAL,
} from '@ilkkun/errand-rules';

export function isErrandCategory(row: Record<string, unknown>): boolean {
  return isErrandCategoryRow(row);
}

export function isErrandMatchHistoryRow(row: Record<string, unknown>): boolean {
  return isErrandMatchHistoryRowFromRules(row);
}

export function errandRowId(row: Record<string, unknown>): string {
  return String(row.id ?? '').trim();
}

export function errandTitleLine(row: Record<string, unknown>): string {
  const t = String((row as { errandTitle?: unknown }).errandTitle ?? row.title ?? row.topicTitle ?? '').trim();
  return t || '(제목 없음)';
}

/** 모바일 `getErrandRegistrantDisplayName` 과 동일 — 기업=상호·개인=성명 */
export function isEnterpriseErrandListing(row: Record<string, unknown>): boolean {
  const aat = String((row as { authorAccountType?: unknown }).authorAccountType || '')
    .trim()
    .toUpperCase();
  if (aat === 'EMPLOYER' || aat.includes('EMPLOY') || aat === 'CORPORATE') return true;
  if (String((row as { storeName?: unknown }).storeName || '').trim()) return true;
  if (String((row as { businessName?: unknown }).businessName || '').trim()) return true;
  if (String((row as { tradeName?: unknown }).tradeName || '').trim()) return true;
  const t = String((row as { type?: unknown }).type || '').toLowerCase();
  return t === 'employer' || t === 'enterprise' || t === 'seller';
}

export function errandRegistrantDisplayName(row: Record<string, unknown>): string {
  if (!row || typeof row !== 'object') return '';
  if (isEnterpriseErrandListing(row)) {
    return String(
      (row as { storeName?: unknown }).storeName ||
        (row as { businessName?: unknown }).businessName ||
        (row as { tradeName?: unknown }).tradeName ||
        (row as { companyName?: unknown }).companyName ||
        (row as { authorStoreName?: unknown }).authorStoreName ||
        (row as { registrantStoreName?: unknown }).registrantStoreName ||
        (row as { authorName?: unknown }).authorName ||
        row.name ||
        (row as { matchOriginAuthorName?: unknown }).matchOriginAuthorName ||
        '',
    ).trim();
  }
  return String(
    row.name ||
      (row as { authorName?: unknown }).authorName ||
      (row as { registrantName?: unknown }).registrantName ||
      (row as { userName?: unknown }).userName ||
      (row as { matchOriginAuthorName?: unknown }).matchOriginAuthorName ||
      '',
  ).trim();
}

export function errandPosterName(row: Record<string, unknown>): string {
  return errandRegistrantDisplayName(row) || '—';
}

/**
 * 심부름 원글의 작성자 loginId.
 * Node `mobile/server` 가 jobs 데이터에 함께 내려주는 별칭(`userId`·`authorUserId`·
 * `authorLoginId`·`loginId`·`createdBy`) 중 가장 먼저 매칭되는 값을 트리밍해 반환합니다.
 */
export function errandAuthorLoginId(row: Record<string, unknown>): string {
  const r = row as {
    userId?: unknown;
    authorUserId?: unknown;
    authorLoginId?: unknown;
    loginId?: unknown;
    createdBy?: unknown;
  };
  return String(r.userId ?? r.authorUserId ?? r.authorLoginId ?? r.loginId ?? r.createdBy ?? '')
    .trim();
}

/**
 * 심부름 원글에 join 된 작성자 회원번호. 서버 `enrichJobsWithMemberJoin` 이
 * `memberNo`·`authorMemberNo` 둘 다 채워줍니다. 비어있으면 빈문자열을 돌려줍니다.
 */
export function errandAuthorMemberNo(row: Record<string, unknown>): string {
  const r = row as {
    memberNo?: unknown;
    authorMemberNo?: unknown;
    sellerMemberNo?: unknown;
    employerMemberNo?: unknown;
    enterpriseMemberNo?: unknown;
    personalMemberNo?: unknown;
  };
  const v =
    r.memberNo ??
    r.authorMemberNo ??
    r.sellerMemberNo ??
    r.employerMemberNo ??
    r.enterpriseMemberNo ??
    r.personalMemberNo;
  return v != null ? String(v).trim() : '';
}

function numMs(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string') {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** 모바일 `buildErrandDetailDepartureLine` 와 동일 규칙 */
export function errandDepartureLine(row: Record<string, unknown>): string {
  const r = String((row as { errandDepartureRoad?: string }).errandDepartureRoad || '').trim();
  const d = String((row as { errandDepartureDetail?: string }).errandDepartureDetail || '').trim();
  if (r || d) return [r, d].filter(Boolean).join(' ').trim();
  const legacyR = String((row as { errandRoadAddress?: string }).errandRoadAddress || '').trim();
  const legacyD = String((row as { errandAddressDetail?: string }).errandAddressDetail || '').trim();
  if (legacyR) return [legacyR, legacyD].filter(Boolean).join(' ').trim();
  return '';
}

export function errandDestinationLine(row: Record<string, unknown>): string {
  const r = String((row as { errandDestinationRoad?: string }).errandDestinationRoad || '').trim();
  const d = String((row as { errandDestinationDetail?: string }).errandDestinationDetail || '').trim();
  return [r, d].filter(Boolean).join(' ').trim();
}

/** 레거시 `[12345]` 접두·우편번호 토큰 제거 */
export function stripErrandRoadZonecodePrefix(road: string): string {
  return String(road || '')
    .replace(/^\[\d{4,5}\]\s*/, '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 지오코딩 전용 — 도로명(행정구역 포함)만, 상세·우편번호 제외 */
export function errandDepartureGeocodeLine(row: Record<string, unknown>): string {
  const geo = stripErrandRoadZonecodePrefix(
    String((row as { errandDepartureGeocodeLine?: string }).errandDepartureGeocodeLine || ''),
  );
  if (geo) return geo;
  const r = stripErrandRoadZonecodePrefix(
    String((row as { errandDepartureRoad?: string }).errandDepartureRoad || ''),
  );
  if (r) return r;
  const legacyR = stripErrandRoadZonecodePrefix(
    String((row as { errandRoadAddress?: string }).errandRoadAddress || ''),
  );
  return legacyR;
}

export function errandDestinationGeocodeLine(row: Record<string, unknown>): string {
  const geo = stripErrandRoadZonecodePrefix(
    String((row as { errandDestinationGeocodeLine?: string }).errandDestinationGeocodeLine || ''),
  );
  if (geo) return geo;
  return stripErrandRoadZonecodePrefix(
    String((row as { errandDestinationRoad?: string }).errandDestinationRoad || ''),
  );
}

function readErrandEndpointCoords(row: Record<string, unknown>): {
  dep?: { lat: number; lng: number };
  dest?: { lat: number; lng: number };
} {
  const depLat = Number((row as { errandDepartureLat?: unknown }).errandDepartureLat);
  const depLng = Number((row as { errandDepartureLng?: unknown }).errandDepartureLng);
  const destLat = Number((row as { errandDestinationLat?: unknown }).errandDestinationLat);
  const destLng = Number((row as { errandDestinationLng?: unknown }).errandDestinationLng);
  const dep =
    Number.isFinite(depLat) && Number.isFinite(depLng) && !(depLat === 0 && depLng === 0)
      ? { lat: depLat, lng: depLng }
      : undefined;
  const dest =
    Number.isFinite(destLat) && Number.isFinite(destLng) && !(destLat === 0 && destLng === 0)
      ? { lat: destLat, lng: destLng }
      : undefined;
  return { dep, dest };
}

export { readErrandEndpointCoords as errandStoredEndpointCoords };

export function errandRouteShort(row: Record<string, unknown>, maxEach = 28): string {
  const a = errandDepartureLine(row);
  const b = errandDestinationLine(row);
  const sa = a.length > maxEach ? `${a.slice(0, maxEach)}…` : a;
  const sb = b.length > maxEach ? `${b.slice(0, maxEach)}…` : b;
  if (sa && sb) return `${sa} → ${sb}`;
  if (sa) return sa;
  if (sb) return sb;
  const addr = String(row.address || '').trim();
  return addr ? addr.slice(0, 56) : '—';
}

export function errandApplyCountFromOrigin(row: Record<string, unknown>): number {
  const n = Number(
    (row as { errandApplyCount?: unknown }).errandApplyCount ??
      (row as { recruitCurrent?: unknown }).recruitCurrent ??
      0,
  );
  return Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
}

/**
 * 관리자(또는 중간 BFF)에서 Job 부분 갱신 시 — 기존 행 위에 patch만 덮어씌워 **알 수 없는 키를 유지**합니다.
 * 서버가 전체 문서 replace 를 한다면 서버에서도 동일한 merge 정책이 필요합니다.
 */
export function mergeErrandJobJsonForPatch(
  existing: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  return { ...existing, ...patch };
}

export function errandOfferDigits(row: Record<string, unknown>): string {
  const cur = String((row as { errandCurrentOfferDigits?: unknown }).errandCurrentOfferDigits || '').replace(/\D/g, '');
  if (cur) return cur;
  const price = String((row as { errandPriceDigits?: unknown }).errandPriceDigits || '').replace(/\D/g, '');
  if (price) return price;
  return String(row.payAmount ?? '').replace(/\D/g, '');
}

/** 의뢰 글이 모바일 기준으로 종료(완료) 처리된 경우 */
export function isErrandOriginComplete(row: Record<string, unknown>): boolean {
  if (numMs((row as { errandCompletedAt?: unknown }).errandCompletedAt) > 0) return true;
  const st = String(row.status || '').trim();
  const es = String((row as { errandStatus?: unknown }).errandStatus || '').trim();
  return st === '매칭완료' || es === 'matched';
}

/** 목록 마감 경과·미체결 보관 (매칭완료와 분리) */
export function isErrandOriginUnfilled(row: Record<string, unknown>, nowMs = Date.now()): boolean {
  const st = String(row.status || '').trim();
  const es = String((row as { errandStatus?: unknown }).errandStatus || '').trim();
  if (st === '미체결' || es === 'unfilled') return true;
  if (isErrandOriginComplete(row)) return false;
  if (st === '매칭중' || es === 'matching') return false;
  const deadline = Number((row as { errandListingDeadlineAt?: unknown }).errandListingDeadlineAt);
  if (!Number.isFinite(deadline) || deadline <= 0) return false;
  const statusOk = !st || st === '대기중' || st === '구인중';
  const errandStatusOk = !es || es === 'open';
  return statusOk && errandStatusOk && deadline <= nowMs;
}

export function resolveErrandListingDeadlineAtMs(row: Record<string, unknown>): number {
  const raw = Number((row as { errandListingDeadlineAt?: unknown }).errandListingDeadlineAt);
  if (Number.isFinite(raw) && raw > 0) return raw;
  const expired = numMs((row as { errandListingExpiredAt?: unknown }).errandListingExpiredAt);
  if (expired) return expired;
  return 0;
}

/** KST YYYY-MM-DD — 심부름마감일 기준 날짜 검색 */
export function errandListingDeadlineDayKeyKst(row: Record<string, unknown>): string | null {
  const ts = resolveErrandListingDeadlineAtMs(row);
  if (!ts) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts));
}

export function applicantNameFromMh(row: Record<string, unknown>): string {
  return String(
    (row as { matchRequesterName?: unknown }).matchRequesterName ||
      (row as { matchedPartner?: { name?: string } }).matchedPartner?.name ||
      '',
  ).trim();
}

const NEGOTIATION_STATUSES = new Set(['확정대기', '매칭중', '일정협의중', '매칭확정']);

export function isErrandMhNegotiating(row: Record<string, unknown>): boolean {
  const st = String(row.status || '').trim();
  return NEGOTIATION_STATUSES.has(st);
}

/**
 * PC 관리자 심부름 진행 목록 — 원글 기준으로 매칭·협상이 진행 중인지.
 *
 * 아래 중 하나이면 true (완료 원글이면 false 고정):
 * - 신청 수 `errandApplyCount` / `recruitCurrent` 기반 **>= 1**
 * - 원글 `status === '매칭중'` 또는 `isMatching`
 * - 원글 `errandStatus` 가 소문자 `matching`
 * - **같은 원글 ID**의 매칭 히스토리만 검사: `matchOriginId` 가 비어 있지 않고 `errandRowId(origin)` 과 일치하는 MH 중,
 *   `status` 가 `매칭완료`·`매칭실패`·`취소` 가 아니면서 `isErrandMhNegotiating` 이거나 `isMatching` 인 행이 하나라도 있음
 */
export function errandListingHasMatchingInProgress(
  origin: Record<string, unknown>,
  mhList?: Record<string, unknown>[] | undefined,
): boolean {
  if (isErrandOriginComplete(origin)) return false;
  if (errandApplyCountFromOrigin(origin) >= 1) return true;
  const ost = String(origin.status || '').trim();
  if (ost === '매칭중' || !!(origin as { isMatching?: boolean }).isMatching) return true;
  const oes = String((origin as { errandStatus?: unknown }).errandStatus || '')
    .trim()
    .toLowerCase();
  if (oes === 'matching') return true;
  if (!mhList?.length) return false;
  const originId = errandRowId(origin);
  if (!originId) return false;
  return mhList.some((m) => {
    if (!isErrandMatchHistoryRow(m)) return false;
    const mid = String((m as { matchOriginId?: unknown }).matchOriginId || '').trim();
    if (!mid || mid !== originId) return false;
    const st = String(m.status || '').trim();
    if (st === '매칭완료' || st === '매칭실패' || st === '취소') return false;
    if (isErrandMhNegotiating(m)) return true;
    return !!(m as { isMatching?: boolean }).isMatching;
  });
}

export function groupErrandMatchHistoryByOrigin(
  rows: Record<string, unknown>[],
): Map<string, Record<string, unknown>[]> {
  const m = new Map<string, Record<string, unknown>[]>();
  for (const r of rows) {
    if (!isErrandMatchHistoryRow(r)) continue;
    const oid = String((r as { matchOriginId?: unknown }).matchOriginId || '').trim();
    if (!oid) continue;
    const arr = m.get(oid) ?? [];
    arr.push(r);
    m.set(oid, arr);
  }
  for (const arr of m.values()) {
    arr.sort((a, b) => numMs((a as { matchedAt?: unknown }).matchedAt) - numMs((b as { matchedAt?: unknown }).matchedAt));
  }
  return m;
}

export function firstErrandApplicant(
  mhList: Record<string, unknown>[] | undefined,
): Record<string, unknown> | null {
  if (!mhList?.length) return null;
  return mhList[0] ?? null;
}

/**
 * 관리자 심부름 상세(좌 등록자 / 우 신청자) 우측 패널에 쓸 **대표 신청자** 한 명.
 * - 진행: 선착(정렬된 목록의 첫 MH)
 * - 완료: `매칭완료` → `매칭확정` 순으로 우선, 없으면 마지막 MH
 */
export function errandDetailPrimaryApplicant(
  origin: Record<string, unknown>,
  mhList: Record<string, unknown>[] | undefined,
  context: 'live' | 'completed',
): Record<string, unknown> | null {
  const list = mhList?.length ? [...mhList] : [];
  if (context === 'live') {
    return firstErrandApplicant(list);
  }
  const byStatus = (s: string) => list.find((m) => String(m.status || '').trim() === s);
  const won = byStatus('매칭완료');
  if (won) return won;
  const conf = byStatus('매칭확정');
  if (conf) return conf;
  if (list.length) return list[list.length - 1] ?? null;
  const name = String((origin as { matchRequesterName?: unknown }).matchRequesterName || '').trim();
  if (!name) return null;
  return {
    matchRequesterName: (origin as { matchRequesterName?: unknown }).matchRequesterName,
    matchRequesterMemberNo: (origin as { matchRequesterMemberNo?: unknown }).matchRequesterMemberNo,
    matchRequesterPhone: (origin as { matchRequesterPhone?: unknown }).matchRequesterPhone,
    matchRequesterEmail: (origin as { matchRequesterEmail?: unknown }).matchRequesterEmail,
    matchRequesterAddress: (origin as { matchRequesterAddress?: unknown }).matchRequesterAddress,
    matchRequesterPhotoUrl: (origin as { matchRequesterPhotoUrl?: unknown }).matchRequesterPhotoUrl,
    matchRequesterUserId: (origin as { matchRequesterUserId?: unknown }).matchRequesterUserId,
    matchedPartner: (origin as { matchedPartner?: unknown }).matchedPartner,
  } as Record<string, unknown>;
}

export function errandCompletionTimestampMs(row: Record<string, unknown>): number {
  const completedAt = numMs((row as { errandCompletedAt?: unknown }).errandCompletedAt);
  if (completedAt) return completedAt;
  const full = numMs((row as { errandFullyCompletedAt?: unknown }).errandFullyCompletedAt);
  if (full) return full;
  const m = numMs((row as { matchedAt?: unknown }).matchedAt);
  if (m) return m;
  return numMs((row as { updatedAt?: unknown }).updatedAt);
}

export function errandCompletionDayKeyKst(row: Record<string, unknown>): string | null {
  const ts = errandCompletionTimestampMs(row);
  if (!ts) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts));
}

export function errandOutcomeLabel(row: Record<string, unknown>): string {
  const st = String(row.status || '').trim();
  if (st === '매칭완료') return `${ERRAND_CATEGORY_CANONICAL} 완료`;
  if (String((row as { errandStatus?: unknown }).errandStatus || '') === 'matched') return '매칭 확정·완료';
  return st || '완료';
}

export function formatErrandNegotiationRemain(deadlineMs: number, nowMs: number): string {
  if (!deadlineMs || deadlineMs <= 0) return '—';
  const diff = deadlineMs - nowMs;
  if (diff <= 0) return '만료';
  const sec = Math.ceil(diff / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function winnerLabelForCompletedOrigin(
  origin: Record<string, unknown>,
  mhByOrigin: Map<string, Record<string, unknown>[]>,
): string {
  const w = String(
    (origin as { matchRequesterName?: unknown }).matchRequesterName ||
      (origin as { matchedPartner?: { name?: string } }).matchedPartner?.name ||
      '',
  ).trim();
  if (w) return w;
  const oid = errandRowId(origin);
  const list = oid ? mhByOrigin.get(oid) : undefined;
  if (!list?.length) return '—';
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const nm = applicantNameFromMh(list[i]!);
    if (nm) return nm;
  }
  return '—';
}

function isErrandRowDeleted(row: Record<string, unknown>): boolean {
  const d = (row as { isDeleted?: unknown }).isDeleted;
  return d === true || String(d || '').toLowerCase() === 'true';
}

export function partitionErrandMonitorRows(
  rows: Record<string, unknown>[],
): {
  live: Record<string, unknown>[];
  completed: Record<string, unknown>[];
  unfilled: Record<string, unknown>[];
} {
  const all = rows.filter((r) => isErrandCategory(r) && !isErrandRowDeleted(r));
  const live: Record<string, unknown>[] = [];
  const completed: Record<string, unknown>[] = [];
  const unfilled: Record<string, unknown>[] = [];

  for (const row of all) {
    if (isErrandMatchHistoryRow(row)) continue;
    if (isErrandOriginUnfilled(row)) {
      unfilled.push(row);
    } else if (isErrandOriginComplete(row)) {
      completed.push(row);
    } else {
      live.push(row);
    }
  }

  return { live, completed, unfilled };
}

export { formatWonFromDigits } from './productAuctionAdmin';
