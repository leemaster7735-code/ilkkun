import express from 'express';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import {
  insertGuinJob,
  getGuinJobById,
  updateGuinJob,
  deleteGuinJob,
  getGuinMatchById,
  deleteGuinMatch,
  deleteGuinMatchesForOrigin,
} from '../guin/guinDbOps.mjs';
import { bindMenuRowDelete } from '../listingOwnerDelete.mjs';
import { readJobByIdFromPostgres } from '../jobsDbOps.mjs';
import {
  buildGuinPostingOwnerFields,
  collectOriginOwnerLoginIds,
  ensureOriginOwnerFields,
} from '../recruitOriginOwner.mjs';
import { assertListingFeePaid, consumeFeeCharge } from '../fee/feeChargeService.mjs';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';

function makeUniqueId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function ownerRegDeps(registrationApi) {
  return {
    getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
  };
}

/** 구인 — PG `mobile_jobs_guin` 전용 CRUD·매칭 라우터 */
export function createGuinRouter(crudHandlers) {
  const {
    handleGuinPublicListGet,
    recruitMenuMatchRouters,
    registrationApi,
  } = crudHandlers;
  const router = express.Router();
  const bannerMenuKey = 'guin';
  const handleDelete = bindMenuRowDelete(registrationApi, {
    getOriginById: getGuinJobById,
    getMatchById: getGuinMatchById,
    removeOrigin: deleteGuinJob,
    removeMatch: deleteGuinMatch,
    removeMatchesForOrigin: deleteGuinMatchesForOrigin,
    reason: 'guin.delete',
  });
  const router = express.Router();
  const bannerMenuKey = 'guin';

  router.use(createMenuBannerRouter(bannerMenuKey));

  if (recruitMenuMatchRouters?.guin) {
    router.use('/matches', recruitMenuMatchRouters.guin);
  }

  router.get('/', (req, res) => handleGuinPublicListGet(req, res, 'posting'));

  /**
   * PC 관리자 `fetchAdminJobsSplit` — 구인 테이블의 seeker 행만.
   * 반드시 `/:id` 보다 먼저 등록해야 `/seekers` 가 id 라우트로 잡혀 404 되지 않는다.
   */
  router.get('/seekers', (req, res) => handleGuinPublicListGet(req, res, 'seeker'));

  router.post('/', wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) {
      return res.status(401).json({ message: '로그인이 필요합니다.' });
    }

    const payload = req.body || {};
    const jobId = String(payload.id || makeUniqueId()).trim() || makeUniqueId();
    const ownerFields = await buildGuinPostingOwnerFields(loginId, payload, registrationApi);
    const now = Date.now();

    const jobBody = {
      ...payload,
      ...ownerFields,
      id: jobId,
      type: 'posting',
      page: '구인',
      matchSourcePage: '구인',
      category: String(payload.category || '구인').trim() || '구인',
      createdAt: payload.createdAt || now,
      updatedAt: now,
    };

    /** 등록비 게이트 — 관리자 등록비관리에 금액이 있으면 결제 없이는 등록 불가 */
    const feeCtx = {
      deps: { isRemoteConfigPostgres, getRemoteConfigPool },
      pool: getRemoteConfigPool(),
      registrationApi,
    };
    const feeGate = await assertListingFeePaid(
      {
        menuKey: 'guin',
        category: jobBody.category,
        jobId,
        chargeId: payload.feeChargeId,
        loginId,
      },
      feeCtx,
    );
    if (!feeGate.allowed) {
      console.warn('[guin:create] fee gate blocked', { jobId, code: feeGate.body?.code });
      return res.status(feeGate.status).json(feeGate.body);
    }

    await insertGuinJob(jobId, jobBody);
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, { targetId: jobId }).catch(() => {});
    }
    console.info(`[guin:create] id=${jobId} loginId=${loginId} authorUserId=${jobBody.authorUserId}`);
    if (invalidateJobsCache) {
      try {
        const inv = await invalidateJobsCache(jobBody, 'CUD', { reason: 'guin.create' });
        console.info(`[guin:create] invalidate result`, inv);
      } catch (e) {
        console.warn('[guin:create] cache invalidate failed', e?.message || e);
      }
    }
    res.status(201).json({ success: true, item: jobBody });
  }));

  router.get('/:id', wrapAsyncRoute(async (req, res) => {
    const { id } = req.params;
    let job = await getGuinJobById(id);
    if (!job) {
      try {
        job = await readJobByIdFromPostgres(id, { menuKey: 'guin' });
      } catch {
        job = null;
      }
    }
    if (!job) return res.status(404).json({ message: 'Not found' });
    res.json(job);
  }));

  router.patch('/:id', wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) {
      return res.status(401).json({ message: '로그인이 필요합니다.' });
    }
    const { id } = req.params;
    let existing = await getGuinJobById(id);
    if (!existing) return res.status(404).json({ message: 'Not found' });

    existing = await ensureOriginOwnerFields(existing, ownerRegDeps(registrationApi));
    const owners = collectOriginOwnerLoginIds(existing);
    if (owners.length && !owners.includes(String(loginId).trim().toLowerCase())) {
      return res.status(403).json({ message: '본인 등록 글만 수정할 수 있습니다.' });
    }

    const ownerFields = await buildGuinPostingOwnerFields(loginId, { ...existing, ...req.body }, registrationApi);
    const now = Date.now();
    const merged = {
      ...existing,
      ...req.body,
      ...ownerFields,
      id,
      type: 'posting',
      page: '구인',
      matchSourcePage: '구인',
      updatedAt: now,
    };

    await updateGuinJob(id, merged);
    if (invalidateJobsCache) {
      try {
        await invalidateJobsCache(merged, 'CUD', { reason: 'guin.patch' });
      } catch {
        /* ignore cache invalidate error */
      }
    }
    res.json({ success: true, item: merged });
  }));

  router.delete('/:id', handleDelete);

  return router;
}
