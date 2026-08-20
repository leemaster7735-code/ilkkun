/**
 * 심부름 매칭 취소 POST /api/errand/matches/cancel
 */
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { normalizeLoginId, assertJobWriteAllowed } from '../auth.mjs';
import { normalizeJob, isErrandNegotiationParticipant } from '../jobUtils.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { broadcastRecruitMhSync } from '../jobsEventsSse.mjs';
import { getRemoteConfigPool, resolveJobsStorageFlags } from '../dbUtils.mjs';
import { refundMatchFeeForApplicantCancel } from '../fee/feeChargeService.mjs';
import { jobForPublicApiResponse } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { cancelErrandMatchInTransaction } from './errandMatchCancelPg.mjs';
import { getErrandJobById, getErrandMatchById } from './errandOriginDbOps.mjs';

const jobsStorageDeps = { getRemoteConfigPool };

async function readErrandRowById(id) {
  const sid = String(id || '').trim();
  if (!sid) return null;
  return (await getErrandMatchById(sid)) || (await getErrandJobById(sid));
}

export function bindErrandMatchCancel(registrationApi) {
  return wrapAsyncRoute(async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });

      const mhProbe = await getErrandMatchById(mhId);
      if (!mhProbe || mhProbe.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      const mhSt = String(mhProbe.status || '').trim();
      if (mhSt === '매칭완료' || Boolean(String(mhProbe.matchCompletedAt || '').trim())) {
        return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
      }
      const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
      const originRow = originId ? await getErrandJobById(originId) : null;
      const originProbe = originRow || mhProbe;
      const originPatch = body.originPatch || body.jobPatch || {};
      const decision = assertJobWriteAllowed({
        loginId,
        job: mhProbe,
        req,
        routeLabel: 'POST /api/errand/matches/cancel',
      });
      if (!decision.allowed) {
        const participant =
          isErrandNegotiationParticipant(mhProbe, loginId) ||
          isErrandNegotiationParticipant(originProbe, loginId);
        if (!participant) {
          return res.status(403).json({ message: '매칭 취소 권한이 없습니다.' });
        }
      }
      const pool = getRemoteConfigPool();
      if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
      const storageFlags = await resolveJobsStorageFlags(jobsStorageDeps);
      const result = await cancelErrandMatchInTransaction(pool, {
        matchHistoryId: mhId,
        originId,
        originPatch: normalizeJob({ ...originPatch, id: originId }),
        readJobById: readErrandRowById,
        storageFlags,
      });
      let feeRefund = null;
      const cancelUid = normalizeLoginId(String(loginId || ''));
      const applicantUid = normalizeLoginId(
        String(mhProbe.matchRequesterLoginId || mhProbe.matchRequesterUserId || ''),
      );
      if (cancelUid && applicantUid && cancelUid === applicantUid) {
        feeRefund = await refundMatchFeeForApplicantCancel(
          {
            originId,
            matchHistoryId: mhId,
            chargeId: mhProbe.matchFeeChargeId,
            applicantLoginId: cancelUid,
            reason: '매칭 신청 취소',
          },
          { pool, registrationApi },
        ).catch(() => null);
      }
      const originPublic = jobForPublicApiResponse(result.origin);
      try {
        await invalidateJobsCache(result.origin, 'MATCH', { reason: 'errand.match-cancel' });
        await invalidateJobsCache(mhProbe, 'MATCH', { reason: 'errand.match-cancel.mh' });
      } catch {
        /* ignore */
      }
      broadcastRecruitMhSync({
        matchHistoryId: String(result.matchHistoryId || mhId),
        matchHistory: jobForPublicApiResponse(mhProbe),
        origin: originPublic,
        cancelled: true,
        matchHistoryIdsToRemove: Array.isArray(result.matchHistoryIdsToRemove)
          ? result.matchHistoryIdsToRemove.map((id) => String(id || '').trim()).filter(Boolean)
          : [String(result.matchHistoryId || mhId)],
        reason: 'errand.match-cancel',
      });
      res.json({
        ok: true,
        origin: originPublic,
        matchHistoryId: result.matchHistoryId,
        cancelled: true,
        ...(feeRefund?.refunded
          ? { feeRefunded: true, feeRefundWon: feeRefund.amountWon, feeChargeId: feeRefund.chargeId }
          : {}),
      });
    } catch (e) {
      const msg = String(e?.message || e || '');
      if (msg === 'ORIGIN_NOT_FOUND' || msg === 'MATCH_HISTORY_NOT_FOUND') {
        return res.status(404).json({ message: 'Not found' });
      }
      if (msg === 'MATCH_ALREADY_FINALIZED') {
        return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
      }
      if (msg === 'MENU_SCOPE_MISMATCH') {
        return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
      }
      console.error('[errand match-cancel]', e);
      res.status(500).json({ message: '매칭 취소에 실패했습니다.' });
    }
  });
}
