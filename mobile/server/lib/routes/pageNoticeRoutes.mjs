import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import { getRemoteConfigPool, assertDbOnlyMode, isRemoteConfigPostgres } from '../dbUtils.mjs';
import {
  normalizePageNoticesPagesInput,
  readMobilePageNoticesPagesFromPostgres,
  saveMobilePageNotices,
} from '../pageNoticeUtils.mjs';

const router = express.Router();

router.get('/mobile-page-notices', async (_req, res) => {
  try {
    if (!isRemoteConfigPostgres()) {
      const pages = normalizePageNoticesPagesInput({});
      return res.status(503).json({ message: 'PostgreSQL 설정이 필요합니다.', pages });
    }
    const pages = (await readMobilePageNoticesPagesFromPostgres({ getRemoteConfigPool })) ?? normalizePageNoticesPagesInput({});
    res.json({ pages });
  } catch (e) {
    console.error(e);
    const pages = normalizePageNoticesPagesInput({});
    res.status(500).json({ message: '공지를 불러오지 못했습니다.', pages });
  }
});

const pageNoticeDeps = { getRemoteConfigPool, assertDbOnlyMode };
router.put('/mobile-page-notices', requireAdminApi, (req, res) => saveMobilePageNotices(pageNoticeDeps, req, res));
router.post('/mobile-page-notices', requireAdminApi, (req, res) => saveMobilePageNotices(pageNoticeDeps, req, res));

export default router;
