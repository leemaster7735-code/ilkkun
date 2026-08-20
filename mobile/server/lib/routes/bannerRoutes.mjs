import express from 'express';
import path from 'path';
import { requireAdminApi } from '../auth.mjs';
import {
  readSplitBannerFile,
  writeTopBannersFile,
  writeBottomBannersFile,
  readMobileBannersFile,
  writeMobileBannersFile,
  readPageBannersMap,
  writePageBannersMap,
  resolveMobileAdBannerDataUrlById,
} from '../bannerDbOps.mjs';
import { isBannerDataUrl, mobileAdUploadFileExists } from '../bannerImageFiles.mjs';
import {
  normalizeMobileBanner,
  PAGE_BANNER_SLOT_KEYS,
  canonicalPageBannerKey,
  useMobileAdsRelationalStorage,
} from '../bannerUtils.mjs';
import { getRemoteConfigPool } from '../dbUtils.mjs';
import { broadcastBannersUpdate } from '../jobsEventsSse.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const MOBILE_BANNERS_TOP_FILE = path.join(DATA_DIR, 'mobile-banners-top.json');
const MOBILE_BANNERS_BOTTOM_FILE = path.join(DATA_DIR, 'mobile-banners-bottom.json');

const router = express.Router();

// --- 모바일 상·하단 광고 ---
router.get('/mobile-banners/top', async (_req, res) => {
  try {
    const banners = await readSplitBannerFile(MOBILE_BANNERS_TOP_FILE, 'top');
    console.log(`[bannerRoutes] GET /mobile-banners/top → ${banners.length} banners`);
    res.json({ banners });
  } catch (e) {
    console.error('[bannerRoutes] GET /mobile-banners/top error:', e);
    res.status(500).json({ message: '상단 배너를 불러오지 못했습니다.' });
  }
});

const saveTopMobileBanners = async (req, res) => {
  try {
    const body = req.body?.banners;
    if (!Array.isArray(body)) {
      return res.status(400).json({ message: 'body.banners 배열이 필요합니다.' });
    }
    await writeTopBannersFile(body);
    const banners = await readSplitBannerFile(MOBILE_BANNERS_TOP_FILE, 'top');
    broadcastBannersUpdate({ scope: 'main_top' });
    res.json({ ok: true, banners });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '상단 배너를 저장하지 못했습니다.' });
  }
};
router.put('/mobile-banners/top', requireAdminApi, saveTopMobileBanners);
router.post('/mobile-banners/top', requireAdminApi, saveTopMobileBanners);

router.get('/mobile-banners/bottom', async (_req, res) => {
  try {
    const banners = await readSplitBannerFile(MOBILE_BANNERS_BOTTOM_FILE, 'bottom');
    console.log(`[bannerRoutes] GET /mobile-banners/bottom → ${banners.length} banners`);
    res.json({ banners });
  } catch (e) {
    console.error('[bannerRoutes] GET /mobile-banners/bottom error:', e);
    res.status(500).json({ message: '하단 배너를 불러오지 못했습니다.' });
  }
});

/** uploads PNG 404 시 모바일·관리자가 data URL 또는 대체 경로 조회 */
router.get('/mobile-banners/image-data', async (req, res) => {
  try {
    const id = Number(req.query.id);
    const position = String(req.query.position ?? 'top').toLowerCase() === 'bottom' ? 'bottom' : 'top';
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: 'query.id 가 필요합니다.' });
    }
    const dataUrl = await resolveMobileAdBannerDataUrlById(id);
    if (dataUrl) {
      return res.json({ image: dataUrl });
    }
    const file = position === 'bottom' ? MOBILE_BANNERS_BOTTOM_FILE : MOBILE_BANNERS_TOP_FILE;
    const banners = await readSplitBannerFile(file, position);
    const hit = banners.find((b) => Number(b?.id) === id);
    const img = String(hit?.image ?? '').trim();
    if (img && (isBannerDataUrl(img) || (await mobileAdUploadFileExists(img)))) {
      return res.json({ image: img });
    }
    return res.status(404).json({ message: '배너 이미지를 찾을 수 없습니다. PC 관리자에서 이미지를 다시 업로드·저장해 주세요.' });
  } catch (e) {
    console.error('[bannerRoutes] GET /mobile-banners/image-data error:', e);
    res.status(500).json({ message: '배너 이미지를 불러오지 못했습니다.' });
  }
});

