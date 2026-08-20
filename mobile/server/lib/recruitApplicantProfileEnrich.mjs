/**
 * GET /api/jobs — 구인 매칭내역(MH) 개인 신청자 증명사진 보강.
 * 레거시 MH 가 원글 storeMainPhoto 를 image 로 복사한 경우 accounts.profile 에서 덮어씁니다.
 */

import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  recruitOriginIdleStatusForJobType,
} from './recruitUiCanonical.mjs';
import { recruitMhPairBaseId } from './match/recruitMhViewerRows.mjs';

function normalizeLoginId(raw) {
  return String(raw || '').trim().toLowerCase();
}

function proofPhotoFromProfile(p) {
  if (!p || typeof p !== 'object') return '';
  const imgs = p.images && typeof p.images === 'object' && !Array.isArray(p.images) ? p.images : {};
  const candidates = [
    imgs.profile,
    imgs.idPhoto,
    imgs.certificate,
    imgs.proofPhoto,
    p.profileImageUrl,
    p.profilePhotoUrl,
    p.profilePhoto,
    p.photoUrl,
    p.idPhoto,
    p.proofPhoto,
    p.certificatePhoto,
    p.certificate,
    p.image,
  ];
  for (const x of candidates) {
    const s = String(x ?? '').trim();
    if (s) return s;
  }
  return '';
}

function isCorpApplicantRole(roleRaw) {
  const r = String(roleRaw || '').trim();
  const upper = r.toUpperCase();
  if (upper === 'EMPLOYER' || upper.includes('EMPLOY')) return true;
  return r === '기업회원';
}

/**
 * @param {unknown[]} jobs
 * @param {Record<string, { profile?: Record<string, unknown> }>} accounts
 * @returns {unknown[]}
 */
function profileAverageRatingFromAccount(acc) {
  if (!acc || typeof acc !== 'object') return null;
  const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
  const raw = p.averageRating ?? p.avgRating ?? p.ratingAvg ?? p.rating ?? p.reviewAverage;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(Math.min(5, n) * 10) / 10;
}

function applicantNameFromAccount(acc) {
  if (!acc || typeof acc !== 'object') return '';
  const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
  return String(
    p.name || acc.name || p.realName || p.memberName || '',
  ).trim();
}

/**
 * MH·원글 — matchRequesterUserId 로 가입 성명·증명사진 보강 (관리자 실시간매칭·목록)
 */
export function enrichRecruitApplicantIdentityFromAccounts(jobs, accounts) {
  if (!Array.isArray(jobs) || !accounts || typeof accounts !== 'object') return jobs;
  return jobs.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const reqUid = String(row.matchRequesterUserId || '').trim();
    if (!reqUid) return row;
    const lid = normalizeLoginId(reqUid);
    const acc = accounts[lid] || accounts[reqUid];
    if (!acc) return row;
    const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const legalName = applicantNameFromAccount(acc);
    const photo = proofPhotoFromProfile(p);
    const role = String(row.matchRequesterRole || acc.role || 'Worker').trim();
    let next = row;
    let changed = false;
    const curName = String(row.matchRequesterName || row.matchedPartner?.name || '').trim();
    if (legalName && (!curName || curName === '신청자')) {
      next = {
        ...next,
        matchRequesterName: legalName,
        matchedPartner: {
          ...(next.matchedPartner && typeof next.matchedPartner === 'object'
            ? next.matchedPartner
            : { role }),
          name: legalName,
          role,
        },
      };
      changed = true;
    }
    if (photo) {
      const curImg = String(
        next.matchRequesterPhotoUrl || next.matchedPartner?.image || next.image || '',
      ).trim();
      if (!curImg || curImg.includes('pravatar.cc') || curImg.includes('unsplash.com')) {
        next = {
          ...next,
          matchRequesterPhotoUrl: photo,
          image: photo,
          matchedPartner: {
            ...(next.matchedPartner && typeof next.matchedPartner === 'object'
              ? next.matchedPartner
              : { name: legalName || curName || '신청자', role }),
            image: photo,
          },
        };
        changed = true;
      }
    }
    const memberNo = String(p.memberNo || p.member_no || '').trim();
    if (memberNo && !String(next.matchRequesterMemberNo || '').trim()) {
      next = { ...next, matchRequesterMemberNo: memberNo };
      changed = true;
    }
    const applicantAvg = profileAverageRatingFromAccount(acc);
    if (applicantAvg != null) {
      const hasApplicantRating = (v) => {
        if (v == null || v === '') return false;
        const n = Number.parseFloat(String(v));
        return Number.isFinite(n) && n >= 0;
      };
      if (!hasApplicantRating(next.applicantRating) && !hasApplicantRating(next.matchRequesterRating)) {
        next = { ...next, applicantRating: applicantAvg, matchRequesterRating: applicantAvg };
        changed = true;
      }
    }
    return changed ? next : row;
  });
}

