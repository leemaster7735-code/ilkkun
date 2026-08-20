/**
 * 구인·구직·일당·아르바이트 — 특정 *신청자* 의 매칭내역(MH) 행 삭제 + 원글 상태 재계산.
 */

import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  RECRUIT_MENU_KEYS,
  recruitOriginIdleStatusForJobType,
} from './recruitUiCanonical.mjs';

const RECRUIT_MENUS = new Set(RECRUIT_MENU_KEYS);
const RECRUIT_CATEGORIES = new Set(RECRUIT_MENU_KEYS);

export function normalizeLoginId(id) {
  return String(id || '').trim().toLowerCase();
}

export function isRecruitMatchHistoryRow(body) {
  if (!body || typeof body !== 'object' || body.isMatchHistory !== true) return false;
  if (!String(body.matchOriginId || '').trim()) return false;
  const src = String(body.matchSourcePage || '').trim();
  if (RECRUIT_MENUS.has(src)) return true;
  const cat = String(body.category || '').trim();
  if (RECRUIT_CATEGORIES.has(cat)) return true;
  const t = String(body.type || '').trim();
  return t === 'posting' || t === 'seeker';
}

export function applicantMatchesRow(body, loginId, userName) {
  const uid = normalizeLoginId(loginId);
  const uname = String(userName || '').trim();
  if (!uid && !uname) return false;
  const reqUid = normalizeLoginId(body.matchRequesterUserId);
  const reqName = String(
    body.matchRequesterName || body.matchedPartner?.name || '',
  ).trim();
  if (uid && reqUid && uid === reqUid) return true;
  if (uname && reqName && uname === reqName) return true;
  /** 레거시 MH — authorUserId 에 신청자 id 가 들어간 경우 */
  const authorUid = normalizeLoginId(body.authorUserId || body.userId);
  if (uid && authorUid && uid === authorUid && body.isMatchHistory === true) return true;
  return false;
}

function isActiveRecruitMh(body) {
  const st = String(body.status || '').trim();
  if (
    body.matchLost === true ||
    st === RECRUIT_DB_STATUS.FAILED ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE
  ) {
    return false;
  }
  return RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) || st === '';
}

export function recomputeOriginFromRemainingMh(origin, mhRows, removedApplicant) {
  const activeMh = mhRows.filter((mh) => isActiveRecruitMh(mh));
  const total = Math.max(1, Number(origin.recruitTotal ?? 1));
  const nextCurrent = Math.min(total, activeMh.length);
  const resetStatus = recruitOriginIdleStatusForJobType(origin.type);
  const nextStatus =
    nextCurrent > 0 ? RECRUIT_DB_STATUS.ORIGIN_MATCHING : resetStatus;
  const nowIso = new Date().toISOString();

  const updated = {
    ...origin,
    recruitCurrent: nextCurrent,
    status: nextStatus,
    isMatching: nextCurrent > 0,
    updatedAt: nowIso,
  };

  if (nextCurrent === 0) {
    updated.matchedAt = undefined;
    updated.matchWindowExpiresAt = undefined;
    updated.matchedPartner = undefined;
    updated.matchRequesterName = undefined;
    updated.matchRequesterUserId = undefined;
    updated.matchOwnerWorkAt = undefined;
    updated.matchRequesterWorkAt = undefined;
    updated.ownerFinalOk = false;
    updated.requesterFinalOk = false;
    updated.agreedWorkAt = undefined;
    updated.ownerAttendanceOk = false;
    updated.requesterAttendanceOk = false;
  } else {
    const reqUid = normalizeLoginId(origin.matchRequesterUserId);
    const reqName = String(origin.matchRequesterName || '').trim();
    const removedUid = normalizeLoginId(removedApplicant.loginId);
    const removedName = String(removedApplicant.userName || '').trim();
    if (
      (removedUid && reqUid && removedUid === reqUid) ||
      (removedName && reqName && removedName === reqName)
    ) {
      updated.matchRequesterName = undefined;
      updated.matchRequesterUserId = undefined;
      updated.matchedPartner = undefined;
      updated.matchedAt = undefined;
      updated.matchWindowExpiresAt = undefined;
    }
  }

  return updated;
}

/**
 * @param {object} opts
 * @param {string} opts.loginId
 * @param {string} [opts.userName]
 * @param {string} [opts.matchSourcePage] — '구인' 등 (미지정 시 4메뉴 전체)
 * @param {boolean} [opts.dryRun]
 * @param {() => Promise<object[]>} opts.readJobsList
 * @param {(id: string) => Promise<void>} opts.deleteJob
 * @param {(job: object) => Promise<void>} opts.upsertJob
 */
export async function purgeRecruitMatchesForApplicant(opts) {
  const loginId = String(opts.loginId || '').trim();
  if (!loginId) throw new Error('loginId required');
  const userName = String(opts.userName || '').trim();
  const matchSourcePage = String(opts.matchSourcePage || '').trim();
  const dryRun = opts.dryRun === true;

  const list = await opts.readJobsList();
  if (!Array.isArray(list)) throw new Error('jobs list is not array');

  const toDelete = list.filter((j) => {
    if (!isRecruitMatchHistoryRow(j)) return false;
    if (matchSourcePage) {
      const src = String(j.matchSourcePage || j.category || '').trim();
      if (src !== matchSourcePage) return false;
    }
    return applicantMatchesRow(j, loginId, userName);
  });

  const deleteIds = new Set(toDelete.map((j) => String(j.id)));
  const originIds = new Set(
    toDelete.map((j) => String(j.matchOriginId || '').trim()).filter(Boolean),
  );

  if (!dryRun) {
    for (const mh of toDelete) {
      await opts.deleteJob(String(mh.id));
    }
  }

  const remaining = list.filter((j) => !deleteIds.has(String(j.id)));
  const patchedOrigins = [];

  for (const oid of originIds) {
    const origin = remaining.find(
      (j) => j && !j.isMatchHistory && String(j.id) === oid,
    );
    if (!origin) continue;
    const mhForOrigin = remaining.filter(
      (j) =>
        j?.isMatchHistory === true && String(j.matchOriginId || '').trim() === oid,
    );
    const next = recomputeOriginFromRemainingMh(origin, mhForOrigin, {
      loginId,
      userName,
    });
    const changed =
      Number(next.recruitCurrent) !== Number(origin.recruitCurrent) ||
      String(next.status || '') !== String(origin.status || '') ||
      !!next.isMatching !== !!origin.isMatching;
    if (!changed) continue;
    patchedOrigins.push(next);
    if (!dryRun) await opts.upsertJob(next);
  }

  return {
    dryRun,
    loginId,
    matchSourcePage: matchSourcePage || null,
    removed: toDelete.length,
    originsPatched: patchedOrigins.length,
    sample: toDelete.slice(0, 20).map((j) => ({
      id: j.id,
      matchOriginId: j.matchOriginId,
      matchSourcePage: j.matchSourcePage,
      status: j.status,
      matchRequesterUserId: j.matchRequesterUserId,
      matchRequesterName: j.matchRequesterName,
    })),
  };
}
