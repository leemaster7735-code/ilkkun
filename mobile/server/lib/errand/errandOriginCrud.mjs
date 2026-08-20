/**
 * 심부름 원글 POST/PATCH/GET:id — mobile_jobs_errand 만.
 */
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { withGeneratedListingReceiptNo } from '../listingReceiptNo.mjs';
import { materializeJobListingMedia } from '../jobListingImageFiles.mjs';
import { assertListingFeePaid, consumeFeeCharge } from '../fee/feeChargeService.mjs';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { upsertJobToPostgres } from '../jobsDbOps.mjs';
import {
  buildGuinPostingOwnerFields as buildListingOwnerFields,
  collectOriginOwnerLoginIds,
  ensureOriginOwnerFields,
} from '../recruitOriginOwner.mjs';
import { enrichErrandJobGeocode } from '../geocode/errandGeocodeEnrich.mjs';
import { runErrandDispatchEngine } from './errandDispatchEngine.mjs';
import { prefetchErrandUiRouteForListing } from './errandUiRoute.mjs';
import { bindMenuRowDelete } from '../listingOwnerDelete.mjs';
import {
  getErrandJobById,
  insertErrandJob,
  updateErrandJob,
  deleteErrandJob,
  getErrandMatchById,
  deleteErrandMatch,
  deleteErrandMatchesForOrigin,
} from './errandOriginDbOps.mjs';

function makeUniqueId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function ownerRegDeps(registrationApi) {
  return {
    getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
  };
}

function afterErrandCreate(jobBody) {
  prefetchErrandUiRouteForListing(String(jobBody.id || '').trim());
  void enrichErrandJobGeocode(jobBody)
    .then(async (jobForDispatch) => {
      const hasDep =
        Number.isFinite(Number(jobForDispatch.errandDepartureLat)) &&
        Number.isFinite(Number(jobForDispatch.errandDepartureLng));
      if (hasDep) {
        try {
          await upsertJobToPostgres(jobForDispatch, {
            menuKey: 'errand',
            skipGeocodeEnrich: true,
          });
        } catch {
          /* ignore */
        }
      }
      return runErrandDispatchEngine(jobForDispatch);
    })
    .catch((e) => {
      console.warn('[errand:create] dispatch failed', e?.message || e);
    });
}

export function bindErrandOriginCrud(registrationApi) {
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
    const category = String(payload.category || '심부름').trim() || '심부름';
    let jobBody = withGeneratedListingReceiptNo({
      ...payload,
      ...ownerFields,
      id: jobId,
      type: 'posting',
      page: '심부름',
      matchSourcePage: '심부름',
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
      { menuKey: 'errand', category: jobBody.category, jobId, chargeId: payload.feeChargeId, loginId },
      feeCtx,
    );
    if (!feeGate.allowed) {
      console.warn('[errand:create] fee gate blocked', { jobId, code: feeGate.body?.code });
      return res.status(feeGate.status).json(feeGate.body);
    }

    await insertErrandJob(jobId, jobBody);
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, { targetId: jobId }).catch(() => {});
    }
    try {
      await invalidateJobsCache(jobBody, 'CUD', { reason: 'errand.create' });
    } catch (e) {
      console.warn('[errand:create] cache invalidate failed', e?.message || e);
    }
    try {
      afterErrandCreate(jobBody);
    } catch (e) {
      console.warn('[errand:create] afterCreate failed', e?.message || e);
    }
    return res.status(201).json({ success: true, item: jobBody });
  });

  const handlePatch = wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const { id } = req.params;
    let existing = await getErrandJobById(id);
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
      page: '심부름',
      matchSourcePage: '심부름',
      updatedAt: now,
    }).row;
    const { row: withMedia } = await materializeJobListingMedia(merged);
    merged = withMedia;
    await updateErrandJob(id, merged);
    try {
      await invalidateJobsCache(merged, 'CUD', { reason: 'errand.patch' });
    } catch {
      /* ignore */
    }
    return res.json({ success: true, item: merged });
  });

  const handleGetById = wrapAsyncRoute(async (req, res) => {
    const job = await getErrandJobById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Not found' });
    return res.json(job);
  });

  const handleDelete = bindMenuRowDelete(registrationApi, {
    getOriginById: getErrandJobById,
    getMatchById: getErrandMatchById,
    removeOrigin: deleteErrandJob,
    removeMatch: deleteErrandMatch,
    removeMatchesForOrigin: deleteErrandMatchesForOrigin,
    reason: 'errand.delete',
  });

  return { handleCreate, handlePatch, handleGetById, handleDelete };
}
