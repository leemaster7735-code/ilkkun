/**
 * Job 객체 순수 유틸리티 함수들.
 */
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  errandMatchHistoryStatusForBackendWrite,
} from '../../services/errand/errandMatchHistoryRules.mjs';
import { normalizeLoginId, jobOwnerCandidates } from './auth.mjs';
import { nowIso } from './commonUtils.mjs';
import { isGuinPostingOrigin, guinListingArchiveHint } from './guinListingLifecycle.mjs';
import { readMonitorSegmentList } from './adminMonitoring.mjs';

/** 기업회원 여부 */
export function isCorporateAuthorJob(j) {
  const a = String(j.authorAccountType || '').toLowerCase();
  if (a === 'corporate') return true;
  if (a === 'personal') return false;
  return String(j.type || '') !== 'seeker';
}

/** 구인 메뉴 주소 추출 — address → recruitWorkRoad+Detail → addressListSummary */
export function recruitMenuAddressFromJob(j) {
  const full = String(j?.address || '').trim();
  if (full) return full;
  const road = String(j?.recruitWorkRoad || '').trim();
  const detail = String(j?.recruitWorkDetail || '').trim();
  const joined = [road, detail].filter(Boolean).join(' ').trim();
  if (joined) return joined;
  return String(j?.addressListSummary || '').trim();
}

