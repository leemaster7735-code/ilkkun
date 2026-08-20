/**
 * Ticket 3 — 목록 캐시·응답용 PII 거버넌스 및 listSigV1 정합 슬라이싱.
 */

export const LIST_SIG_ROW_CAP = 256;

/** 목록 카드·시그니처에 필요한 공개 필드 (allow-list). 그 외는 캐시·목록 응답에서 제외 */
const LIST_CACHE_ALLOW_KEYS = new Set([
  'id',
  'type',
  'page',
  'matchSourcePage',
  'employmentType',
  'category',
  'title',
  'name',
  'status',
  'viewCount',
  'createdAt',
  'updatedAt',
  'matchedAt',
  'recruitMatchedAt',
  'payType',
  'payAmount',
  'period',
  'workTime',
  'holiday',
  'insurance',
  'severance',
  'nationality',
  'recruitTotal',
  'recruitCurrent',
  'recruitApplicantCount',
  'applicantCount',
  'errandApplyCount',
  'isLongTerm',
  'age',
  'memberNo',
  'authorMemberNo',
  'authorAccountType',
  'authorUserId',
  'userId',
  'accountStatus',
  'registrationStatus',
  'documentApproved',
  'rating',
  'image',
  'storeMainPhoto',
  'storeExtraPhotos',
  'sellerStorePhoto',
  'storePhoto',
  'listingImage',
  'storeName',
  'tradeName',
  'sellerStoreName',
  'isMatchHistory',
  'isMatching',
  'isUrgent',
  'listingReceiptNo',
  /** 모바일 리스트와 관리자 실시간매칭이 동일 가시성 규칙을 보도록 hide/archive 플래그도 공개 */
  'isDeleted',
  'hideFromMatchList',
  'hideFromGuinList',
  'hideFromGujikList',
  'hideFromDailyList',
  'hideFromAlbaList',
  'archivedToAdminRealtime',
  'guinListPhase',
  'gujikListPhase',
  'dailyListPhase',
  'albaListPhase',
  'recruitCompletedCount',
  'matchOriginId',
  'matchId',
  'errandStatus',
  'auctionOutcome',
  'auctionCurrentDigits',
  'auctionStartDigits',
  'addressListSummary',
  /** 구인 수정 폼 — 목록에서도 분해 주소 유지(전체 address 는 여전히 제거) */
  'recruitWorkZonecode',
  'recruitWorkRoad',
  'recruitWorkDetail',
  /** 지도·관제 — 가입 주소(등록자/신청자), 메뉴 등록 주소는 recruitWork* 로 복원 */
  'registrantSignupAddress',
  'matchRequesterSignupAddress',
  /** 매칭내역 카드 — 30분 타이머·등록자/신청자 표시 */
  'matchWindowExpiresAt',
  'matchRequesterName',
  'matchRequesterRole',
  'matchRequesterUserId',
  'matchRequesterMemberNo',
  'matchRequesterPhotoUrl',
  'matchOriginAuthorName',
  'matchOriginAuthorUserId',
  'matchOriginAuthorMemberNo',
  'matchOriginAuthorAccountType',
  'matchedPartner',
  'matchRegistrantAckAt',
  'errandMatchRequestedAt',
  /** 심부름 카드·신청 모달·지도 — 출발/도착 주소(도로명+상세+우편), 좌표, 일정, 예약, 금액, 본문.
   *  ⚠ 이 키들을 allow-list 에 넣지 않으면 /api/errand 목록 응답에서 통째로 잘려,
   *     등록 직후(로컬)엔 보였다가 폴링 후 사라지고(도착지 실종) 지도도 좌표가 없어 렌더되지 않는다.
   *     심부름의 출발/도착은 등록자 집 주소가 아니라 「의뢰 픽업/배달지」라 공개 필드다. */
  'errandTitle',
  'errandDepartureRoad',
  'errandDepartureDetail',
  'errandDepartureZonecode',
  'errandDepartureGeocodeLine',
  'errandDestinationRoad',
  'errandDestinationDetail',
  'errandDestinationZonecode',
  'errandDestinationGeocodeLine',
  'errandDepartureLat',
  'errandDepartureLng',
  'errandDestinationLat',
  'errandDestinationLng',
  'errandTaskStartDate',
  'errandTaskEndDate',
  'errandTaskTimeAmPm',
  'errandTaskTimeHour',
  'errandTaskTimeMinute',
  'errandListingDeadlineAt',
  'errandListingDeadlineDate',
  'errandListingDeadlineTimeAmPm',
  'errandListingDeadlineTimeHour',
  'errandListingDeadlineTimeMinute',
  'errandListingExpiredAt',
  'errandReservation',
  'errandPriceDigits',
  'errandCurrentOfferDigits',
  'errandApplicantSuggestedDigits',
  'errandPosterOfferCount',
  'errandRunnerOfferCount',
  'errandDeadlineAt',
  'message',
  'comment',
  'adStartDate',
  'adEndDate',
  'skill',
  'skillLevel',
  /** 구인·구직·일당·아르바이트 목록·상세 — 면접·출근 일정(allow-list 누락 시 배포 후 폴링에서 필드 소실) */
  'interviewStartDate',
  'interviewEndDate',
  'interviewTime',
  'interviewHireAfter',
  'postingScheduleType',
  'commuteImmediate',
  'commuteNegotiable',
  'commuteStartDate',
  'commuteEndDate',
  /** 부동산·점포임대·상품판매 — 등록 폼 필드(allow-list 누락 시 폴링 후 목록·카드에서 `-` 표시) */
  'productName',
  'sellerMemberNo',
  'mainPhotoNote',
  'storeExtraPhotoNotes',
  'storeDeliveryNote',
  'storeListingTitle',
  'storeContractType',
  'storeLeaseType',
  'storeAreaM2',
  'storeAreaPyeong',
  'storeGasType',
  'storeKeyMoney',
  'storeKeyMoneyNegotiable',
  'storeSaleAmount',
  'storeLoanAmount',
  'storeManagementFee',
  'storeJeonseDeposit',
  'storeDeposit',
  'storeMonthlyRent',
  'auctionInstantPrice',
  'auctionProductKind',
  'auctionCurrentPrice',
  'auctionParticipantCount',
  'auctionTradeDeadlineAt',
  'auctionSoldAt',
  'tradeReserved',
  'listingReceivedAt',
]);

