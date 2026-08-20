/**
 * 수수료(등록비·매칭비) 라우터.
 *
 *  GET  /api/mobile/match-fee-rules        공개 — 관리자 「모바일매칭비용」 설정
 *  PUT  /api/mobile/match-fee-rules        관리자 저장 (POST 도 허용 — 구 클라이언트 호환)
 *  GET  /api/mobile/me/fee-quote           회원 — 결제창 견적(금액·부가세·합계·잔액)
 *  POST /api/mobile/me/fee-charge          회원 — 포인트 결제(멱등)
 *  GET  /api/admin/fee-charges             관리자 — 정산 목록·집계
 */
import express from 'express';

import { requireAdminApi } from '../auth.mjs';
import {
  defaultMatchFeeRulesPayload,
  getMatchFeeRulesResolved,
  saveMatchFeeRules,
} from '../fee/matchFeeRulesUtils.mjs';
import {
  chargeFee,
  quoteFee,
  resolveFeeCategoryKey,
} from '../fee/feeChargeService.mjs';
import { feeChargesTableReady, listFeeCharges } from '../fee/feeChargeStore.mjs';

export function createFeeRouter(deps) {
  const router = express.Router();
  const { registrationApi, isRemoteConfigPostgres, getRemoteConfigPool, assertDbOnlyMode } = deps;

  const configDeps = { isRemoteConfigPostgres, getRemoteConfigPool };
  const writeDeps = { getRemoteConfigPool, assertDbOnlyMode };
  const ctx = () => ({
    deps: configDeps,
    pool: typeof getRemoteConfigPool === 'function' ? getRemoteConfigPool() : null,
    registrationApi,
  });

  router.get('/mobile/match-fee-rules', async (_req, res) => {
    try {
      return res.json(await getMatchFeeRulesResolved(configDeps));
    } catch (e) {
      console.error('[GET /api/mobile/match-fee-rules]', e);
      return res.json(defaultMatchFeeRulesPayload());
    }
  });

  router.put('/mobile/match-fee-rules', requireAdminApi, (req, res) =>
    saveMatchFeeRules(writeDeps, req, res),
  );
  router.post('/mobile/match-fee-rules', requireAdminApi, (req, res) =>
    saveMatchFeeRules(writeDeps, req, res),
  );

  function readFeeInput(src) {
    const kind = String(src?.kind || 'listing').trim() === 'match' ? 'match' : 'listing';
    const categoryKey = resolveFeeCategoryKey({
      menuKey: src?.menuKey || src?.menu,
      category: src?.category || src?.categoryKey || src?.menuKey || src?.menu,
    });
    return {
      kind,
      categoryKey,
      targetId: String(src?.targetId || src?.jobId || src?.id || '').trim(),
      originId: String(src?.originId || src?.matchOriginId || '').trim(),
    };
  }

  router.get('/mobile/me/fee-quote', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '앱 로그인이 필요합니다.' });
      const input = readFeeInput(req.query);
      if (!input.categoryKey) {
        return res.status(400).json({ message: '메뉴 구분(menuKey)이 필요합니다.' });
      }
      const quote = await quoteFee({ ...input, loginId }, ctx());
      res.setHeader('Cache-Control', 'no-store');
      return res.json(quote);
    } catch (e) {
      console.error('[GET /api/mobile/me/fee-quote]', e);
      return res.status(500).json({ message: '결제 금액을 불러오지 못했습니다.' });
    }
  });

  router.post('/mobile/me/fee-charge', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '앱 로그인이 필요합니다.' });
      const input = readFeeInput(req.body);
      if (!input.categoryKey) {
        return res.status(400).json({ message: '메뉴 구분(menuKey)이 필요합니다.' });
      }
      const result = await chargeFee({ ...input, loginId }, ctx());
      if (!result.ok) {
        const status = result.code === 'INSUFFICIENT_POINT' ? 402 : 400;
        return res.status(status).json({
          code: result.code,
          message: result.message,
          ...(result.quote ? { quote: result.quote } : {}),
        });
      }
      return res.json({
        ok: true,
        charge: result.charge,
        balanceWon: result.balanceWon,
        ...(result.reused ? { reused: true } : {}),
        ...(result.free ? { free: true } : {}),
      });
    } catch (e) {
      console.error('[POST /api/mobile/me/fee-charge]', e);
      return res.status(500).json({ message: '결제 처리에 실패했습니다.' });
    }
  });

  router.get('/admin/fee-charges', requireAdminApi, async (req, res) => {
    try {
      const pool = typeof getRemoteConfigPool === 'function' ? getRemoteConfigPool() : null;
      if (!pool || !(await feeChargesTableReady(pool))) {
        return res.json({ rows: [], summary: [], tableReady: false });
      }
      const out = await listFeeCharges(pool, {
        fromYmd: req.query.from,
        toYmd: req.query.to,
        kind: req.query.kind,
        menuKey: req.query.menuKey,
        loginId: req.query.loginId,
        limit: req.query.limit,
      });
      return res.json({
        ...out,
        tableReady: true,
        fromYmd: String(req.query.from || '') || undefined,
        toYmd: String(req.query.to || '') || undefined,
      });
    } catch (e) {
      console.error('[GET /api/admin/fee-charges]', e);
      return res.status(500).json({ message: '정산 내역을 불러오지 못했습니다.' });
    }
  });

  return router;
}
