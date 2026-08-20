/**
 * 상품판매 원글 POST/PATCH/GET:id — mobile_jobs_auction 만.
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
  getAuctionJobById,
  insertAuctionJob,
  updateAuctionJob,
  deleteAuctionJob,
  getAuctionMatchById,
  deleteAuctionMatch,
  deleteAuctionMatchesForOrigin,
} from './auctionDbOps.mjs';

function makeUniqueId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function ownerRegDeps(registrationApi) {
  return {
    getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
  };
}

export function bindAuctionOriginCrud(registrationApi) {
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
    const category = String(payload.category || '상품판매').trim() || '상품판매';
    let jobBody = withGeneratedListingReceiptNo({
      ...payload,
      ...ownerFields,
      id: jobId,
      type: 'posting',
      page: '상품판매',
      matchSourcePage: '상품판매',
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
      { menuKey: 'auction', category: jobBody.category, jobId, chargeId: payload.feeChargeId, loginId },
      feeCtx,
    );
    if (!feeGate.allowed) {
      console.warn('[auction:create] fee gate blocked', { jobId, code: feeGate.body?.code });
      return res.status(feeGate.status).json(feeGate.body);
    }

    await insertAuctionJob(jobId, jobBody);
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, { targetId: jobId }).catch(() => {});
    }
    try {
      await invalidateJobsCache(jobBody, 'CUD', { reason: 'auction.create' });
    } catch (e) {
      console.warn('[auction:create] cache invalidate failed', e?.message || e);
    }
    return res.status(201).json({ success: true, item: jobBody });
  });

  const handlePatch = wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const { id } = req.params;
    let existing = await getAuctionJobById(id);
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
      type: 'posting',
      page: '상품판매',
      matchSourcePage: '상품판매',
      updatedAt: now,
    }).row;
    const { row: withMedia } = await materializeJobListingMedia(merged);
    merged = withMedia;
    await updateAuctionJob(id, merged);
    try {
      await invalidateJobsCache(merged, 'CUD', { reason: 'auction.patch' });
    } catch {
      /* ignore */
    }
    return res.json({ success: true, item: merged });
  });

  const handleGetById = wrapAsyncRoute(async (req, res) => {
    const job = await getAuctionJobById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Not found' });
    return res.json(job);
  });

  const handleDelete = bindMenuRowDelete(registrationApi, {
    getOriginById: getAuctionJobById,
    getMatchById: getAuctionMatchById,
    removeOrigin: deleteAuctionJob,
    removeMatch: deleteAuctionMatch,
    removeMatchesForOrigin: deleteAuctionMatchesForOrigin,
    reason: 'auction.delete',
  });

  return { handleCreate, handlePatch, handleGetById, handleDelete };
}
