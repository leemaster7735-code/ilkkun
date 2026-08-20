/**
 * 일당 원글 POST/PATCH/GET:id — mobile_jobs_daily 만.
 */
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { withGeneratedListingReceiptNo } from '../listingReceiptNo.mjs';
import { materializeJobListingMedia } from '../jobListingImageFiles.mjs';
import { assertListingFeePaid, consumeFeeCharge } from '../fee/feeChargeService.mjs';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import {
  buildGuinPostingOwnerFields as buildListingOwnerFields,
  collectOriginOwnerLoginIds,
  ensureOriginOwnerFields,
} from '../recruitOriginOwner.mjs';
import { bindMenuRowDelete } from '../listingOwnerDelete.mjs';
import {
  getDailyJobById,
  insertDailyJob,
  updateDailyJob,
  deleteDailyJob,
  getDailyMatchById,
  deleteDailyMatch,
  deleteDailyMatchesForOrigin,
} from './dailyDbOps.mjs';

function makeUniqueId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function ownerRegDeps(registrationApi) {
  return {
    getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
  };
}

export function bindDailyOriginCrud(registrationApi) {
  const handleCreate = wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

    const payload = req.body && typeof req.body === 'object' ? { ...req.body } : {};
    if (payload.isMatchHistory === true) {
      return res.status(400).json({ message: '매칭 내역은 이 경로로 등록할 수 없습니다.' });
    }

    const jobId = String(payload.id || makeUniqueId()).trim() || makeUniqueId();
    const ownerFields = await buildListingOwnerFields(loginId, payload, registrationApi);
    const now = Date.now();
    const category = String(payload.category || '일당').trim() || '일당';
    let jobBody = withGeneratedListingReceiptNo({
      ...payload,
      ...ownerFields,
      id: jobId,
      page: '일당',
      matchSourcePage: '일당',
      category,
      createdAt: payload.createdAt || now,
      updatedAt: now,
    }).row;
    const { row: withMedia } = await materializeJobListingMedia(jobBody);
    jobBody = withMedia;

    const feeCtx = {
      deps: { isRemoteConfigPostgres, getRemoteConfigPool },
      pool: getRemoteConfigPool(),
      registrationApi,
    };
    const feeGate = await assertListingFeePaid(
      { menuKey: 'daily', category: jobBody.category, jobId, chargeId: payload.feeChargeId, loginId },
      feeCtx,
    );
    if (!feeGate.allowed) {
      console.warn('[daily:create] fee gate blocked', { jobId, code: feeGate.body?.code });
      return res.status(feeGate.status).json(feeGate.body);
    }

    await insertDailyJob(jobId, jobBody);
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, { targetId: jobId }).catch(() => {});
    }
    try {
      await invalidateJobsCache(jobBody, 'CUD', { reason: 'daily.create' });
    } catch (e) {
      console.warn('[daily:create] cache invalidate failed', e?.message || e);
    }
    return res.status(201).json({ success: true, item: jobBody });
  });

  const handlePatch = wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const { id } = req.params;
    let existing = await getDailyJobById(id);
    if (!existing) return res.status(404).json({ message: 'Not found' });

    existing = await ensureOriginOwnerFields(existing, ownerRegDeps(registrationApi));
    const owners = collectOriginOwnerLoginIds(existing);
    if (owners.length && !owners.includes(String(loginId).trim().toLowerCase())) {
      return res.status(403).json({ message: '본인 등록 글만 수정할 수 있습니다.' });
    }

    const ownerFields = await buildListingOwnerFields(
      loginId,
      { ...existing, ...req.body },
      registrationApi,
    );
    const now = Date.now();
    let merged = withGeneratedListingReceiptNo({
      ...existing,
      ...req.body,
      ...ownerFields,
      id,
      page: '일당',
      matchSourcePage: '일당',
      updatedAt: now,
    }).row;
    const { row: withMedia } = await materializeJobListingMedia(merged);
    merged = withMedia;
    await updateDailyJob(id, merged);
    try {
      await invalidateJobsCache(merged, 'CUD', { reason: 'daily.patch' });
    } catch {
      /* ignore */
    }
    return res.json({ success: true, item: merged });
  });

  const handleGetById = wrapAsyncRoute(async (req, res) => {
    const job = await getDailyJobById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Not found' });
    return res.json(job);
  });

  const handleDelete = bindMenuRowDelete(registrationApi, {
    getOriginById: getDailyJobById,
    getMatchById: getDailyMatchById,
    removeOrigin: deleteDailyJob,
    removeMatch: deleteDailyMatch,
    removeMatchesForOrigin: deleteDailyMatchesForOrigin,
    reason: 'daily.delete',
  });

  return { handleCreate, handlePatch, handleGetById, handleDelete };
}