const saveBottomMobileBanners = async (req, res) => {
  try {
    const body = req.body?.banners;
    if (!Array.isArray(body)) {
      return res.status(400).json({ message: 'body.banners 배열이 필요합니다.' });
    }
    await writeBottomBannersFile(body);
    const banners = await readSplitBannerFile(MOBILE_BANNERS_BOTTOM_FILE, 'bottom');
    broadcastBannersUpdate({ scope: 'main_bottom' });
    res.json({ ok: true, banners });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '하단 배너를 저장하지 못했습니다.' });
  }
};
router.put('/mobile-banners/bottom', requireAdminApi, saveBottomMobileBanners);
router.post('/mobile-banners/bottom', requireAdminApi, saveBottomMobileBanners);

router.get('/mobile-banners', async (_req, res) => {
  try {
    const banners = await readMobileBannersFile();
    console.log(`[bannerRoutes] GET /mobile-banners → ${banners.length} banners`);
    res.json({ banners });
  } catch (e) {
    console.error('[bannerRoutes] GET /mobile-banners error:', e);
    res.status(500).json({ message: '배너를 불러오지 못했습니다.' });
  }
});

const saveAllMobileBanners = async (req, res) => {
  try {
    const body = req.body?.banners;
    if (!Array.isArray(body)) {
      return res.status(400).json({ message: 'body.banners 배열이 필요합니다.' });
    }
    const normalized = body.map((b, i) => normalizeMobileBanner(b, i));
    await writeMobileBannersFile(normalized);
    const banners = await readMobileBannersFile();
    broadcastBannersUpdate({ scope: 'main' });
    res.json({ ok: true, banners });
  } catch (e) {
    console.error(e);
    const detail = e && e.message ? String(e.message) : '';
    res.status(500).json({
      message:
        detail && !detail.includes('배너를 저장하지') ? detail : '배너를 저장하지 못했습니다.',
    });
  }
};
router.put('/mobile-banners', requireAdminApi, saveAllMobileBanners);
router.post('/mobile-banners', requireAdminApi, saveAllMobileBanners);

// --- 페이지별 가로 광고 ---
router.get('/mobile-page-banners', async (_req, res) => {
  try {
    const pages = await readPageBannersMap();
    const total = Object.values(pages).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
    console.log(`[bannerRoutes] GET /mobile-page-banners → ${total} banners across ${Object.keys(pages).length} slots`);
    res.json({ pages });
  } catch (e) {
    console.error('[bannerRoutes] GET /mobile-page-banners error:', e);
    res.status(500).json({ message: '페이지 광고를 불러오지 못했습니다.' });
  }
});

const saveMobilePageBanners = async (req, res) => {
  try {
    const body = req.body?.pages;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ message: 'body.pages 객체가 필요합니다.' });
    }
    await writePageBannersMap(body);
    const pages = await readPageBannersMap();
    broadcastBannersUpdate({ scope: 'page' });
    res.json({ ok: true, pages });
  } catch (e) {
    console.error(e);
    const detail = e && e.message ? String(e.message) : '';
    res.status(500).json({
      message:
        detail && !detail.includes('페이지 광고를 저장하지')
          ? detail
          : '페이지 광고를 저장하지 못했습니다.',
    });
  }
};
router.put('/mobile-page-banners', requireAdminApi, saveMobilePageBanners);
router.post('/mobile-page-banners', requireAdminApi, saveMobilePageBanners);

