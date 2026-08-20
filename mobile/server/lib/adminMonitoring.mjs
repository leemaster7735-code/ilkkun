/**
 * PC 관리자 실시간 관제 지도 — 순수 함수·상수 모음.
 */

import {
  ERRAND_CATEGORY_CANONICAL,
  isErrandCategoryRow,
} from '../../services/errand/errandMatchHistoryRules.mjs';
import { normalizeLiveMatchListingRating } from './ratingUtils.mjs';
import { isCorporateAuthorJob, recruitMenuAddressFromJob } from './jobUtils.mjs';
import {
  adminRecruitLiveDisplayStatus,
  isRecruitAdminLiveMatchingListVisible,
  isRecruitEmployerAuthorListing,
  isRecruitLiveMatchWindowActive,
  resolveRecruitMatchWindowEndMs,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
} from './recruitUiCanonical.mjs';
import { nowIso } from './commonUtils.mjs';

export const MONITOR_MAP_SEGMENTS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
];

export const MONITOR_SEGMENT_TO_MENU_KEY = {
  '구인': 'recruit',
  '구직': 'search',
  '일당': 'daily',
  '아르바이트': 'alba',
  '부동산': 'storeTransfer',
  '상품판매': 'closeout',
  '상품경매': 'closeout',
  '심부름': 'errand',
};

export const LIVE_MATCH_PAGE_KEYS = new Set(['구인', '구직', '일당', '아르바이트']);

export function isLiveMatchingPageJob(j, pageLabel) {
  if (!j || typeof j !== 'object') return false;
  if (isErrandCategoryRow(j)) return false;
  const page = String(j.matchSourcePage || '').trim();
  if (page === pageLabel) return true;
  const et = String(j.employmentType || '').trim();
  return et === pageLabel;
}

/** 구인·구직·일당·아르바이트 실시간매칭 채널 여부 — 심부름 등 제외 */
export function isLiveMatchChannelJob(j) {
  if (!j || typeof j !== 'object') return false;
  if (isErrandCategoryRow(j)) return false;
  const page = String(j.matchSourcePage || '').trim();
  if (LIVE_MATCH_PAGE_KEYS.has(page)) return true;
  const et = String(j.employmentType || '').trim();
  if (LIVE_MATCH_PAGE_KEYS.has(et)) return true;
  const cat = String(j.category || '').trim();
  if (LIVE_MATCH_PAGE_KEYS.has(cat)) return true;
  return false;
}

