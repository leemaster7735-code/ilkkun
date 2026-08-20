/**
 * 등록자(원글)·신청자 이름/로그인으로 매칭내역(MH) 행만 삭제 + 원글 상태 복구.
 */
import {
  recomputeOriginAfterAllMhRemoved,
} from './purgeAllMatchHistory.mjs';
import {
  normalizeLoginId,
  recomputeOriginFromRemainingMh,
} from './recruitApplicantMatchPurge.mjs';

function normName(s) {
  return String(s ?? '').replace(/\s+/g, '').trim();
}

function loginMatch(job, loginId) {
  const want = normalizeLoginId(loginId);
  if (!want) return false;
  const cands = [
    job?.matchRequesterUserId,
    job?.matchRequesterLoginId,
    job?.matchOriginAuthorUserId,
    job?.authorLoginId,
    job?.authorUserId,
    job?.userId,
    job?.loginId,
    job?.createdBy,
  ];
  return cands.some((c) => normalizeLoginId(c) === want);
}

function nameMatch(job, name) {
  const want = normName(name);
  if (!want) return false;
  const cands = [
    job?.matchRequesterName,
    job?.matchedPartner?.name,
    job?.matchOriginAuthorName,
    job?.name,
    job?.title,
    job?.storeName,
    job?.businessName,
  ];
  return cands.some((c) => normName(c) === want);
}

function isMatchHistoryRow(body) {
  return !!body && typeof body === 'object' && body.isMatchHistory === true;
}

function applicantMatches(job, applicantName, applicantLogin) {
  if (applicantLogin && loginMatch(job, applicantLogin)) return true;
  if (applicantName && nameMatch(job, applicantName)) return true;
  return false;
}

function ownerMatches(job, ownerName, ownerLogin) {
  if (ownerLogin && loginMatch(job, ownerLogin)) return true;
  if (ownerName && nameMatch(job, ownerName)) return true;
  return false;
}

function originForMh(list, mh) {
  const oid = String(mh?.matchOriginId || '').trim();
  if (!oid) return null;
  return list.find((j) => j && !j.isMatchHistory && String(j.id) === oid) || null;
}

function mhMatchesParties(mh, list, opts) {
  if (!isMatchHistoryRow(mh)) return false;
  if (!applicantMatches(mh, opts.applicantName, opts.applicantLogin)) return false;
  if (!opts.ownerName && !opts.ownerLogin) return true;
  const origin = originForMh(list, mh);
  return (
    ownerMatches(mh, opts.ownerName, opts.ownerLogin) ||
    (origin && ownerMatches(origin, opts.ownerName, opts.ownerLogin))
  );
}

/**
 * @param {object} opts
 * @param {string} [opts.ownerName]
 * @param {string} [opts.ownerLogin]
 * @param {string} [opts.applicantName]
 * @param {string} [opts.applicantLogin]
 * @param {boolean} [opts.dryRun]
 * @param {() => Promise<object[]>} opts.readJobsList
 * @param {(id: string) => Promise<void>} opts.deleteJob
 * @param {(job: object) => Promise<void>} opts.upsertJob
 */
export async function purgeMatchHistoryByParties(opts) {
  const ownerName = String(opts.ownerName || '').trim();
  const ownerLogin = String(opts.ownerLogin || '').trim();
  const applicantName = String(opts.applicantName || '').trim();
  const applicantLogin = String(opts.applicantLogin || '').trim();
  if (!applicantName && !applicantLogin) {
    throw new Error('applicantName 또는 applicantLogin 이 필요합니다.');
  }
  if (!ownerName && !ownerLogin) {
    throw new Error('ownerName 또는 ownerLogin 이 필요합니다.');
  }

  const dryRun = opts.dryRun === true;
  const list = await opts.readJobsList();
  if (!Array.isArray(list)) throw new Error('jobs list is not array');

  const toDelete = list.filter((j) =>
    mhMatchesParties(j, list, {
      ownerName,
      ownerLogin,
      applicantName,
      applicantLogin,
    }),
  );
  const deleteIds = new Set(toDelete.map((j) => String(j.id)));

  if (!dryRun) {
    for (const mh of toDelete) {
      await opts.deleteJob(String(mh.id));
    }
  }

  const remaining = list.filter((j) => !deleteIds.has(String(j.id)));
  const originIds = new Set(
    toDelete.map((j) => String(j.matchOriginId || '').trim()).filter(Boolean),
  );
  const patchedOrigins = [];

  for (const oid of originIds) {
    const origin = remaining.find(
      (j) => j && !j.isMatchHistory && String(j.id) === oid,
    );
    if (!origin) continue;
    const mhForOrigin = remaining.filter(
      (j) =>
        isMatchHistoryRow(j) && String(j.matchOriginId || '').trim() === oid,
    );
    const next =
      mhForOrigin.length > 0
        ? recomputeOriginFromRemainingMh(origin, mhForOrigin, {
            loginId: applicantLogin,
            userName: applicantName,
          })
        : recomputeOriginAfterAllMhRemoved(origin);
    patchedOrigins.push(next);
    if (!dryRun) await opts.upsertJob(next);
  }

  return {
    dryRun,
    removed: toDelete.length,
    originsPatched: patchedOrigins.length,
    sample: toDelete.map((j) => ({
      id: j.id,
      status: j.status,
      category: j.category,
      matchSourcePage: j.matchSourcePage,
      matchOriginId: j.matchOriginId,
      matchRequesterName: j.matchRequesterName,
      matchOriginAuthorName: j.matchOriginAuthorName,
      name: j.name,
    })),
  };
}
