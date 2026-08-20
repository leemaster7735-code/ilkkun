/**
 * 부동산 매칭 확정·취소·완료 — /api/store-transfer/matches/*
 */
import express from 'express';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { normalizeLoginId, assertJobWriteAllowed } from '../auth.mjs';
import { normalizeJob, isErrandNegotiationParticipant } from '../jobUtils.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { broadcastRecruitMhSync } from '../jobsEventsSse.mjs';
import {
  getRemoteConfigPool,
  resolveJobsStorageFlags,
  isRemoteConfigPostgres,
} from '../dbUtils.mjs';
import {
  assertMatchFeePaid,
  consumeFeeCharge,
  refundMatchFeeForApplicantCancel,
} from '../fee/feeChargeService.mjs';
import { jobForPublicApiResponse } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { STORE_TRANSFER_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import {
  ensureOriginOwnerFields,
  pickOriginOwnerLoginIdForMhStamp,
} from '../recruitOriginOwner.mjs';
import { confirmStoreTransferMatchInTransaction } from './storeMatchConfirmPg.mjs';
import { cancelStoreTransferMatchInTransaction } from './storeMatchCancelPg.mjs';
import { completeStoreTransferMatchInTransaction } from './storeMatchCompletePg.mjs';
import { getStoreJobById, getStoreMatchById } from './storeDbOps.mjs';

const jobsStorageDeps = { getRemoteConfigPool };
const menuSpec = STORE_TRANSFER_MENU_SPEC;

async function readStoreRowById(id) {
  const sid = String(id || '').trim();
  if (!sid) return null;
  return (await getStoreMatchById(sid)) || (await getStoreJobById(sid));
}

export function createStoreMatchActionRouter(registrationApi) {
  const router = express.Router();

  router.post(
    '/confirm',
    wrapAsyncRoute(async (req, res) => {
      try {
        const loginId = registrationApi.getBearerLoginId(req);
        if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const originPatch = body.jobPatch || body.originServerPatch || {};
        const mhRaw = body.matchHistory || body.matchHistoryRow || {};
        const originId = String(body.originId || originPatch.id || mhRaw.matchOriginId || '').trim();
        if (!originId) return res.status(400).json({ message: 'originId 가 필요합니다.' });
        let origin = await getStoreJobById(originId);
        if (!origin || origin.isMatchHistory === true) {
          return res.status(404).json({ message: 'Not found' });
        }
        if (!String(origin.matchSourcePage || origin.page || '').trim()) {
          origin = {
            ...origin,
            page: menuSpec.sourcePage,
            matchSourcePage: menuSpec.sourcePage,
            category: String(origin.category || '').trim() || menuSpec.sourcePage,
          };
        }
        try {
          assertRecruitMenuRow(origin, menuSpec, 'origin');
        } catch {
          return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
        }
        origin = await ensureOriginOwnerFields(origin, {
          getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
        });
        const originOwnerLogin = pickOriginOwnerLoginIdForMhStamp(origin);
        if (originOwnerLogin && !String(mhRaw.matchOriginAuthorUserId || '').trim()) {
          mhRaw.matchOriginAuthorUserId = originOwnerLogin;
        }
        const applicantUid = normalizeLoginId(String(mhRaw.matchRequesterUserId || loginId || ''));
        if (applicantUid && !String(mhRaw.matchRequesterUserId || '').trim()) {
          mhRaw.matchRequesterUserId = applicantUid;
        }
        const decision = assertJobWriteAllowed({
          loginId,
          job: origin,
          req,
          routeLabel: 'POST /api/store-transfer/matches/confirm',
        });
        if (!decision.allowed) {
          const isMatchApplicant = Boolean(applicantUid) && applicantUid === normalizeLoginId(loginId);
          const participant = isErrandNegotiationParticipant(origin, loginId);
          if (!participant && !isMatchApplicant) {
            return res.status(403).json({ message: '매칭 신청 권한이 없습니다.' });
          }
        }
        const pool = getRemoteConfigPool();
        if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
        const feeCtx = {
          deps: { isRemoteConfigPostgres, getRemoteConfigPool },
          pool,
          registrationApi,
        };
        const feeGate = await assertMatchFeePaid(
          {
            menuKey: menuSpec.menuKey,
            category: origin.category,
            matchHistoryId: mhRaw.id,
            originId,
            chargeId: mhRaw.matchFeeChargeId,
            loginId: applicantUid || loginId,
          },
          feeCtx,
        );
        if (!feeGate.allowed) return res.status(feeGate.status).json(feeGate.body);
        const result = await confirmStoreTransferMatchInTransaction(pool, {
          originId,
          originPatch: normalizeJob({
            ...originPatch,
            id: originId,
            matchSourcePage: menuSpec.sourcePage,
            page: menuSpec.sourcePage,
          }),
          matchHistoryRow: normalizeJob({
            ...mhRaw,
            isMatchHistory: true,
            matchOriginId: originId,
            matchSourcePage: menuSpec.sourcePage,
            category: String(mhRaw.category || '').trim() || menuSpec.sourcePage,
            page: menuSpec.sourcePage,
          }),
          readJobById: readStoreRowById,
          storageFlags: await resolveJobsStorageFlags(jobsStorageDeps),
        });
        if (feeGate.charge) {
          void consumeFeeCharge(feeCtx.pool, feeGate.charge, {
            targetId: result.matchHistory?.id,
            originId,
          }).catch(() => {});
        }
        const mhPublic = jobForPublicApiResponse(result.matchHistory);
        const originPublic = jobForPublicApiResponse(result.origin);
        try {
          await invalidateJobsCache(result.origin, 'MATCH', { reason: 'store.match-confirm' });
        } catch {
          /* ignore */
        }
        broadcastRecruitMhSync({
          matchHistoryId: String(mhPublic?.id || result.matchHistory?.id || ''),
          matchHistory: mhPublic,
          origin: originPublic,
          reason: 'store.match-confirm',
        });
        res.json({ ok: true, origin: originPublic, matchHistory: mhPublic });
      } catch (e) {
        const msg = String(e?.message || e || '');
        if (msg === 'ORIGIN_NOT_FOUND') return res.status(404).json({ message: 'Not found' });
        if (msg === 'DUPLICATE_ACTIVE_MATCH') {
          return res.status(409).json({
            message: '이미 진행 중인 매칭 신청이 있습니다.',
            error: 'DUPLICATE_ACTIVE_MATCH',
          });
        }
        if (msg === 'MENU_SCOPE_MISMATCH') {
          return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
        }
        console.error('[store match-confirm]', e);
        res.status(500).json({ message: menuSpec.matchApplyFailMessage });
      }
    }),
  );

  router.post(
    '/cancel',
    wrapAsyncRoute(async (req, res) => {
      try {
        const loginId = registrationApi.getBearerLoginId(req);
        if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
        if (!mhId) return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
        const mhProbe = await getStoreMatchById(mhId);
        if (!mhProbe || mhProbe.isMatchHistory !== true) {
          return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
        }
        const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
        const originRow = originId ? await getStoreJobById(originId) : null;
        const originProbe = originRow || mhProbe;
        const originPatch = body.originPatch || body.jobPatch || {};
        const decision = assertJobWriteAllowed({
          loginId,
          job: mhProbe,
          req,
          routeLabel: 'POST /api/store-transfer/matches/cancel',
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
        const result = await cancelStoreTransferMatchInTransaction(pool, {
          matchHistoryId: mhId,
          originId,
          originPatch: normalizeJob({ ...originPatch, id: originId }),
          readJobById: readStoreRowById,
          storageFlags: await resolveJobsStorageFlags(jobsStorageDeps),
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
          await invalidateJobsCache(result.origin, 'MATCH', { reason: 'store.match-cancel' });
          await invalidateJobsCache(mhProbe, 'MATCH', { reason: 'store.match-cancel.mh' });
        } catch {
          /* ignore */
        }
        broadcastRecruitMhSync({
          matchHistoryId: String(result.matchHistoryId || mhId),
          origin: originPublic,
          cancelled: true,
          matchHistoryIdsToRemove: Array.isArray(result.matchHistoryIdsToRemove)
            ? result.matchHistoryIdsToRemove.map((id) => String(id || '').trim()).filter(Boolean)
            : [String(result.matchHistoryId || mhId)],
          reason: 'store.match-cancel',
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
        if (msg === 'MENU_SCOPE_MISMATCH') {
          return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
        }
        console.error('[store match-cancel]', e);
        res.status(500).json({ message: '매칭 취소에 실패했습니다.' });
      }
    }),
  );

  router.post(
    '/complete',
    wrapAsyncRoute(async (req, res) => {
      try {
        const loginId = registrationApi.getBearerLoginId(req);
        if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const mode = String(body.mode || '').trim() === 'final' ? 'final' : 'progress';
        const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
        if (!mhId) return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
        const mhProbe = await getStoreMatchById(mhId);
        if (!mhProbe || mhProbe.isMatchHistory !== true) {
          return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
        }
        const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
        const originRow = originId ? await getStoreJobById(originId) : null;
        const originProbe = originRow || mhProbe;
        const decision = assertJobWriteAllowed({
          loginId,
          job: mhProbe,
          req,
          routeLabel: 'POST /api/store-transfer/matches/complete',
        });
        if (!decision.allowed) {
          const originDecision = originRow
            ? assertJobWriteAllowed({
                loginId,
                job: originRow,
                req,
                routeLabel: 'POST /api/store-transfer/matches/complete.origin',
              })
            : { allowed: false };
          const participant =
            isErrandNegotiationParticipant(mhProbe, loginId) ||
            isErrandNegotiationParticipant(originProbe, loginId);
          if (!originDecision.allowed && !participant) {
            return res.status(403).json({ message: '진행 완료 권한이 없습니다.' });
          }
        }
        const pool = getRemoteConfigPool();
        if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
        const result = await completeStoreTransferMatchInTransaction(pool, {
          mode,
          matchHistoryId: mhId,
          originId,
          matchHistoryPatch: body.matchHistoryPatch || {},
          siblingPatches: Array.isArray(body.siblingPatches) ? body.siblingPatches : [],
          originPatch: body.originPatch || {},
          readJobById: readStoreRowById,
          storageFlags: await resolveJobsStorageFlags(jobsStorageDeps),
        });
        const mhPublic = jobForPublicApiResponse(result.matchHistory);
        const originPublic = result.origin ? jobForPublicApiResponse(result.origin) : null;
        try {
          if (result.origin) {
            await invalidateJobsCache(result.origin, 'MATCH', { reason: 'store.match-complete' });
          }
          if (result.matchHistory) {
            await invalidateJobsCache(result.matchHistory, 'MATCH', { reason: 'store.match-complete.mh' });
          }
        } catch {
          /* ignore */
        }
        broadcastRecruitMhSync({
          matchHistoryId: String(mhPublic?.id || mhId),
          matchHistory: mhPublic,
          origin: originPublic,
          reason: 'store.match-complete',
        });
        res.json({
          ok: true,
          origin: originPublic,
          matchHistory: mhPublic,
          siblings: Array.isArray(result.siblings)
            ? result.siblings.map((r) => jobForPublicApiResponse(r))
            : [],
        });
      } catch (e) {
        const msg = String(e?.message || e || '');
        if (msg === 'ORIGIN_NOT_FOUND' || msg === 'MATCH_HISTORY_NOT_FOUND') {
          return res.status(404).json({ message: 'Not found' });
        }
        if (msg === 'MENU_SCOPE_MISMATCH') {
          return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
        }
        console.error('[store match-complete]', e);
        res.status(500).json({ message: '진행 완료에 실패했습니다.' });
      }
    }),
  );

  return router;
}