const DROP_KEYS = new Set([
  'addressDetail',
  'roadAddressDetail',
  'buildingDetail',
  'managerPhone',
  'phone',
  'tel',
  'mobile',
  'email',
  'residentId',
  'authorUserId',
  'userId',
  'loginId',
  'authorLoginId',
  'createdBy',
  'latitude',
  'longitude',
  /** 심부름 출발/도착 좌표는 지도·직선거리 표시에 필요한 공개 필드 → DROP 하지 않는다.
   *  (등록자 집 좌표 latitude/longitude 는 위에서 계속 제거) */
  '_localUpdatedAt',
]);

/**
 * @param {string} address
 * @returns {string}
 */
export function addressListSummaryFrom(address) {
  const a = String(address || '').trim();
  if (!a) return '';
  return a.split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
}

/** 목록 GET — data: base64·과대 URL 은 카드 썸네일용으로 비움(13MB+ 목록 방지). 상세 GET 은 그대로. */
export function compactListMediaForPublicList(value) {
  const s = String(value ?? '').trim();
  if (!s) return s;
  if (s.startsWith('data:') && s.length > 512) return '';
  if (s.length > 4096 && /^https?:\/\//i.test(s) === false) return '';
  return s;
}

/**
 * @param {Record<string, unknown>} row
 * @returns {Record<string, unknown>}
 */
export function pickPublicListCacheRow(row) {
  if (!row || typeof row !== 'object') return {};
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const key of LIST_CACHE_ALLOW_KEYS) {
    if (key in row && row[key] !== undefined) {
      out[key] = row[key];
    }
  }
  for (const mediaKey of ['image', 'storeMainPhoto', 'sellerStorePhoto']) {
    if (mediaKey in out) {
      out[mediaKey] = compactListMediaForPublicList(out[mediaKey]);
    }
  }
  if (Array.isArray(out.storeExtraPhotos)) {
    out.storeExtraPhotos = out.storeExtraPhotos
      .map((v) => compactListMediaForPublicList(v))
      .filter(Boolean);
  }
  const recruitWorkJoined = [row.recruitWorkRoad, row.recruitWorkDetail]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' ');
  const summary =
    String(row.addressListSummary || '').trim() ||
    addressListSummaryFrom(row.address) ||
    addressListSummaryFrom(recruitWorkJoined);
  if (summary) out.addressListSummary = summary;
  return out;
}

/**
 * @param {unknown[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function stripPersonalInfoForListCache(rows = []) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return {};
    const clean = pickPublicListCacheRow(row);
    for (const k of DROP_KEYS) {
      if (k in clean) delete clean[k];
    }
    if ('address' in clean) delete clean.address;
    return clean;
  });
}

/**
 * @param {Record<string, unknown>} row
 * @returns {number}
 */
function rowSortStamp(row) {
  const n = Number(
    row.updatedAt ?? row.createdAt ?? row.matchedAt ?? row.recruitMatchedAt ?? 0,
  );
  return Number.isFinite(n) ? n : 0;
}

/**
 * @param {unknown[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function sortJobsListForCache(rows = []) {
  if (!Array.isArray(rows)) return [];
  return [...rows].sort((a, b) => rowSortStamp(b) - rowSortStamp(a));
}

/**
 * listSigV1 해시 입력과 동일하게 상위 LIST_SIG_ROW_CAP 건만 유지 (length 접두사 정합).
 * @param {unknown[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function enforceSliceGuard(rows = []) {
  if (!Array.isArray(rows)) return [];
  if (rows.length > LIST_SIG_ROW_CAP) {
    if (String(process.env.JOBS_LIST_CACHE_DEBUG || '').trim() === '1') {
      console.warn(
        `[jobs-body-pipeline] slice guard: ${rows.length} -> ${LIST_SIG_ROW_CAP} rows for listSigV1`,
      );
    }
    return rows.slice(0, LIST_SIG_ROW_CAP);
  }
  return rows;
}

/**
 * enrich 완료본 → 캐시·GET /api/jobs 응답 본문 (정렬·슬라이스·PII).
 * @param {unknown[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function prepareJobsListForPublicCache(rows = []) {
  return stripPersonalInfoForListCache(enforceSliceGuard(sortJobsListForCache(rows)));
}
