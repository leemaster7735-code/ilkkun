/**
 * POST /api/jobs/purge-by-listing-receipt — 소유권·jobId·접수번호 정규화
 * @see mobile/server/index.mjs
 */

export const PURGE_LISTING_RECEIPT_AUTH_REV = 'v3-20260530-ultimate-cleanup';

export function normJobId(id) {
  return String(id ?? '').trim();
}

export function normMemberNo(v) {
  return String(v ?? '').trim();
}

/** 접수번호 비교 — 대시·공백·구분자 제거 후 uppercase (JSONB·클라이언트 표기 차이) */
export function normReceiptKey(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-–—_/\\.]+/g, '');
}

export function receiptKeysMatch(a, b) {
  const ka = normReceiptKey(a);
  const kb = normReceiptKey(b);
  if (!ka || !kb) return false;
  return ka === kb;
}

export function jobListingReceiptMatches(job, receiptQuery) {
  if (!job || !receiptQuery) return false;
  const stored = job.listingReceiptNo ?? job.listing_receipt_no;
  return receiptKeysMatch(stored, receiptQuery);
}

export function sameJobId(a, b) {
  const na = normJobId(a);
  const nb = normJobId(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const numA = Number(na);
  const numB = Number(nb);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA === numB) {
    return true;
  }
  return false;
}

/** Set membership with string/number id equivalence */
export function jobIdInSet(id, idSet) {
  const n = normJobId(id);
  if (!n) return false;
  if (idSet.has(n)) return true;
  for (const x of idSet) {
    if (sameJobId(x, n)) return true;
  }
  return false;
}

function looksLikeEmailLogin(v) {
  const s = String(v ?? '').trim();
  return s.includes('@');
}

/** JSONB number|string memberNo·레거시 userId(회원번호만 저장) 포함 */
export function jobMemberNoValues(job) {
  const fields = [
    job?.memberNo,
    job?.authorMemberNo,
    job?.employerMemberNo,
    job?.enterpriseMemberNo,
    job?.sellerMemberNo,
    job?.personalMemberNo,
    job?.memberNumber,
    job?.authorMemberNumber,
  ];
  for (const f of [job?.userId, job?.authorUserId, job?.authorLoginId]) {
    if (f == null || f === '') continue;
    if (!looksLikeEmailLogin(f)) fields.push(f);
  }
  return [
    ...new Set(fields.map((v) => normMemberNo(v)).filter(Boolean)),
  ];
}

export function bearerMemberNoMatchesJob(job, bearerMemberNo) {
  const mn = normMemberNo(bearerMemberNo);
  if (!mn) return false;
  return jobMemberNoValues(job).some((jv) => normMemberNo(jv) === mn);
}

export function buildRegistrantPseudoOriginFromMh(mh) {
  if (!mh || mh.isMatchHistory !== true) return null;
  return {
    id: mh.matchOriginId,
    userId: mh.matchOriginAuthorUserId,
    authorUserId: mh.matchOriginAuthorUserId,
    authorLoginId: mh.matchOriginAuthorLoginId,
    authorMemberNo: mh.authorMemberNo,
    memberNo: mh.memberNo,
    employerMemberNo: mh.employerMemberNo,
    enterpriseMemberNo: mh.enterpriseMemberNo,
    isMatchHistory: false,
  };
}

/**
 * 원글 DELETE 직후 DB에 원글이 없어도, MH 스냅샷으로 등록자 소유 추론
 */
export function registrantOwnsOriginViaMhRows(list, originId, assertJobWriteAllowed, ctx) {
  const oid = normJobId(originId);
  if (!oid) return false;
  for (const j of list) {
    if (!j || j.isMatchHistory !== true) continue;
    if (!sameJobId(j.matchOriginId, oid)) continue;
    const pseudo = buildRegistrantPseudoOriginFromMh(j);
    if (!pseudo) continue;
    const decision = assertJobWriteAllowed({ ...ctx, job: pseudo });
    if (decision.allowed) return true;
  }
  return false;
}

/**
 * 3단계: 원글·MH 모두 유실(고착) — 클라이언트 originJobId + 로그인 Bearer 있으면 강제 청소 권한
 */
export function allowUltimateGhostCleanup(originJobId, loginId, bearerMemberNo) {
  const oid = normJobId(originJobId);
  if (!oid) return false;
  const lid = String(loginId ?? '').trim();
  const mn = normMemberNo(bearerMemberNo);
  return Boolean(lid || mn);
}