export function normalizeJob(raw) {
  const j = raw && typeof raw === 'object' ? raw : {};
  const id = j.id ?? `job_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const type = j.type === 'seeker' ? 'seeker' : 'posting';
  const rawCategory = String(j.category || '').trim();
  const category =
    rawCategory === ERRAND_SUBPAGE_OR_LIST_CONTEXT ? ERRAND_CATEGORY_CANONICAL : (rawCategory || '기타');
  const recruitMenuPages = new Set(['구인', '구직', '일당', '아르바이트']);
  const rawPage = String(j.matchSourcePage || j.page || j.employmentType || '').trim();
  const matchSourcePage =
    rawPage || (recruitMenuPages.has(category) ? category : String(j.matchSourcePage || '').trim());
  const page = String(j.page || matchSourcePage || '').trim() || matchSourcePage;
  const userId = j.userId != null ? String(j.userId) : undefined;
  const title = String(j.title || j.name || '');
  const address = recruitMenuAddressFromJob(j) || String(j.address || '');
  let status = String(j.status || '').trim() || '대기중';
  if (category === ERRAND_CATEGORY_CANONICAL && status === '구인중') status = '대기중';
  const mhWrite = errandMatchHistoryStatusForBackendWrite({ ...j, category, status });
  if (mhWrite != null) status = mhWrite;
  const recruitTotal =
    Number.isFinite(Number(j.recruitTotal)) && Number(j.recruitTotal) > 0
      ? Number(j.recruitTotal)
      : 1;
  const recruitCurrent =
    Number.isFinite(Number(j.recruitCurrent)) && Number(j.recruitCurrent) >= 0
      ? Number(j.recruitCurrent)
      : 0;
  const isMatching = j.isMatching === true;
  const result = {
    ...j,
    id,
    type,
    category,
    matchSourcePage: matchSourcePage || j.matchSourcePage,
    page: page || j.page,
    userId,
    title,
    name: j.name || title,
    address,
    status,
    recruitTotal,
    recruitCurrent,
    isMatching,
    updatedAt: nowIso(),
    createdAt: j.createdAt || nowIso(),
  };
  const isGujikSeeker =
    type === 'seeker' &&
    (result.page === '구직' || result.matchSourcePage === '구직' || category === '구직');
  if (isGujikSeeker) {
    delete result.employmentType;
    delete result.commuteNegotiable;
    delete result.commuteStartDate;
    delete result.commuteEndDate;
  }
  return result;
}

export const ERRAND_NEGOTIATION_PATCH_KEYS = new Set([
  'status',
  'isMatching',
  'matchedAt',
  'matchedPartner',
  'matchRequesterUserId',
  'matchRequesterName',
  'matchRequesterLoginId',
  'matchRequesterRole',
  'matchRequesterPhotoUrl',
  'matchRequesterMemberNo',
  'matchRequesterPhone',
  'matchRequesterEmail',
  'matchRequesterAddress',
  'matchRequesterAge',
  'matchRequesterWorkAt',
  'matchOwnerWorkAt',
  'matchWindowExpiresAt',
  'recruitCurrent',
  'recruitTotal',
  'recruitCompletedCount',
  'errandApplyCount',
  'errandDeadlineAt',
  'errandMatchRequestedAt',
  'errandStatus',
  'errandDriverId',
  'errandMatchedDriverLoginId',
  'errandPosterOfferCount',
  'errandRunnerOfferCount',
  'errandCurrentOfferDigits',
  'errandApplicantSuggestedDigits',
  'payAmount',
  'errandApplyPointHoldId',
  'errandApplyPointHoldAmount',
  'recruitMatchApplyHoldId',
  'recruitMatchApplyHoldAmount',
  'ownerFinalOk',
  'requesterFinalOk',
  'agreedWorkAt',
  'ownerAttendanceOk',
  'requesterAttendanceOk',
  'errandCompletedAt',
  'errandExecutionStarted',
  'errandPosterCompleteDone',
  'errandRunnerCompleteDone',
  'errandFullyCompletedAt',
  'reviewEligible',
  'matchRegistrantAckAt',
  'matchApplicantAckAt',
  'matchOwnerScheduleAt',
  'matchAppointmentDate',
  'matchAppointmentWeekday',
  'matchAppointmentAmPm',
  'matchAppointmentTime',
  'matchAppointmentAt',
  'matchCompletedAt',
  'updatedAt',
  'matchSourcePage',
  'matchOriginId',
  'applicantName',
  'applicantPhone',
  'applicantMemo',
  'matchingMemo',
]);

/** 매칭 협상 전용 PATCH 인지 — body 키 전부가 ERRAND_NEGOTIATION_PATCH_KEYS 안일 때만 true */
export function isErrandNegotiationOnlyPatch(body) {
  if (!body || typeof body !== 'object') return false;
  const keys = Object.keys(body).filter(
    (k) => k !== 'id' && k !== 'userId' && k !== 'authorUserId',
  );
  if (keys.length === 0) return false;
  return keys.every((k) => ERRAND_NEGOTIATION_PATCH_KEYS.has(k));
}

/** 저장된 행에서 당사자 식별에 쓰는 키 — 요청 body 값은 신뢰하지 않는다. */
const NEGOTIATION_PARTICIPANT_STORED_KEYS = [
  'matchRequesterUserId',
  'matchRequesterLoginId',
  'matchOriginAuthorUserId',
  'mhViewerUserId',
  'errandMatchedDriverLoginId',
  'errandDriverId',
];

/**
 * 매칭 협상 당사자(등록자·신청자) 판정 — **저장된 행만** 근거로 삼는다.
 * body 의 `matchRequesterUserId` 를 근거로 쓰면 아무 로그인 사용자가 남의 글·매칭 행을
 * 「본인이 신청자」라고 선언해 status·금액을 바꿀 수 있다.
 */
export function isErrandNegotiationParticipant(job, loginId) {
  if (!job || !loginId) return false;
  const uid = normalizeLoginId(String(loginId));
  if (!uid) return false;
  const owners = jobOwnerCandidates(job).map((o) => normalizeLoginId(String(o)));
  if (owners.includes(uid)) return true;
  for (const key of NEGOTIATION_PARTICIPANT_STORED_KEYS) {
    const v = normalizeLoginId(String(job[key] || ''));
    if (v && v === uid) return true;
  }
  return false;
}

/**
 * 신청자가 **남의 원글**에 「매칭 신청이 들어왔다」는 표시만 남기는 PATCH 허용 키.
 * 금액(`payAmount`·`errand*Digits`)·포인트 홀드·완료 플래그·연락처는 제외한다.
 */
export const ERRAND_APPLICANT_ORIGIN_PATCH_KEYS = new Set([
  'status',
  'isMatching',
  'matchedAt',
  'matchRequesterUserId',
  'matchRequesterLoginId',
  'matchRequesterName',
  'matchRequesterRole',
  'matchRequesterPhotoUrl',
  'matchRequesterMemberNo',
  'matchRequesterAge',
  'matchWindowExpiresAt',
  'recruitCurrent',
  'errandApplyCount',
  'errandDeadlineAt',
  'errandMatchRequestedAt',
  'errandStatus',
]);

const APPLICANT_ORIGIN_STATUS_ALLOWED = new Set(['매칭중', '대기중']);
const APPLICANT_ORIGIN_ERRAND_STATUS_ALLOWED = new Set(['open', 'matching', '']);

/**
 * 신청자가 자기 자신을 신청자로 선언하며 원글 표시만 갱신하는 PATCH 인지.
 * 실제 허용은 호출측에서 「해당 원글에 본인 매칭내역이 존재」함을 확인한 뒤에만 한다.
 */
export function isSelfDeclaredApplicantOriginPatch(job, loginId, body) {
  if (!job || job.isMatchHistory === true) return false;
  const uid = normalizeLoginId(String(loginId || ''));
  if (!uid) return false;
  const declared = normalizeLoginId(
    String(body?.matchRequesterUserId || body?.matchRequesterLoginId || ''),
  );
  if (!declared || declared !== uid) return false;
  const keys = Object.keys(body || {}).filter(
    (k) => k !== 'id' && k !== 'userId' && k !== 'authorUserId',
  );
  if (!keys.length) return false;
  if (!keys.every((k) => ERRAND_APPLICANT_ORIGIN_PATCH_KEYS.has(k))) return false;
  if (
    body.status != null &&
    !APPLICANT_ORIGIN_STATUS_ALLOWED.has(String(body.status).trim())
  ) {
    return false;
  }
  if (
    body.errandStatus != null &&
    !APPLICANT_ORIGIN_ERRAND_STATUS_ALLOWED.has(String(body.errandStatus).trim().toLowerCase())
  ) {
    return false;
  }
  return true;
}

/** GET /api/jobs 직전 응답 보강 — 작성자(loginId) 의 accounts row 에서 memberNo/role 을 join.
 *  기존 jobs.json 에 비어 있던 memberNo/authorMemberNo/authorAccountType 가 즉시 보입니다.
 */
export const REAL_ESTATE_ADMIN_JOB_CATEGORIES = new Set([
  '부동산',
  '매장 양도양수',
  '상점임대',
  '점포임대',
  '상가임대',
  '폐업제품',
]);

export async function handleAdminRealEstateListings(deps, _req, res) {
  const {
    readJobsForPublicApi,
    readJobsFile,
    applyPublicJobsOutputPipeline,
    useMobileJobsIsolationStorage,
    jobsStorageDeps,
  } = deps;
  try {
    let list = [];
    const monitorReadDeps = {
      getRemoteConfigPool: deps.getRemoteConfigPool,
      useMobileJobsIsolationStorage,
      readJobsForPublicApi,
      readJobsFile,
      applyPublicJobsOutputPipeline,
      menuTableName: deps.menuTableName,
      jobFromPgRow: deps.jobFromPgRow,
    };
    const isolation =
      typeof useMobileJobsIsolationStorage === 'function' && jobsStorageDeps
        ? await useMobileJobsIsolationStorage(jobsStorageDeps)
        : false;
    if (isolation && typeof readMonitorSegmentList === 'function') {
      const [storeTransfer, lease] = await Promise.all([
        readMonitorSegmentList('부동산', monitorReadDeps),
        readMonitorSegmentList('점포임대', monitorReadDeps),
      ]);
      list = [...storeTransfer, ...lease];
    } else {
      list = await readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
    }
    const filtered = list.filter((j) => {
      if (!j || typeof j !== 'object') return false;
      const cat = String(j.category || '').trim();
      return REAL_ESTATE_ADMIN_JOB_CATEGORIES.has(cat);
    });
    filtered.sort((a, b) => {
      const ta = new Date(String(a.updatedAt || a.createdAt || 0)).getTime();
      const tb = new Date(String(b.updatedAt || b.createdAt || 0)).getTime();
      return tb - ta;
    });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({ items: filtered });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '부동산·점포임대 등록 목록을 불러오지 못했습니다.' });
  }
}

export async function readJobsForPublicApi(deps) {
  const { readJobsFile, applyPublicJobsOutputPipeline } = deps;
  return applyPublicJobsOutputPipeline(await readJobsFile());
}

export async function applyGuinLifecycleAfterOriginUpsert(deps, originRow) {
  const { isGuinPostingOrigin, mergeGuinLifecycleIntoJob, nowIso, softDeleteJobFromPostgres, invalidateJobsCache, upsertJobFile } = deps;
  if (!originRow || !isGuinPostingOrigin(originRow)) return originRow;
  const { job, changed, action } = mergeGuinLifecycleIntoJob(originRow, nowIso());
  if (!changed) return originRow;
  if (action === 'purge') {
    await softDeleteJobFromPostgres(String(job.id));
    void invalidateJobsCache(job, 'CUD', { reason: 'guin.purge_no_match' });
    return job;
  }
  await upsertJobFile(job);
  void invalidateJobsCache(job, 'CUD', { reason: 'guin.admin_realtime_complete' });
  return job;
}

export async function expireGuinListingLifecycle(deps) {
  const { readJobsFile, applyGuinLifecycleAfterOriginUpsert } = deps;
  const list = await readJobsFile();
  for (const job of list) {
    if (!job || !isGuinPostingOrigin(job)) continue;
    if (job.isDeleted === true || String(job.isDeleted || '').toLowerCase() === 'true') {
      continue;
    }
    if (job.archivedToAdminRealtime === true) continue;
    if (guinListingArchiveHint(job) === 'live') continue;
    try {
      await applyGuinLifecycleAfterOriginUpsert(job);
    } catch (e) {
      console.error('[guin-lifecycle] expire tick failed', { id: job?.id, error: e?.message });
    }
  }
}

/**
 * @deprecated 전체 테이블 스캔. `readJobsListNarrow` 또는 `readJobByIdFromPostgres`를 사용하세요.
 */
export async function readJobsFile(deps) {
  const { assertDbOnlyMode, readJobsFromPostgres } = deps;
  assertDbOnlyMode('jobs read');
  return await readJobsFromPostgres();
}

/**
 * @deprecated 전체 테이블 교체. 단건 `upsertJobToPostgres`/`deleteJobFromPostgres`를 사용하세요.
 */
export async function writeJobsFile(deps, list) {
  const { assertDbOnlyMode, writeJobsToPostgres } = deps;
  assertDbOnlyMode('jobs write');
  return writeJobsToPostgres(list);
}

export function enrichJobsWithMemberJoin(jobs, joinMap) {
  if (!Array.isArray(jobs) || !joinMap) return jobs;
  const isPlaceholderImage = (url) => {
    const u = String(url || '').trim();
    if (!u) return true;
    if (u.includes('unsplash.com')) return true;
    if (u.includes('pravatar.cc')) return true;
    return false;
  };
  return jobs.map((j) => {
    if (!j || typeof j !== 'object') return j;
    const loginIdRaw = String(j.userId || j.authorUserId || j.authorLoginId || j.loginId || j.createdBy || '').trim();
    if (!loginIdRaw) return j;
    const lid = loginIdRaw.toLowerCase();
    const info = joinMap[lid];
    if (!info) return j;
    const existingMemberNo = String(
      j.memberNo ||
      j.authorMemberNo ||
      j.sellerMemberNo ||
      j.employerMemberNo ||
      j.enterpriseMemberNo ||
      j.personalMemberNo ||
      j.memberNumber ||
      j.authorMemberNumber ||
      j.userMemberNo ||
      j.profileMemberNo ||
      j?.profile?.memberNo ||
      j?.profile?.memberNumber ||
      j?.author?.memberNo ||
      j?.author?.memberNumber ||
      ''
    ).trim();
    const next = { ...j };
    if (!existingMemberNo && info.memberNo) {
      next.memberNo = info.memberNo;
      next.authorMemberNo = info.memberNo;
    }
    if (!String(j.authorAccountType || '').trim() && info.accountType) {
      next.authorAccountType = info.accountType;
    }
    const fillStr = (key, val) => {
      const v = String(val || '').trim();
      if (!v) return;
      if (!String(next[key] || '').trim()) next[key] = v;
    };
    fillStr('name', info.name);
    fillStr('authorName', info.name);
    fillStr('registrantName', info.name);
    if (info.tradeName) {
      fillStr('tradeName', info.tradeName);
      fillStr('storeName', info.tradeName);
      fillStr('businessName', info.tradeName);
    }
    fillStr('phone', info.phone);
    fillStr('authorPhone', info.phone);
    fillStr('registrantPhone', info.phone);
    fillStr('address', info.address);
    fillStr('authorAddress', info.address);
    fillStr('registrantSignupAddress', info.address);
    fillStr('authorAddressDetail', info.detailAddress);
    fillStr('authorEmail', info.email);
    fillStr('registrantEmail', info.email);
    if (info.businessNumber) {
      fillStr('businessRegistrationNumber', info.businessNumber);
      fillStr('bizRegNo', info.businessNumber);
    }
    if (info.businessPhone) {
      fillStr('storePhone', info.businessPhone);
      fillStr('registrantStorePhone', info.businessPhone);
    }
    const joinImages =
      info.images && typeof info.images === 'object' && !Array.isArray(info.images) ? info.images : null;
    if (joinImages) {
      const corp =
        String(next.authorAccountType || info.accountType || '')
          .trim()
          .toUpperCase() === 'EMPLOYER' ||
        String(next.authorAccountType || '').includes('EMPLOY');
      if (corp) {
        fillStr('storeMainPhoto', joinImages.storePhoto);
        fillStr('sellerStorePhoto', joinImages.storePhoto);
        fillStr('businessReg', joinImages.businessReg);
      } else {
        fillStr('idPhoto', joinImages.profile);
        fillStr('profilePhoto', joinImages.profile);
      }
    }
    // 구인은 무조건 기업회원(EMPLOYER)으로 표시
    if (String(j.type || '') === 'posting') {
      next.authorAccountType = 'EMPLOYER';
    }
    const listingImage = String(info.listingImage || '').trim();
    if (listingImage) {
      const corp = (() => {
        const aat = String(next.authorAccountType || info.accountType || '')
          .trim()
          .toUpperCase();
        return (
          aat === 'CORPORATE' ||
          aat === 'COMPANY' ||
          aat === 'ENTERPRISE' ||
          aat.includes('EMPLOY')
        );
      })();
      if (corp) {
        next.sellerStorePhoto =
          String(next.sellerStorePhoto || '').trim() || listingImage;
        if (
          !String(next.storeMainPhoto || '').trim() ||
          isPlaceholderImage(next.storeMainPhoto)
        ) {
          next.storeMainPhoto = listingImage;
        }
      } else if (!String(next.idPhoto || '').trim() || isPlaceholderImage(next.idPhoto)) {
        next.idPhoto = listingImage;
      }
      next.listingImage = listingImage;
      if (isPlaceholderImage(next.image)) {
        next.image = listingImage;
      }
    }
    const joinRating =
      info.averageRating != null && Number.isFinite(Number(info.averageRating))
        ? Math.round(Number(info.averageRating) * 10) / 10
        : null;
    const hasListingRating = (v) => {
      if (v == null || v === '') return false;
      const n = Number.parseFloat(String(v));
      return Number.isFinite(n) && n >= 0;
    };
    if (joinRating != null && !hasListingRating(next.rating) && !hasListingRating(next.authorRating)) {
      next.rating = joinRating;
      next.authorRating = joinRating;
      next.averageRating = joinRating;
    }
    return next;
  });
}
