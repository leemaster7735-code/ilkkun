import { resolveBackendMediaUrl } from '../api/mediaUrl';
import {
  jobForPublicApiResponse,
  statusAfterBackendToFrontend,
} from '@ilkkun/errand-rules';
import {
  isRecruitCorpMatchApplicant,
  resolveRecruitApplicantPortraitUrl,
} from '../matchHistory/recruitApplicantPortraitShared';
import { isRecruitListingPlaceholderImage } from '../matchHistory/recruitListingImageShared';

export interface Job {
  id: string | number;
  category: string;
  name: string;
  address: string;
  payType: string;
  payAmount: string;
  image?: string;
  status?: string;
  type?: string;
  userId?: string;
  employmentType?: string;
  recruitTotal?: number;
  recruitCurrent?: number;
  [key: string]: any;
}

/** 메뉴 전용 매퍼가 주입하는 주소·이미지 훅 (필드 라우터 금지) */
export type MenuJobMapHooks = {
  pageLabel?: string;
  resolveAddress?: (row: Record<string, unknown>) => string;
  resolveRegistrantImage?: (row: Record<string, unknown>) => string;
  afterMap?: (merged: Job & Record<string, unknown>, raw: Record<string, unknown>) => void;
};

const DEFAULT_JOB_IMAGE =
  'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&auto=format&fit=crop&q=80';

/** DB menu_key(recruit 등) → 모바일 메뉴명 */
function normalizeJobsListPageLabel(page: string): string {
  const p = String(page || '').trim();
  const map: Record<string, string> = {
    recruit: '구인',
    search: '구직',
    daily: '일당',
    alba: '아르바이트',
    match: '매칭내역',
    errand: '심부름',
  };
  return map[p] || p;
}

export function parseListingRating(raw: Record<string, unknown>): number | undefined {
  const keys = ['rating', 'averageRating', 'avgRating', 'ratingAvg', 'reviewAverage'];
  for (const k of keys) {
    const v = raw[k];
    if (v == null || v === '') continue;
    const n = typeof v === 'number' ? v : Number.parseFloat(String(v).trim());
    if (Number.isFinite(n) && n >= 0 && n <= 5.01) return Math.round(n * 10) / 10;
  }
  return undefined;
}

/** API·DB — isMatchHistory 가 문자열 'true' 인 경우도 MH 로 정규화 */
export function coerceMatchHistoryRowFlag(
  row: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!row || typeof row !== 'object') return row ?? {};
  const flagged =
    row.isMatchHistory === true ||
    String(row.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';
  if (!flagged) return row;
  return { ...row, isMatchHistory: true };
}

/** 매칭내역 목록 — 단건 API 응답을 표시·필터용 Job 으로 매핑 */
export function mapApiRowForMatchHistoryList(
  raw: unknown,
  hooks?: MenuJobMapHooks,
): Job & Record<string, unknown> {
  if (!raw || typeof raw !== 'object') {
    return raw as Job & Record<string, unknown>;
  }
  const publicRow = jobForPublicApiResponse(raw as Record<string, unknown>);
  return mapBackendToFrontend(
    coerceMatchHistoryRowFlag(publicRow as Record<string, unknown>),
    hooks,
  ) as Job & Record<string, unknown>;
}

