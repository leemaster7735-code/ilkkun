import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import { readAdInquiriesStore, writeAdInquiriesStore } from '../adInquiriesDbOps.mjs';

const router = express.Router();

router.post('/ad-inquiries', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const contact = String(req.body?.contact || '').trim();
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    if (!name || !contact || !title || !content) {
      return res.status(400).json({ message: '성명, 연락처, 제목, 내용을 입력해 주세요.' });
    }
    const item = {
      id: `adi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      bannerId: String(req.body?.bannerId || ''),
      bannerTitle: String(req.body?.bannerTitle || '').trim(),
      name,
      contact,
      title,
      content,
      status: 'new',
      readByAdmin: false,
      replies: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const list = await readAdInquiriesStore();
    list.unshift(item);
    await writeAdInquiriesStore(list.slice(0, 5000));
    res.json({ ok: true, id: item.id });
  } catch (e) {
    console.error('[ad-inquiries] create', e);
    res.status(500).json({ message: '광고 문의 등록에 실패했습니다.' });
  }
});

router.get('/admin/ad-inquiries', requireAdminApi, async (_req, res) => {
  try {
    const list = await readAdInquiriesStore();
    res.set('Cache-Control', 'no-store');
    res.json({ items: list });
  } catch (e) {
    console.error('[ad-inquiries] list', e);
    res.status(500).json({ message: '광고 문의 목록을 불러오지 못했습니다.' });
  }
});

router.get('/admin/ad-inquiries/summary', requireAdminApi, async (_req, res) => {
  try {
    const list = await readAdInquiriesStore();
    const unread = list.reduce((acc, it) => acc + (it?.readByAdmin ? 0 : 1), 0);
    res.set('Cache-Control', 'no-store');
    res.json({ unread, total: list.length });
  } catch (e) {
    console.error('[ad-inquiries] summary', e);
    res.status(500).json({ message: '광고 문의 요약을 불러오지 못했습니다.' });
  }
});

router.post('/admin/ad-inquiries/:id/read', requireAdminApi, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const list = await readAdInquiriesStore();
    const idx = list.findIndex((it) => String(it?.id) === id);
    if (idx < 0) return res.status(404).json({ message: '대상을 찾을 수 없습니다.' });
    list[idx] = { ...list[idx], readByAdmin: true, status: 'read', updatedAt: new Date().toISOString() };
    await writeAdInquiriesStore(list);
    res.json({ ok: true });
  } catch (e) {
    console.error('[ad-inquiries] read', e);
    res.status(500).json({ message: '읽음 처리에 실패했습니다.' });
  }
});

export default router;
