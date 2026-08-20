import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import { pingRemoteConfigPool } from '../dbUtils.mjs';
import { resolveMobileAppReleasePayload } from '../mobileAppRelease.mjs';
import { readHomeMenuCountsForLogin } from '../home/homeMenuCounts.mjs';

export function createMiscRouter(deps) {
  const router = express.Router();
  const {
    PURGE_LISTING_RECEIPT_AUTH_REV,
    getListingCategoryRulesResolved,
    defaultListingCategoryRulesPayload,
    LISTING_CATEGORY_RULE_KEYS,
    buildListingPaymentPreviewResponse,
    saveListingCategoryRules,
    isRemoteConfigPostgres,
    getRemoteConfigPool,
    assertDbOnlyMode,
    readMatchPair,
    newMatchId,
    invalidateJobsCache,
    readJobsFile,
    ensureRemoteConfigMap,
    registrationApi,
  } = deps;

  const listingCategoryRulesDeps = { isRemoteConfigPostgres, getRemoteConfigPool };
  const listingCategoryRulesWriteDeps = { getRemoteConfigPool, assertDbOnlyMode };

  router.get('/health', async (_req, res) => {
    const body = {
      ok: true,
      service: 'ilkkun-mail-server',
      purgeListingReceiptAuthRev: PURGE_LISTING_RECEIPT_AUTH_REV,
    };
    if (isRemoteConfigPostgres()) {
      body.postgres = await pingRemoteConfigPool();
      if (!body.postgres.ok) body.ok = false;
    }
    res.status(body.ok ? 200 : 503).json(body);
  });

  router.get('/mobile/app-release', async (_req, res) => {
    try {
      const payload = await resolveMobileAppReleasePayload(ensureRemoteConfigMap);
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (e) {
      console.error('[GET /api/mobile/app-release]', e);
      res.status(500).json({ message: '앱 버전 정보를 불러오지 못했습니다.' });
    }
  });

  /** 공개 GET — 카테고리별 등록 노출일·등록비 (PC 관리자 PUT 과 동일 DB) */
  router.get('/mobile/listing-category-rules', async (_req, res) => {
    try {
      const payload = await getListingCategoryRulesResolved(listingCategoryRulesDeps);
      return res.json(payload);
    } catch (e) {
      console.error('[GET /api/mobile/listing-category-rules]', e);
      return res.json(defaultListingCategoryRulesPayload());
    }
  });

  router.put('/mobile/listing-category-rules', requireAdminApi, (req, res) =>
    saveListingCategoryRules(listingCategoryRulesWriteDeps, req, res),
  );
  router.post('/mobile/listing-category-rules', requireAdminApi, (req, res) =>
    saveListingCategoryRules(listingCategoryRulesWriteDeps, req, res),
  );

  async function handleListingPaymentPreview(req, res) {
    try {
      const categoryKey = String(req.query?.categoryKey || req.query?.id || '').trim();
      if (!categoryKey) {
        return res.status(400).json({ message: 'categoryKey required' });
      }
      const key = LISTING_CATEGORY_RULE_KEYS.includes(categoryKey) ? categoryKey : '구인';
      return res.json(await buildListingPaymentPreviewResponse(key, listingCategoryRulesDeps));
    } catch (e) {
      console.error('[GET listing-payment-preview]', e);
      return res.json(await buildListingPaymentPreviewResponse('구인', listingCategoryRulesDeps));
    }
  }

  router.get('/mobile/me/listing-payment-preview', handleListingPaymentPreview);
  /** 오타·구 라우트 호환 (`net` → `me`) */
  router.get('/mobile/net/listing-payment-preview', handleListingPaymentPreview);
  /** 구·오배포 클라이언트 호환 (`/api/jobs/listing-request-preview` → 결제 미리보기) */
  router.get('/jobs/listing-request-preview', handleListingPaymentPreview);
  router.get('/jobs/listing-payment-preview', handleListingPaymentPreview);

  router.get('/mobile/me/home-menu-counts', async (req, res) => {
    try {
      const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
      if (!loginId) return res.status(401).json({ counts: {} });
      const counts = await readHomeMenuCountsForLogin(loginId);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ counts });
    } catch (e) {
      console.warn('[GET /api/mobile/me/home-menu-counts]', e?.message || e);
      return res.json({ counts: {} });
    }
  });

  router.get('/mobile/me/monthly-flat-pass', (_req, res) => {
    try {
      res.json({ active: false, expiresAt: null });
    } catch (e) {
      console.error('[GET /api/mobile/me/monthly-flat-pass]', e);
      res.json({ active: false });
    }
  });

  /**
   * 매칭 신청·확정 stub — Spring 미배포 환경에서 클라이언트 `matchesRepo` 가 502/404 로 죽지 않게 id만 발급합니다.
   * 실제 매칭 상태(매칭중·확정대기 등)는 `PATCH /api/jobs/:id` 로 jobs.json 에 반영되므로,
   * 이 stub 은 식별자·진행 ack 용도이며, 향후 Spring 또는 별도 테이블로 옮길 때 같은 응답 형태만 유지하면 됩니다.
   */
  router.post('/match/request', async (req, res) => {
    try {
      const { jobId, requesterId } = readMatchPair(req);
      let originJob = null;
      if (jobId) {
        const list = await readJobsFile();
        originJob = list.find((j) => String(j?.id) === String(jobId)) || null;
      }
      void invalidateJobsCache(originJob, 'MATCH', { reason: 'match.request' });
      res.json({
        id: newMatchId(jobId),
        jobId,
        requesterId,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('[POST /api/match/request]', e);
      res.json({ id: newMatchId(''), status: 'PENDING' });
    }
  });

  router.post('/match/confirm', async (req, res) => {
    try {
      const j = req.body && typeof req.body === 'object' ? req.body : {};
      const q = req.query && typeof req.query === 'object' ? req.query : {};
      const matchId = String(j.matchId || q.matchId || '').trim();
      const confirmerId = String(j.confirmerId || q.confirmerId || '').trim();
      void invalidateJobsCache(null, 'MATCH', { reason: 'match.confirm' });
      res.json({
        id: matchId || newMatchId(''),
        confirmerId,
        status: 'CONFIRMED',
        confirmedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('[POST /api/match/confirm]', e);
      res.json({ status: 'CONFIRMED' });
    }
  });

  /** 레거시 stub — `ensureFiveMenuListRoutesAtStartup` 의 `GET /api/matches`·`/api/jobs/matches` 가 먼저 등록됨 */
  router.get('/matches/live', (_req, res) => {
    res.json({ seekers: [], employers: [] });
  });
  router.patch('/matches/:id/status', (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '').trim() || 'PENDING';
    res.json({ id, status, updatedAt: new Date().toISOString() });
  });

  return router;
}