/** 백엔드 Job → 프론트엔드 포맷 매핑 (상대 경로 이미지는 공개 파일 베이스로 해석) */
export function mapBackendToFrontend(raw: any, hooks?: MenuJobMapHooks): Job & Record<string, any> {
  const ratingParsed = parseListingRating(raw && typeof raw === 'object' ? raw : {});
  const rawObj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const statusForMerged = statusAfterBackendToFrontend(rawObj);
  const hookedAddress =
    typeof hooks?.resolveAddress === 'function' ? String(hooks.resolveAddress(rawObj) || '').trim() : '';

  const merged: Job & Record<string, any> = {
    ...raw,
    id: raw.id,
    type: raw.type === 'posting' ? 'posting' : raw.type === 'seeker' ? 'seeker' : raw.type,
    category: raw.category || '기타',
    name: raw.title || raw.name || '-',
    address: hookedAddress || String(raw.address || '').trim(),
    payType: raw.payType || '',
    payAmount: raw.payAmount || '',
    status: statusForMerged,
    userId: raw.userId,
    employmentType: raw.employmentType,
    matchSourcePage: normalizeJobsListPageLabel(
      String(raw.matchSourcePage || raw.page || hooks?.pageLabel || ''),
    ),
    page: normalizeJobsListPageLabel(String(raw.page || raw.matchSourcePage || hooks?.pageLabel || '')),
    matchWindowExpiresAt: raw.matchWindowExpiresAt,
    matchedAt: raw.matchedAt,
    matchedPartner: raw.matchedPartner,
    matchRequesterName: raw.matchRequesterName,
    matchRequesterUserId: raw.matchRequesterUserId,
    authorAccountType: raw.authorAccountType,
    authorUserId: raw.authorUserId,
    insurance: raw.insurance === true,
    severance: raw.severance === true,
    nationality: raw.nationality,
    accountStatus: raw.accountStatus ?? raw.authorAccountStatus,
    registrationStatus: raw.registrationStatus ?? raw.authorRegistrationStatus,
    documentApproved:
      raw.documentApproved ??
      raw.authorDocumentApproved ??
      raw.documentsApproved ??
      raw.authorDocumentsApproved ??
      raw.documentVerified ??
      raw.authorDocumentVerified,
    matchLost: raw.matchLost,
    age: raw.age,
    ...(() => {
      const cand = [
        raw.memberNo,
        raw.authorMemberNo,
        raw.sellerMemberNo,
        raw.employerMemberNo,
        raw.enterpriseMemberNo,
        raw.personalMemberNo,
        raw.memberNumber,
        raw.authorMemberNumber,
        raw.userMemberNo,
        raw.profileMemberNo,
        raw.profile?.memberNo,
        raw.profile?.memberNumber,
        raw.author?.memberNo,
        raw.author?.memberNumber,
      ];
      const picked = cand.find((v) => v != null && String(v).trim() !== '');
      const m = picked != null ? String(picked).trim() : '';
      return m ? { memberNo: m, authorMemberNo: m } : { memberNo: raw.memberNo, authorMemberNo: raw.authorMemberNo };
    })(),
    rating: ratingParsed ?? raw.rating,
    recruitTotal: raw.recruitTotal ?? 1,
    recruitCurrent: raw.recruitCurrent ?? 0,
    latitude: raw.latitude,
    longitude: raw.longitude,
    recruitWorkZonecode: raw.recruitWorkZonecode,
    recruitWorkRoad: raw.recruitWorkRoad,
    recruitWorkDetail: raw.recruitWorkDetail,
    addressListSummary: raw.addressListSummary,
    registrantSignupAddress: raw.registrantSignupAddress,
    matchRequesterSignupAddress: raw.matchRequesterSignupAddress,
    matchOriginAuthorName: raw.matchOriginAuthorName,
    matchOriginAuthorUserId: raw.matchOriginAuthorUserId,
    interviewStartDate: raw.interviewStartDate,
    interviewEndDate: raw.interviewEndDate,
    interviewTime: raw.interviewTime,
    interviewHireAfter: raw.interviewHireAfter,
    postingScheduleType: raw.postingScheduleType,
    commuteImmediate: raw.commuteImmediate,
    commuteNegotiable: raw.commuteNegotiable,
    commuteStartDate: raw.commuteStartDate,
    commuteEndDate: raw.commuteEndDate,
    period: raw.period,
    workTime: raw.workTime,
    holiday: raw.holiday,
    isLongTerm: raw.isLongTerm,
    isUrgent: raw.isUrgent,
  };
  const isMh = rawObj.isMatchHistory === true;
  const corpApplicant = isMh && isRecruitCorpMatchApplicant(rawObj);
  const hookedImg =
    typeof hooks?.resolveRegistrantImage === 'function'
      ? String(hooks.resolveRegistrantImage(rawObj) || '').trim()
      : '';
  const registrantImg = hookedImg || String(raw.image || '').trim();
  const rawImage =
    isMh && !corpApplicant
      ? resolveRecruitApplicantPortraitUrl(rawObj)
      : registrantImg;
  const img =
    !isMh && isRecruitListingPlaceholderImage(rawImage)
      ? registrantImg
      : resolveBackendMediaUrl(rawImage) || registrantImg;
  merged.image = img || DEFAULT_JOB_IMAGE;
  if (isMh && !corpApplicant) {
    delete (merged as Record<string, unknown>).storeMainPhoto;
    delete (merged as Record<string, unknown>).sellerStorePhoto;
  }
  if (merged.storeMainPhoto) merged.storeMainPhoto = resolveBackendMediaUrl(String(merged.storeMainPhoto));
  if (merged.sellerStorePhoto) merged.sellerStorePhoto = resolveBackendMediaUrl(String(merged.sellerStorePhoto));
  if (Array.isArray(merged.storeExtraPhotos)) {
    merged.storeExtraPhotos = merged.storeExtraPhotos.map((p: unknown) =>
      typeof p === 'string' ? resolveBackendMediaUrl(p) : p,
    );
  }
  if (typeof hooks?.afterMap === 'function') {
    hooks.afterMap(merged, rawObj);
  }
  return merged;
}