function isActiveRecruitMhForOriginEnrich(row) {
  if (!row || typeof row !== 'object' || row.isMatchHistory !== true) return false;
  if (!String(row.matchOriginId || '').trim()) return false;
  if (row.matchLost === true) return false;
  const st = String(row.status || '').trim();
  if (
    st === RECRUIT_DB_STATUS.FAILED ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === RECRUIT_DB_STATUS.CANCELLED ||
    st === RECRUIT_DB_STATUS.CANCELLED_SHORT
  ) {
    return false;
  }
  return (
    RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) ||
    st === '' ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCHING
  );
}

function stampOriginMatchingStateFromActiveMh(origin, activeCount, mh) {
  const total = Math.max(1, Number(origin.recruitTotal ?? 1));
  const isPosting =
    String(origin.type || '').trim() === 'posting' || String(origin.type || '').trim() === '';
  const nextCurrent = isPosting
    ? Math.max(Number(origin.recruitCurrent ?? 0), activeCount)
    : Math.min(total, Math.max(Number(origin.recruitCurrent ?? 0), activeCount));
  const idle = recruitOriginIdleStatusForJobType(origin.type);
  const nextStatus =
    nextCurrent > 0 ? RECRUIT_DB_STATUS.ORIGIN_MATCHING : String(origin.status || '').trim() || idle;
  const mhId = mh ? String(mh.id || '').trim() : '';
  const windowEnd = mh?.matchWindowExpiresAt || origin.matchWindowExpiresAt;
  const merged = {
    ...origin,
    recruitCurrent: nextCurrent,
    isMatching: nextCurrent > 0,
    status: nextCurrent > 0 ? RECRUIT_DB_STATUS.ORIGIN_MATCHING : nextStatus,
    matchHistoryId: mhId || origin.matchHistoryId,
    activeMatchHistoryId: mhId || origin.activeMatchHistoryId,
    ...(windowEnd ? { matchWindowExpiresAt: windowEnd } : {}),
    ...(mh?.matchedAt != null ? { matchedAt: mh.matchedAt } : {}),
  };
  if (!mh) return merged;
  return {
    ...merged,
    matchRequesterName: mh.matchRequesterName || origin.matchRequesterName,
    matchRequesterUserId: mh.matchRequesterUserId || origin.matchRequesterUserId,
    matchRequesterRole: mh.matchRequesterRole || origin.matchRequesterRole,
    matchRequesterPhotoUrl: mh.matchRequesterPhotoUrl || origin.matchRequesterPhotoUrl,
    matchedPartner: mh.matchedPartner || origin.matchedPartner,
    applicantRating: origin.applicantRating ?? mh.applicantRating ?? mh.matchRequesterRating,
    matchRequesterRating: origin.matchRequesterRating ?? mh.matchRequesterRating ?? mh.applicantRating,
  };
}