export function numCoord(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isStoreTransferCategory(cat) {
  const c = String(cat || '').trim();
  return c === '부동산' || c === '매장 양도양수';
}

function isProductAuctionCategory(cat) {
  const c = String(cat || '').trim();
  return c === '폐업제품' || c === '상품판매' || c === '상품경매';
}

function isStoreLeaseCategory(cat) {
  return isStoreTransferCategory(cat) || String(cat || "").includes("임대");
}

export function resolveAdminLiveMatchPartnerRole(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .includes('employ')
    ? 'Employer'
    : 'Worker';
}

export function resolveAdminLiveMatchRegistrantRole(j) {
  return isRecruitEmployerAuthorListing(j) ? 'Employer' : 'Worker';
}

function resolveAdminLiveMatchAuthorLoginId(j) {
  return String(
    j?.authorLoginId ||
      j?.authorUserId ||
      j?.userId ||
      j?.loginId ||
      j?.createdBy ||
      '',
  ).trim();
}

function resolveAdminLiveMatchApplicantLoginId(j, partner) {
  return String(
    j?.matchRequesterUserId || j?.applicantId || partner?.id || '',
  ).trim();
}

export function mapJobToAdminLiveRow(j, nowMs = Date.now(), opts = {}) {
  const forceShowApplicant = opts.forceShowApplicant === true;
  const isMh = j?.isMatchHistory === true;
  const windowActive = forceShowApplicant || isRecruitLiveMatchWindowActive(j, nowMs);
  const et = String(j.employmentType || j.matchSourcePage || '').trim() || '—';
  const partner = j.matchedPartner && typeof j.matchedPartner === 'object' ? j.matchedPartner : {};
  /** 신청자 이름 — matchRequesterName > matchedPartner.name > applicantName > userName > 기본값 */
  const partnerName = String(
    j.matchRequesterName ||
    partner.name ||
    j.matchedPartner?.name ||
    j.applicantName ||
    j.userName ||
    '',
  ).trim();
  const img = String(j.image || '').trim();
  const partnerImg = String(partner.image || j.matchedPartner?.image || '').trim();
  const partnerRole = resolveAdminLiveMatchPartnerRole(
    partner.role || j.matchedPartner?.role || j.matchRequesterRole || '',
  );
  /** 30분 창 만료 후에도 forceShowApplicant(실시간완료)면 신청자(target) 유지 */
  const hasApplicant =
    (windowActive || forceShowApplicant) &&
    !!(j.matchRequesterUserId || j.applicantId || partner.id);
  const fallbackApplicantName = hasApplicant
    ? String(j.matchRequesterUserId || j.applicantId || partner.id).trim() || '미확인 신청자'
    : '매칭 대기중';
  const target = hasApplicant ? {
    id: String(j.matchRequesterUserId || partner.id || j.applicantId || 'applicant_pending'),
    name: partnerName || fallbackApplicantName,
    role: partnerRole,
    loc: String(
      partner.loc ||
        partner.address ||
        j.matchRequesterSignupAddress ||
        j.applicantAddress ||
        '—',
    ).slice(0, 80),
    category: String(partner.category || j.applicantCategory || et).slice(0, 40),
    status: String(j.status || ''),
    image: partnerImg || img || 'https://i.pravatar.cc/120?u=req',
    rating: normalizeLiveMatchListingRating(
      j.applicantRating,
      j.matchRequesterRating,
      partner.rating,
      j.matchedPartner?.rating,
    ),
  } : undefined;
  const startedAnchor = Math.max(
    Number(j.matchedAt != null ? j.matchedAt : 0) || 0,
    Number(j.errandMatchRequestedAt != null ? j.errandMatchRequestedAt : 0) || 0,
  );
  const started =
    startedAnchor > 0
      ? startedAnchor > 1e12
        ? startedAnchor
        : startedAnchor * 1000
      : new Date(j.createdAt || Date.now()).getTime();
  const startedIso = Number.isFinite(started) ? new Date(started).toISOString() : String(j.createdAt || nowIso());
  const windowEndMs = resolveRecruitMatchWindowEndMs(j);
  const windowEndIso =
    windowEndMs > 0 ? new Date(windowEndMs).toISOString() : j.matchWindowExpiresAt || null;
  const displayName = isMh
    ? String(j.matchOriginAuthorName || j.name || j.title || '—')
    : String(j.name || j.title || '—');
  const authorLoginId = resolveAdminLiveMatchAuthorLoginId(j);
  const applicantLoginId = resolveAdminLiveMatchApplicantLoginId(j, partner);
  return {
    id: String(j.id),
    name: displayName,
    isMatchHistory: isMh,
    matchOriginId: isMh ? String(j.matchOriginId || '') : undefined,
    guinRealtimeCompleteOriginId: isMh ? String(j.matchOriginId || '') : undefined,
    matchHistoryId: isMh ? String(j.id) : undefined,
    role: resolveAdminLiveMatchRegistrantRole(j),
    category: et,
    loc: (recruitMenuAddressFromJob(j) || '—').slice(0, 80),
    date: startedIso,
    status: adminRecruitLiveDisplayStatus(j, nowMs),
    image: img || (isCorporateAuthorJob(j) ? 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?w=200' : 'https://i.pravatar.cc/120?u=job'),
    employmentType: LIVE_MATCH_PAGE_KEYS.has(et) ? et : String(j.matchSourcePage || '구인'),
    matchWindowExpiresAt: windowActive ? windowEndIso : null,
    authorAccountType: j.authorAccountType || (isCorporateAuthorJob(j) ? 'corporate' : 'personal'),
    jobType: String(j.type || 'posting'),
    authorLoginId: authorLoginId || undefined,
    applicantLoginId: applicantLoginId || undefined,
    rating: normalizeLiveMatchListingRating(
      j.registrantRating,
      j.authorRating,
      j.rating,
      j.averageRating,
    ),
    target,
  };
}

/** PC 관리자 실시간매칭 — 모바일 4메뉴 라이브 목록과 동일 SSOT */
export function isAdminLiveMatchingListingVisible(j, nowMs = Date.now()) {
  return isRecruitAdminLiveMatchingListVisible(j, nowMs);
}

/** 접수번호·id 기준 원글 중복 제거 — 최신 updatedAt 우선 */
export function dedupeRecruitLiveMatchingOrigins(jobs) {
  if (!Array.isArray(jobs)) return [];
  const byKey = new Map();
  for (const j of jobs) {
    if (!j || typeof j !== 'object' || j.isMatchHistory === true || !j.id) continue;
    const receipt = String(j.listingReceiptNo || '').trim();
    const key = receipt ? `r:${receipt}` : `id:${j.id}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, j);
      continue;
    }
    const prevTs = Date.parse(String(prev.updatedAt || prev.createdAt || 0)) || 0;
    const curTs = Date.parse(String(j.updatedAt || j.createdAt || 0)) || 0;
    if (curTs >= prevTs) byKey.set(key, j);
  }
  return [...byKey.values()];
}

export function filterMonitorJobsBySegment(list, segment, opts = {}) {
  if (!Array.isArray(list)) return { postings: [], seekers: [] };
  const trustTableScope = opts.trustTableScope === true;

  /** 격리 테이블에서 이미 메뉴별로 읽은 목록 — matchSourcePage 없어도 전부 표시 */
  if (trustTableScope) {
    const postings = [];
    const seekers = [];
    for (const j of list) {
      if (!j || typeof j !== 'object') continue;
      const type = String(j.type || '').trim();
      const isSeeker = type === 'seeker';
      if (segment === '구직') {
        if (isSeeker || String(j.category || '').trim() === '구직') seekers.push(j);
        continue;
      }
      if (isSeeker) continue;
      postings.push(j);
    }
    return { postings, seekers };
  }

  const postings = [];
  const seekers = [];
  for (const j of list) {
    if (!j || typeof j !== 'object') continue;
    const type = String(j.type || '').trim();
    const cat = String(j.category || '').trim();
    const page = String(j.page || j.matchSourcePage || '').trim();
    const et = String(j.employmentType || '').trim();
    const isSeeker = type === 'seeker';
    let hit = false;
    if (segment === '구인') {
      hit = !isSeeker && !isErrandCategoryRow(j) && !isProductAuctionCategory(cat);
    } else if (segment === '구직') {
      hit = isSeeker || cat === '구직' || isLiveMatchingPageJob(j, '구직');
    } else if (segment === '일당') {
      hit =
        isLiveMatchingPageJob(j, '일당') ||
        cat === '일당' ||
        page === '일당' ||
        et === '일당';
    } else if (segment === '아르바이트') {
      hit =
        isLiveMatchingPageJob(j, '아르바이트') ||
        cat === '아르바이트' ||
        page === '아르바이트' ||
        et === '아르바이트';
    } else if (segment === '부동산') {
      hit = isStoreTransferCategory(cat);
    } else if (segment === '상품판매' || segment === '상품경매') {
      hit = isProductAuctionCategory(cat);
    } else if (segment === ERRAND_CATEGORY_CANONICAL) {
      hit = isErrandCategoryRow(j);
    }
    if (!hit) continue;
    if (isSeeker) seekers.push(j);
    else postings.push(j);
  }
  return { postings, seekers };
}

/** PC·모바일 실시간관제 지도: 8개 메뉴 통합 + 심부름 출발·도착 직선 + 매칭 시 구인글↔구직자 직선 */
export function buildRealtimeMonitoringMapBundle(list, opts = {}) {
  const segmentLists = opts.segmentLists && typeof opts.segmentLists === 'object'
    ? opts.segmentLists
    : null;
  const trustTableScope = opts.trustTableScope === true;
  const lineSourceList = segmentLists
    ? Object.values(segmentLists).flat()
    : list;
  const seenP = new Set();
  const seenS = new Set();
  const stores = [];
  const members = [];
  for (const segment of MONITOR_MAP_SEGMENTS) {
    const segList = segmentLists?.[segment] ?? list;
    if (!Array.isArray(segList)) continue;
    const { postings, seekers } = filterMonitorJobsBySegment(segList, segment, { trustTableScope });
    for (const j of postings) {
      const id = String(j?.id ?? '');
      if (!id || seenP.has(id)) continue;
      seenP.add(id);
      const plat = numCoord(j.latitude) ?? numCoord(j.errandDepartureLat);
      const plng = numCoord(j.longitude) ?? numCoord(j.errandDepartureLng);
      stores.push({
        id: j.id,
        segment,
        name: String(j.name || j.title || '—'),
        address: String(j.address || '').trim(),
        latitude: plat,
        longitude: plng,
        category: String(j.category || ''),
        status: String(j.status || ''),
      });
      if (plat != null && plng != null) {
        members.push({
          id: j.id,
          segment,
          name: String(j.name || j.title || '—'),
          address: String(j.address || '').trim(),
          latitude: plat,
          longitude: plng,
          category: String(j.category || ''),
          status: String(j.status || ''),
          pinRole: 'employer',
        });
      }
    }
    for (const j of seekers) {
      const id = String(j?.id ?? '');
      if (!id || seenS.has(id)) continue;
      seenS.add(id);
      members.push({
        id: j.id,
        segment,
        name: String(j.name || j.title || '—'),
        address: String(j.address || '').trim(),
        latitude: numCoord(j.latitude),
        longitude: numCoord(j.longitude),
        category: String(j.category || ''),
        status: String(j.status || ''),
      });
    }
  }

  const lines = [];
  for (const j of lineSourceList || []) {
    if (!j || typeof j !== 'object') continue;
    if (isErrandCategoryRow(j)) {
      const flat = numCoord(j.errandDepartureLat);
      const flng = numCoord(j.errandDepartureLng);
      const tlat = numCoord(j.errandDestinationLat);
      const tlng = numCoord(j.errandDestinationLng);
      if (flat != null && flng != null && tlat != null && tlng != null) {
        lines.push({
          id: `errand_${j.id}`,
          kind: 'errand',
          segment: ERRAND_CATEGORY_CANONICAL,
          from: { lat: flat, lng: flng },
          to: { lat: tlat, lng: tlng },
        });
      }
    }
  }

  const activeMatch = new Set([
    '매칭중',
    '확정대기',
    '구인매칭진행',
    '구직매칭진행',
    '일당매칭진행',
    '아르바이트매칭진행',
    '일정협의중',
    '매칭확정',
  ]);
  const seekerByUserId = new Map();
  for (const j of lineSourceList || []) {
    if (!j || typeof j !== 'object') continue;
    if (String(j.type || '') !== 'seeker') continue;
    const uid = String(j.userId || j.authorUserId || '')
      .trim()
      .toLowerCase();
    if (uid) seekerByUserId.set(uid, j);
  }
  for (const p of lineSourceList || []) {
    if (!p || typeof p !== 'object' || p.isMatchHistory) continue;
    if (String(p.type || '') === 'seeker') continue;
    const st = String(p.status || '');
    if (!activeMatch.has(st)) continue;
    const uid = String(p.matchRequesterUserId || '')
      .trim()
      .toLowerCase();
    if (!uid) continue;
    const s = seekerByUserId.get(uid);
    if (!s) continue;
    const plat = numCoord(p.latitude);
    const plng = numCoord(p.longitude);
    const slat = numCoord(s.latitude);
    const slng = numCoord(s.longitude);
    if (plat == null || plng == null || slat == null || slng == null) continue;
    lines.push({
      id: `match_${p.id}_${s.id}`,
      kind: 'match',
      segment: String(p.matchSourcePage || p.employmentType || '구인'),
      from: { lat: plat, lng: plng },
      to: { lat: slat, lng: slng },
    });
  }

  return { stores, members, lines, serverTime: new Date().toISOString() };
}

/**
 * 메뉴별 격리 테이블 직접 조회 — 관제 API 전용 (전체 목록 스캔 대신 해당 테이블만 256건)
 * @param {string} segment
 * @param {object} deps
 * @param {() => object|null} deps.getRemoteConfigPool
 * @param {() => Promise<boolean>} deps.useMobileJobsIsolationStorage
 * @param {() => Promise<unknown[]>} deps.readJobsForPublicApi
 * @param {(mk: string) => string} deps.menuTableName
 * @param {(row: unknown) => unknown|null} deps.jobFromPgRow
 */
export async function readMonitorSegmentList(segment, deps) {
  const {
    getRemoteConfigPool,
    useMobileJobsIsolationStorage,
    readJobsForPublicApi,
    readJobsFile,
    applyPublicJobsOutputPipeline,
    menuTableName,
    jobFromPgRow,
  } = deps;
  try {
    const pool = getRemoteConfigPool();
    if (!pool) return [];
    const isolation = await useMobileJobsIsolationStorage(deps);
    if (!isolation) {
      return readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
    }
    const mk = MONITOR_SEGMENT_TO_MENU_KEY[segment] || 'recruit';
    const table = menuTableName(mk);
    const { rows } = await pool.query(
      `SELECT id, body, updated_at FROM ${table} ORDER BY updated_at DESC LIMIT 256`,
    );
    const out = [];
    for (const row of rows) {
      try {
        const j = jobFromPgRow(row);
        if (j) out.push(j);
      } catch (rowErr) {
        console.warn(`[monitor] ${segment} row parse failed`, rowErr);
      }
    }
    return out;
  } catch (e) {
    console.error('[monitor] readMonitorSegmentList', segment, e);
    return [];
  }
}