export function matchHistoryPeekRowId(job: Job): string {
  return String((job as { id?: unknown }).id ?? '').trim();
}

export function slimJobForOfflineCache(job: Job): Job {
  const j = job as Record<string, unknown>;
  const pick = (k: string) => j[k];
  const imageRaw = String(pick('image') ?? '').trim();
  const image =
    imageRaw.startsWith('data:') || imageRaw.length > 400
      ? DEFAULT_JOB_IMAGE
      : imageRaw || DEFAULT_JOB_IMAGE;
  return {
    id: pick('id') as Job['id'],
    type: (pick('type') as Job['type']) || 'posting',
    category: String(pick('category') || '기타'),
    name: String(pick('name') || pick('title') || '-').slice(0, 200),
    address: String(pick('address') || '').slice(0, 240),
    recruitWorkRoad: pick('recruitWorkRoad') as string | undefined,
    recruitWorkDetail: pick('recruitWorkDetail') as string | undefined,
    addressListSummary: pick('addressListSummary') as string | undefined,
    registrantSignupAddress: pick('registrantSignupAddress') as string | undefined,
    matchRequesterSignupAddress: pick('matchRequesterSignupAddress') as
      | string
      | undefined,
    payType: String(pick('payType') || ''),
    payAmount: String(pick('payAmount') || '').slice(0, 80),
    image,
    status: pick('status') as string | undefined,
    userId: pick('userId') as string | undefined,
    employmentType: pick('employmentType') as string | undefined,
    memberNo: pick('memberNo') as string | undefined,
    authorMemberNo: pick('authorMemberNo') as string | undefined,
    listingReceiptNo: pick('listingReceiptNo') as string | undefined,
    listingReceivedAt: pick('listingReceivedAt') as string | undefined,
    page: pick('page') as string | undefined,
    matchSourcePage: pick('matchSourcePage') as string | undefined,
    adStartDate: pick('adStartDate') as string | undefined,
    adEndDate: pick('adEndDate') as string | undefined,
    isMatchHistory: pick('isMatchHistory') as boolean | undefined,
    matchOriginId: pick('matchOriginId') as string | undefined,
    recruitTotal: pick('recruitTotal') as number | undefined,
    recruitCurrent: pick('recruitCurrent') as number | undefined,
    interviewStartDate: pick('interviewStartDate') as string | undefined,
    interviewEndDate: pick('interviewEndDate') as string | undefined,
    interviewTime: pick('interviewTime') as string | undefined,
    interviewHireAfter: pick('interviewHireAfter') as boolean | undefined,
    postingScheduleType: pick('postingScheduleType') as string | undefined,
    commuteImmediate: pick('commuteImmediate') as boolean | undefined,
    commuteNegotiable: pick('commuteNegotiable') as boolean | undefined,
    commuteStartDate: pick('commuteStartDate') as string | undefined,
    commuteEndDate: pick('commuteEndDate') as string | undefined,
    period: String(pick('period') || '').slice(0, 240) || undefined,
    workTime: String(pick('workTime') || '').slice(0, 120) || undefined,
    holiday: String(pick('holiday') || '').slice(0, 120) || undefined,
    isLongTerm: pick('isLongTerm') as boolean | undefined,
    isUrgent: pick('isUrgent') as boolean | undefined,
    /** 심부름 카드 SSOT — 웹 폴백 캐시가 출발/도착·일정을 비우지 않도록 */
    title: pick('title') as string | undefined,
    errandTitle: pick('errandTitle') as string | undefined,
    message: typeof pick('message') === 'string' ? String(pick('message')).slice(0, 500) : undefined,
    comment: typeof pick('comment') === 'string' ? String(pick('comment')).slice(0, 500) : undefined,
    authorUserId: pick('authorUserId') as string | undefined,
    authorLoginId: pick('authorLoginId') as string | undefined,
    authorAccountType: pick('authorAccountType') as string | undefined,
    storeName: pick('storeName') as string | undefined,
    businessName: pick('businessName') as string | undefined,
    tradeName: pick('tradeName') as string | undefined,
    storeMainPhoto: pick('storeMainPhoto') as string | undefined,
    sellerStorePhoto: pick('sellerStorePhoto') as string | undefined,
    sellerStoreName: pick('sellerStoreName') as string | undefined,
    sellerMemberNo: pick('sellerMemberNo') as string | undefined,
    productName: pick('productName') as string | undefined,
    mainPhotoNote: pick('mainPhotoNote') as string | undefined,
    storeExtraPhotos: pick('storeExtraPhotos') as string[] | undefined,
    storeExtraPhotoNotes: pick('storeExtraPhotoNotes') as string[] | undefined,
    storeDeliveryNote: pick('storeDeliveryNote') as string | undefined,
    storeListingTitle: pick('storeListingTitle') as string | undefined,
    storeContractType: pick('storeContractType') as string | undefined,
    storeLeaseType: pick('storeLeaseType') as string | undefined,
    storeAreaM2: pick('storeAreaM2') as string | undefined,
    storeAreaPyeong: pick('storeAreaPyeong') as string | undefined,
    storeGasType: pick('storeGasType') as string | undefined,
    storeKeyMoney: pick('storeKeyMoney') as string | undefined,
    storeKeyMoneyNegotiable: pick('storeKeyMoneyNegotiable') as boolean | undefined,
    storeSaleAmount: pick('storeSaleAmount') as string | undefined,
    storeLoanAmount: pick('storeLoanAmount') as string | undefined,
    storeManagementFee: pick('storeManagementFee') as string | undefined,
    storeJeonseDeposit: pick('storeJeonseDeposit') as string | undefined,
    storeDeposit: pick('storeDeposit') as string | undefined,
    storeMonthlyRent: pick('storeMonthlyRent') as string | undefined,
    auctionInstantPrice: pick('auctionInstantPrice') as string | undefined,
    auctionProductKind: pick('auctionProductKind') as string | undefined,
    auctionCurrentPrice: pick('auctionCurrentPrice') as string | undefined,
    auctionOutcome: pick('auctionOutcome') as string | undefined,
    errandDepartureRoad: pick('errandDepartureRoad') as string | undefined,
    errandDepartureDetail: pick('errandDepartureDetail') as string | undefined,
    errandDestinationRoad: pick('errandDestinationRoad') as string | undefined,
    errandDestinationDetail: pick('errandDestinationDetail') as string | undefined,
    errandDepartureLat: pick('errandDepartureLat') as number | undefined,
    errandDepartureLng: pick('errandDepartureLng') as number | undefined,
    errandDestinationLat: pick('errandDestinationLat') as number | undefined,
    errandDestinationLng: pick('errandDestinationLng') as number | undefined,
    errandDepartureZonecode: pick('errandDepartureZonecode') as string | undefined,
    errandDestinationZonecode: pick('errandDestinationZonecode') as string | undefined,
    errandTaskStartDate: pick('errandTaskStartDate') as string | undefined,
    errandTaskEndDate: pick('errandTaskEndDate') as string | undefined,
    errandTaskTimeAmPm: pick('errandTaskTimeAmPm') as string | undefined,
    errandTaskTimeHour: pick('errandTaskTimeHour') as string | number | undefined,
    errandTaskTimeMinute: pick('errandTaskTimeMinute') as string | number | undefined,
    errandListingDeadlineAt: pick('errandListingDeadlineAt') as number | undefined,
    errandListingDeadlineDate: pick('errandListingDeadlineDate') as string | undefined,
    errandListingDeadlineTimeAmPm: pick('errandListingDeadlineTimeAmPm') as string | undefined,
    errandListingDeadlineTimeHour: pick('errandListingDeadlineTimeHour') as
      | string
      | number
      | undefined,
    errandListingDeadlineTimeMinute: pick('errandListingDeadlineTimeMinute') as
      | string
      | number
      | undefined,
    errandListingExpiredAt: pick('errandListingExpiredAt') as number | undefined,
    errandReservation: pick('errandReservation') as boolean | undefined,
    errandPriceDigits: pick('errandPriceDigits') as string | undefined,
    errandCurrentOfferDigits: pick('errandCurrentOfferDigits') as string | undefined,
    errandApplicantSuggestedDigits: pick('errandApplicantSuggestedDigits') as string | undefined,
    errandApplyCount: pick('errandApplyCount') as number | undefined,
    errandPosterOfferCount: pick('errandPosterOfferCount') as number | undefined,
    errandRunnerOfferCount: pick('errandRunnerOfferCount') as number | undefined,
    errandStatus: pick('errandStatus') as string | undefined,
    createdAt: pick('createdAt') as string | undefined,
    updatedAt: pick('updatedAt') as string | undefined,
  };
}
