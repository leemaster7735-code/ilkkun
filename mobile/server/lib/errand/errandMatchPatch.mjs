/**
 * 심부름 매칭내역 PATCH + 신청자 원글 표시 PATCH — patchJobHandler 사용 금지.
 * 구인 lifecycle / 전 테이블 스캔 없음.
 */
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { assertJobWriteAllowed } from '../auth.mjs';
import { nowIso } from '../commonUtils.mjs';
import {
  normalizeJob,
  isErrandNegotiationOnlyPatch,
  isErrandNegotiationParticipant,
  isSelfDeclaredApplicantOriginPatch,
  ERRAND_NEGOTIATION_PATCH_KEYS,
  ERRAND_APPLICANT_ORIGIN_PATCH_KEYS,
} from '../jobUtils.mjs';
import { materializeJobListingMedia } from '../jobListingImageFiles.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { getRemoteConfigPool } from '../dbUtils.mjs';
import { jobForPublicApiResponse } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { findActiveErrandApplicantMatchRow } from './errandApplicantMatchLookup.mjs';
import { getErrandJobById, getErrandMatchById, updateErrandJob } from './errandOriginDbOps.mjs';
import { upsertErrandMatch } from './errandMatchWrite.mjs';

function pickAllowedPatch(body, allowedKeys) {
  const out = {};
  for (const key of Object.keys(body || {})) {
    if (key === 'id' || key === 'userId' || key === 'authorUserId') continue;
    if (allowedKeys.has(key)) out[key] = body[key];
  }
  return out;
}

/**
 * 원글이 있을 때 — 신청자 「매칭중」 표시만. 처리했으면 true.
 * @returns {Promise<boolean>}
 */
export async function tryErrandApplicantOriginPatch(req, res, origin, registrationApi) {
  const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
  if (!loginId) {
    res.status(401).json({ message: '로그인이 필요합니다.' });
    return true;
  }
  const decision = assertJobWriteAllowed({
    loginId,
    job: origin,
    req,
    routeLabel: 'PATCH /api/errand/:id origin',
  });
  if (decision.allowed) return false;

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (!isSelfDeclaredApplicantOriginPatch(origin, loginId, body)) return false;

  const proof = await findActiveErrandApplicantMatchRow(getRemoteConfigPool(), {
    originId: String(origin.id || req.params?.id || '').trim(),
    requesterLoginId: loginId,
  });
  if (!proof) return false;

  const patch = pickAllowedPatch(body, ERRAND_APPLICANT_ORIGIN_PATCH_KEYS);
  const merged = normalizeJob({
    ...origin,
    ...patch,
    id: origin.id,
    userId: origin.userId || origin.authorUserId,
    updatedAt: nowIso(),
  });
  const { row: nextRow } = await materializeJobListingMedia(merged);
  await updateErrandJob(String(origin.id), nextRow);
  try {
    await invalidateJobsCache(nextRow, 'MATCH', { reason: 'errand.origin.applicant-flag' });
  } catch {
    /* ignore */
  }
  console.log('[errand PATCH] applicant origin grant', { jobId: origin.id, loginId });
  res.json(jobForPublicApiResponse(nextRow));
  return true;
}

/**
 * @param {Record<string, unknown>} registrationApi
 */
export function bindErrandMatchPatch(registrationApi) {
  return wrapAsyncRoute(async (req, res) => {
    try {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ message: 'id 가 필요합니다.' });

    const job = await getErrandMatchById(id);
    if (!job) return res.status(404).json({ message: 'Not found' });

    const decision = assertJobWriteAllowed({
      loginId,
      job,
      req,
      routeLabel: 'PATCH /api/errand/:id match',
    });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (!decision.allowed) {
      const negotiationOnly = isErrandNegotiationOnlyPatch(body);
      const participant = isErrandNegotiationParticipant(job, loginId);
      let allowAsNegotiation = negotiationOnly && participant;
      let negotiationGrant = allowAsNegotiation ? 'stored_participant' : '';
      if (!allowAsNegotiation && negotiationOnly && job?.isMatchHistory === true) {
        const oid = String(job.matchOriginId || '').trim();
        if (oid) {
          const origin = await getErrandJobById(oid);
          if (origin && isErrandNegotiationParticipant(origin, loginId)) {
            allowAsNegotiation = true;
            negotiationGrant = 'mh_origin_owner';
          }
        }
      }
      if (!allowAsNegotiation) {
        const bodyKeys = Object.keys(body || {});
        const offending = bodyKeys.filter(
          (k) => k !== 'id' && k !== 'userId' && k !== 'authorUserId' && !ERRAND_NEGOTIATION_PATCH_KEYS.has(k),
        );
        console.log('[errand PATCH] negotiation gate', {
          jobId: id,
          loginId,
          bodyKeys,
          offending,
          negotiationOnly,
          participant,
        });
        return res.status(403).json({ message: '본인 등록 글만 수정할 수 있습니다.' });
      }
      console.log('[errand PATCH] negotiation grant', { jobId: id, loginId, grant: negotiationGrant });
    }

    const patch = { ...body };
    delete patch.id;
    delete patch.userId;
    delete patch.authorUserId;
    const merged = normalizeJob({
      ...job,
      ...patch,
      id: job.id,
      isMatchHistory: true,
      userId: job.userId || job.authorUserId || loginId,
    });
    const { row: nextRow } = await materializeJobListingMedia({ ...merged, updatedAt: nowIso() });
    await upsertErrandMatch(id, nextRow);
    const matchLike =
      patch.status != null ||
      patch.matchedAt != null ||
      patch.matchRequesterUserId != null ||
      patch.recruitCurrent != null ||
      patch.recruitCompletedCount != null;
    void invalidateJobsCache(nextRow, matchLike ? 'MATCH' : 'CUD', { reason: 'errand.mh.patch' });
    res.json(jobForPublicApiResponse(nextRow));
    } catch (e) {
      console.error('[errand PATCH match]', e);
      if (!res.headersSent) {
        res.status(500).json({ message: '저장에 실패했습니다.' });
      }
    }
  });
}