/** 구인 원글에 연결 MH 의 신청자 스냅샷·매칭중 상태 병합 — 모바일 목록과 동일 집계 */
export function attachActiveApplicantFromMatchHistory(jobs) {
  if (!Array.isArray(jobs)) return jobs;
  /** @type {Map<string, { pairs: Set<string>, count: number, latest: Record<string, unknown> | null }>} */
  const activeMhByOrigin = new Map();
  /** @type {Map<string, Set<string>>} */
  const activeMhByReceipt = new Map();
  for (const row of jobs) {
    if (!isActiveRecruitMhForOriginEnrich(row)) continue;
    const oid = String(row.matchOriginId || '').trim();
    const receipt = String(row.listingReceiptNo || '').trim();
    const pairBase = recruitMhPairBaseId(String(row.id || ''));
    if (oid) {
      const prev = activeMhByOrigin.get(oid) || { pairs: new Set(), count: 0, latest: null };
      if (pairBase && prev.pairs.has(pairBase)) {
        activeMhByOrigin.set(oid, prev);
      } else {
        if (pairBase) prev.pairs.add(pairBase);
        prev.count += 1;
        const prevTs = prev.latest?.matchedAt != null ? Number(prev.latest.matchedAt) : 0;
        const curTs = row.matchedAt != null ? Number(row.matchedAt) : 0;
        const rowIsOwner = String(row.id || '').endsWith('__own');
        const prevIsOwner = prev.latest ? String(prev.latest.id || '').endsWith('__own') : false;
        if (!prev.latest) prev.latest = row;
        else if (prevIsOwner && !rowIsOwner) prev.latest = row;
        else if (!prevIsOwner && rowIsOwner) {
          /* keep applicant base row for countdown SSOT */
        } else if (curTs >= prevTs) prev.latest = row;
        activeMhByOrigin.set(oid, prev);
      }
    }
    if (receipt) {
      const set = activeMhByReceipt.get(receipt) || new Set();
      if (pairBase) set.add(pairBase);
      else set.add(String(row.id || ''));
      activeMhByReceipt.set(receipt, set);
    }
  }
  if (activeMhByOrigin.size === 0 && activeMhByReceipt.size === 0) return jobs;
  return jobs.map((row) => {
    if (!row || typeof row !== 'object' || row.isMatchHistory === true) return row;
    const oid = String(row.id || '').trim();
    const receipt = String(row.listingReceiptNo || '').trim();
    let activeCount = Math.max(0, Number(row.recruitCurrent ?? 0));
    let mh = null;
    if (oid && activeMhByOrigin.has(oid)) {
      const entry = activeMhByOrigin.get(oid);
      activeCount = Math.max(activeCount, entry.count);
      mh = entry.latest;
    } else if (receipt && activeMhByReceipt.has(receipt)) {
      activeCount = Math.max(activeCount, activeMhByReceipt.get(receipt).size);
    }
    if (activeCount <= 0 && !mh) return row;
    const merged = stampOriginMatchingStateFromActiveMh(row, activeCount, mh);
    const hasName = String(merged.matchRequesterName || merged.matchedPartner?.name || '').trim();
    const mhId = mh ? String(mh.id || '').trim() : '';
    const alreadyLinked =
      hasName &&
      hasName !== '신청자' &&
      String(row.matchHistoryId || '') === String(merged.matchHistoryId || '') &&
      String(row.matchRequesterUserId || '') === String(merged.matchRequesterUserId || '') &&
      Number(row.recruitCurrent ?? 0) >= activeCount &&
      row.isMatching === merged.isMatching;
    if (alreadyLinked && !mhId) return row;
    if (alreadyLinked && mhId) return merged;
    if (hasName && hasName !== '신청자' && !mhId && activeCount <= 0) return row;
    return merged;
  });
}

export function enrichRecruitMatchHistoryApplicantPhotos(jobs, accounts) {
  if (!Array.isArray(jobs) || !accounts || typeof accounts !== 'object') return jobs;
  return jobs.map((row) => {
    if (!row || typeof row !== 'object') return row;
    if (row.isMatchHistory !== true) return row;
    const role = String(row.matchRequesterRole || row.matchedPartner?.role || '').trim();
    if (isCorpApplicantRole(role)) return row;
    const reqUid = String(row.matchRequesterUserId || '').trim();
    if (!reqUid) return row;
    const lid = normalizeLoginId(reqUid);
    const acc = accounts[lid] || accounts[reqUid];
    if (!acc) return row;
    const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const photo = proofPhotoFromProfile(p);
    if (!photo) return row;
    const next = { ...row };
    const existing = String(
      next.matchRequesterPhotoUrl || next.matchedPartner?.image || next.image || '',
    ).trim();
    if (existing === photo) return row;
    next.matchRequesterPhotoUrl = photo;
    next.image = photo;
    const mp =
      next.matchedPartner && typeof next.matchedPartner === 'object'
        ? { ...next.matchedPartner }
        : { name: String(next.matchRequesterName || '').trim() || '신청자', role };
    mp.image = photo;
    next.matchedPartner = mp;
    delete next.storeMainPhoto;
    delete next.storeExtraPhotos;
    delete next.sellerStorePhoto;
    return next;
  });
}