const saveMobilePageBannersOneSlot = async (req, res) => {
  try {
    const slotKey = canonicalPageBannerKey(req.params.slotKey);
    if (!slotKey || !PAGE_BANNER_SLOT_KEYS.includes(slotKey)) {
      return res.status(400).json({ message: '유효하지 않은 페이지 키입니다.' });
    }
    const list = req.body?.banners;
    if (!Array.isArray(list)) {
      return res.status(400).json({ message: 'body.banners 배열이 필요합니다.' });
    }
    const normalizedSlot = list.map((b, i) =>
      normalizeMobileBanner({ ...(b && typeof b === 'object' ? b : {}), position: 'top' }, i),
    );
    const current = await readPageBannersMap();
    const next = { ...current, [slotKey]: normalizedSlot };
    await writePageBannersMap(next);
    const pages = await readPageBannersMap();
    broadcastBannersUpdate({ scope: 'page', slot: slotKey });
    res.json({ ok: true, pages });
  } catch (e) {
    console.error(e);
    const detail = e && e.message ? String(e.message) : '';
    res.status(500).json({
      message:
        detail && !detail.includes('페이지 광고를 저장하지')
          ? detail
          : '페이지 광고를 저장하지 못했습니다.',
    });
  }
};
router.put('/mobile-page-banners/:slotKey', requireAdminApi, saveMobilePageBannersOneSlot);
router.post('/mobile-page-banners/:slotKey', requireAdminApi, saveMobilePageBannersOneSlot);

// --- 디버그: 저장소별 배너 개수 확인 ---
router.get('/mobile-banners/status', async (_req, res) => {
  try {
    const pool = getRemoteConfigPool();
    const status = {
      poolOk: !!pool,
      relationalMode: null,
      mainTop: { ads: 0, docs: 0, merged: 0 },
      mainBottom: { ads: 0, docs: 0, merged: 0 },
      pageSlots: {},
    };
    if (!pool) {
      return res.json(status);
    }
    try {
      status.relationalMode = await useMobileAdsRelationalStorage({ getRemoteConfigPool: () => pool });
    } catch (e) {
      status.relationalMode = false;
      status.relationalError = e.message;
    }
    if (status.relationalMode) {
      const { rows: topRows } = await pool.query("SELECT COUNT(*)::int AS c FROM mobile_ads WHERE scope = 'main_top'");
      status.mainTop.ads = topRows[0]?.c ?? 0;
      const { rows: bottomRows } = await pool.query("SELECT COUNT(*)::int AS c FROM mobile_ads WHERE scope = 'main_bottom'");
      status.mainBottom.ads = bottomRows[0]?.c ?? 0;
      const { rows: pageRows } = await pool.query("SELECT page_key, COUNT(*)::int AS c FROM mobile_ads WHERE scope = 'page' GROUP BY page_key");
      for (const r of pageRows) {
        status.pageSlots[r.page_key] = { ads: r.c, docs: 0 };
      }
    }
    const topDoc = await pool.query("SELECT body FROM mobile_banner_docs WHERE doc_key = 'top'");
    if (topDoc.rows[0]) {
      const b = topDoc.rows[0].body;
      const parsed = Array.isArray(b) ? b : (typeof b === 'string' ? JSON.parse(b) : null);
      status.mainTop.docs = Array.isArray(parsed) ? parsed.length : 0;
    }
    const bottomDoc = await pool.query("SELECT body FROM mobile_banner_docs WHERE doc_key = 'bottom'");
    if (bottomDoc.rows[0]) {
      const b = bottomDoc.rows[0].body;
      const parsed = Array.isArray(b) ? b : (typeof b === 'string' ? JSON.parse(b) : null);
      status.mainBottom.docs = Array.isArray(parsed) ? parsed.length : 0;
    }
    for (const k of PAGE_BANNER_SLOT_KEYS) {
      const key = `page:${k}`;
      const doc = await pool.query('SELECT body FROM mobile_banner_docs WHERE doc_key = $1', [key]);
      if (doc.rows[0]) {
        const b = doc.rows[0].body;
        const parsed = Array.isArray(b) ? b : (typeof b === 'string' ? JSON.parse(b) : null);
        const count = Array.isArray(parsed) ? parsed.length : 0;
        if (!status.pageSlots[k]) status.pageSlots[k] = { ads: 0, docs: 0 };
        status.pageSlots[k].docs = count;
      } else if (!status.pageSlots[k]) {
        status.pageSlots[k] = { ads: 0, docs: 0 };
      }
    }
    status.mainTop.merged = Math.max(status.mainTop.ads, status.mainTop.docs);
    status.mainBottom.merged = Math.max(status.mainBottom.ads, status.mainBottom.docs);
    res.json(status);
  } catch (e) {
    console.error('[bannerRoutes] status error:', e);
    res.status(500).json({ message: e.message });
  }
});

export default router;