export function applyUltimateGhostCleanupOwnership(owned, originJobId, loginId, bearerMemberNo) {
  const opt = normJobId(originJobId);
  if (!opt || jobIdInSet(opt, owned)) {
    return { applied: false, ultimateCleanup: false };
  }
  if (!allowUltimateGhostCleanup(opt, loginId, bearerMemberNo)) {
    return { applied: false, ultimateCleanup: false };
  }
  owned.add(opt);
  return { applied: true, ultimateCleanup: true };
}

/**
 * @param {object} deps
 * @returns {Promise<{ ownedOriginIds: Set<string>; ultimateCleanup: boolean }>}
 */
export async function resolveOwnedOriginIdsForPurge(deps) {
  const {
    list,
    seedOriginIds,
    optionalOriginId,
    loginId,
    bearerMemberNo,
    req,
    routeLabel,
    assertJobWriteAllowed,
    isAdminBearerRequest,
    readJobById,
  } = deps;

  const owned = new Set();
  let ultimateCleanup = false;
  const normalizedSeeds = new Set();
  for (const id of seedOriginIds) {
    const n = normJobId(id);
    if (n) normalizedSeeds.add(n);
  }

  if (isAdminBearerRequest(req)) {
    for (const id of normalizedSeeds) owned.add(id);
    const opt = normJobId(optionalOriginId);
    if (opt) owned.add(opt);
    return { ownedOriginIds: owned, ultimateCleanup: false };
  }

  const ctx = { loginId, req, routeLabel, bearerMemberNo };

  const tryClaimOriginRow = (originRow) => {
    if (!originRow || originRow.isMatchHistory === true) return;
    const id = normJobId(originRow.id);
    if (!id) return;
    const decision = assertJobWriteAllowed({ ...ctx, job: originRow });
    if (decision.allowed) owned.add(id);
  };

  const resolveOriginRow = async (oid) => {
    const nid = normJobId(oid);
    if (!nid) return null;
    let origin = list.find(
      (j) => j && j.isMatchHistory !== true && sameJobId(j.id, nid),
    );
    if (!origin && readJobById) {
      try {
        origin = await readJobById(nid);
      } catch {
        origin = null;
      }
    }
    return origin;
  };

  for (const nid of normalizedSeeds) {
    const origin = await resolveOriginRow(nid);
    if (origin) tryClaimOriginRow(origin);
    if (!jobIdInSet(nid, owned) && registrantOwnsOriginViaMhRows(list, nid, assertJobWriteAllowed, ctx)) {
      owned.add(nid);
    }
  }

  const opt = normJobId(optionalOriginId);
  if (opt && !jobIdInSet(opt, owned)) {
    const origin = await resolveOriginRow(opt);
    if (origin) tryClaimOriginRow(origin);
    if (!jobIdInSet(opt, owned) && registrantOwnsOriginViaMhRows(list, opt, assertJobWriteAllowed, ctx)) {
      owned.add(opt);
    }
  }

  const ghost = applyUltimateGhostCleanupOwnership(owned, opt, loginId, bearerMemberNo);
  if (ghost.ultimateCleanup) ultimateCleanup = true;

  return { ownedOriginIds: owned, ultimateCleanup };
}

export function collectSeedOriginIds(list, receiptNorm, optionalOriginId) {
  const seed = new Set();
  const opt = normJobId(optionalOriginId);
  for (const j of list) {
    if (!j || typeof j !== 'object') continue;
    const id = normJobId(j.id);
    if (!id) continue;
    const isOrigin = j.isMatchHistory !== true;
    const receiptHit = jobListingReceiptMatches(j, receiptNorm);
    if (isOrigin && (receiptHit || (opt && sameJobId(id, opt)))) {
      seed.add(id);
    }
    if (j.isMatchHistory === true && receiptHit && normJobId(j.matchOriginId)) {
      seed.add(normJobId(j.matchOriginId));
    }
  }
  if (opt) seed.add(opt);
  return seed;
}

/** purge 대상 행인지 (접수번호·seed·originJobId) */
export function purgeTargetRowHit(job, receiptNorm, seedOriginIds, optionalOriginId) {
  if (!job) return false;
  const id = normJobId(job.id);
  const oid = normJobId(job.matchOriginId);
  const receiptHit = jobListingReceiptMatches(job, receiptNorm);
  return (
    receiptHit ||
    (id && jobIdInSet(id, seedOriginIds)) ||
    (oid && jobIdInSet(oid, seedOriginIds)) ||
    (optionalOriginId &&
      (sameJobId(id, optionalOriginId) || sameJobId(oid, optionalOriginId)))
  );
}
