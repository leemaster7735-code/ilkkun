/**
 * 매칭내역(MH) 행 전부 삭제 + 연결된 원글(구인·구직 등) 모집 상태 초기화.
 */

import { recomputeOriginFromRemainingMh } from './recruitApplicantMatchPurge.mjs';
import { recruitOriginIdleStatusForJobType } from './recruitUiCanonical.mjs';

function isMatchHistoryRow(body) {
  return !!body && typeof body === 'object' && body.isMatchHistory === true;
}

/** 해당 원글에 남은 MH 가 없을 때 — 상황판·모집인원 표시 초기화 */
export function recomputeOriginAfterAllMhRemoved(origin) {
  if (!origin || typeof origin !== 'object') return origin;
  const resetStatus = recruitOriginIdleStatusForJobType(origin.type);
  const nowIso = new Date().toISOString();
  return {
    ...origin,
    recruitCurrent: 0,
    recruitCompletedCount: 0,
    status: resetStatus,
    isMatching: false,
    updatedAt: nowIso,
    matchedAt: undefined,
    matchWindowExpiresAt: undefined,
    matchedPartner: undefined,
    matchRequesterName: undefined,
    matchRequesterUserId: undefined,
    matchRequesterRole: undefined,
    matchOwnerWorkAt: undefined,
    matchRequesterWorkAt: undefined,
    ownerFinalOk: false,
    requesterFinalOk: false,
    agreedWorkAt: undefined,
    ownerAttendanceOk: false,
    requesterAttendanceOk: false,
    reviewEligible: false,
    errandCompletedAt: undefined,
  };
}

/**
 * @param {object} opts
 * @param {boolean} [opts.dryRun]
 * @param {() => Promise<object[]>} opts.readJobsList
 * @param {(id: string) => Promise<void>} opts.deleteJob
 * @param {(job: object) => Promise<void>} opts.upsertJob
 */
export async function purgeAllMatchHistory(opts) {
  const dryRun = opts.dryRun === true;
  const list = await opts.readJobsList();
  if (!Array.isArray(list)) throw new Error('jobs list is not array');

  const toDelete = list.filter((j) => isMatchHistoryRow(j));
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
        isMatchHistoryRow(j) && String(j.matchOriginId || '').trim() === oid,
    );
    const next =
      mhForOrigin.length > 0
        ? recomputeOriginFromRemainingMh(origin, mhForOrigin, {
            loginId: '',
            userName: '',
          })
        : recomputeOriginAfterAllMhRemoved(origin);
    const changed =
      Number(next.recruitCurrent) !== Number(origin.recruitCurrent) ||
      Number(next.recruitCompletedCount ?? 0) !==
        Number(origin.recruitCompletedCount ?? 0) ||
      String(next.status || '') !== String(origin.status || '') ||
      !!next.isMatching !== !!origin.isMatching;
    if (!changed) continue;
    patchedOrigins.push(next);
    if (!dryRun) await opts.upsertJob(next);
  }

  return {
    dryRun,
    removed: toDelete.length,
    originsPatched: patchedOrigins.length,
    sample: toDelete.slice(0, 25).map((j) => ({
      id: j.id,
      category: j.category,
      matchSourcePage: j.matchSourcePage,
      matchOriginId: j.matchOriginId,
      status: j.status,
      matchRequesterName: j.matchRequesterName,
    })),
  };
}
