import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import {
  readMenuMainBannerDoc,
  writeMenuMainBannerDoc,
  readMenuPageBannersMap,
  writeMenuPageBannersMap,
} from '../bannerDbOps.mjs';
import { broadcastBannersUpdate } from '../jobsEventsSse.mjs';

/**
 * 메뉴별 독립 배너 라우터 생성기.
 * 각 메뉴 라우터에서 `router.use(createMenuBannerRouter(menuKey))` 로 마운트.
 *
 * 생성되는 엔드포인트:
 *   GET  /mobile-banners/top
 *   GET  /mobile-banners/bottom
 *   PUT  /mobile-banners/top     (admin)
 *   PUT  /mobile-banners/bottom  (admin)
 *   GET  /mobile-page-banners
 *   PUT  /mobile-page-banners/:slotKey (admin)
 *   POST /mobile-page-banners/:slotKey (admin)
 */
export function createMenuBannerRouter(menuKey) {
  const router = express.Router();

  // --- 메인 상단 ---
  router.get('/mobile-banners/top', async (_req, res) => {
    try {
      const banners = await readMenuMainBannerDoc(menuKey, 'top');
      console.log(`[menuBannerRoutes:${menuKey}] GET /mobile-banners/top → ${banners.length} banners`);
      res.json({ banners });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] GET /mobile-banners/top error:`, e);
      res.status(500).json({ message: '상단 배너를 불러오지 못했습니다.' });
    }
  });

  router.put('/mobile-banners/top', requireAdminApi, async (req, res) => {
    try {
      const body = req.body;
      const list = Array.isArray(body?.banners) ? body.banners : Array.isArray(body) ? body : [];
      await writeMenuMainBannerDoc(menuKey, 'top', list);
      const banners = await readMenuMainBannerDoc(menuKey, 'top');
      broadcastBannersUpdate({ scope: 'menu_main_top', menuKey });
      res.json({ banners });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] PUT /mobile-banners/top error:`, e);
      res.status(500).json({ message: '상단 배너를 저장하지 못했습니다.' });
    }
  });

  // --- 메인 하단 ---
  router.get('/mobile-banners/bottom', async (_req, res) => {
    try {
      const banners = await readMenuMainBannerDoc(menuKey, 'bottom');
      console.log(`[menuBannerRoutes:${menuKey}] GET /mobile-banners/bottom → ${banners.length} banners`);
      res.json({ banners });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] GET /mobile-banners/bottom error:`, e);
      res.status(500).json({ message: '하단 배너를 불러오지 못했습니다.' });
    }
  });

  router.put('/mobile-banners/bottom', requireAdminApi, async (req, res) => {
    try {
      const body = req.body;
      const list = Array.isArray(body?.banners) ? body.banners : Array.isArray(body) ? body : [];
      await writeMenuMainBannerDoc(menuKey, 'bottom', list);
      const banners = await readMenuMainBannerDoc(menuKey, 'bottom');
      broadcastBannersUpdate({ scope: 'menu_main_bottom', menuKey });
      res.json({ banners });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] PUT /mobile-banners/bottom error:`, e);
      res.status(500).json({ message: '하단 배너를 저장하지 못했습니다.' });
    }
  });

  // --- 페이지 배너 맵 ---
  router.get('/mobile-page-banners', async (_req, res) => {
    try {
      const pages = await readMenuPageBannersMap(menuKey);
      const counts = Object.fromEntries(
        Object.entries(pages).map(([k, arr]) => [k, Array.isArray(arr) ? arr.length : 0]),
      );
      const total = Object.values(counts).reduce((s, n) => s + n, 0);
      console.log(`[menuBannerRoutes:${menuKey}] GET /mobile-page-banners → total=${total} counts=${JSON.stringify(counts)}`);
      res.json({ pages, _debug: { menuKey, counts } });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] GET /mobile-page-banners error:`, e);
      res.status(500).json({ message: '페이지 광고를 불러오지 못했습니다.' });
    }
  });

  const saveMenuPageBannersOneSlot = async (req, res) => {
    try {
      const slotKey = req.params.slotKey;
      const body = req.body;
      const list = Array.isArray(body?.banners) ? body.banners : Array.isArray(body) ? body : [];
      const current = await readMenuPageBannersMap(menuKey);
      current[slotKey] = list;
      await writeMenuPageBannersMap(menuKey, current);
      const pages = await readMenuPageBannersMap(menuKey);
      console.log(`[menuBannerRoutes:${menuKey}] SAVE /mobile-page-banners/${slotKey} → ${list.length} banners`);
      broadcastBannersUpdate({ scope: 'menu_page', menuKey, slot: slotKey });
      res.json({ pages });
    } catch (e) {
      console.error(`[menuBannerRoutes:${menuKey}] SAVE /mobile-page-banners/:slotKey error:`, e);
      const detail = e instanceof Error ? e.message : String(e);
      res.status(500).json({
        message: detail && !detail.includes('페이지 광고를 저장하지') ? detail : '페이지 광고를 저장하지 못했습니다.',
      });
    }
  };
  router.put('/mobile-page-banners/:slotKey', requireAdminApi, saveMenuPageBannersOneSlot);
  router.post('/mobile-page-banners/:slotKey', requireAdminApi, saveMenuPageBannersOneSlot);

  return router;
}
