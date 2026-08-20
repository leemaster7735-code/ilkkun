/**
 * FCM 토큰 등록/해제 — 로그인 회원 Bearer 필수.
 *  - POST   /api/push/register  { fcmToken, platform?, deviceLabel? }
 *  - DELETE /api/push/register  { fcmToken }
 */
import express from 'express';
import { getMemberPushTokenStore } from '../fcmPush.mjs';

export function createPushRouter({ registrationApi }) {
  const router = express.Router();

  router.post('/push/register', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) {
        return res.status(401).json({ message: '로그인이 필요합니다.' });
      }
      const store = getMemberPushTokenStore();
      if (!store) {
        return res.status(503).json({ message: '푸시 저장소가 준비되지 않았습니다.' });
      }
      const fcmToken = String(req.body?.fcmToken || req.body?.token || '').trim();
      if (!fcmToken || fcmToken.length < 20) {
        return res.status(400).json({ message: 'fcmToken이 필요합니다.' });
      }
      const platform = String(req.body?.platform || '').trim();
      const deviceLabel = String(req.body?.deviceLabel || '').trim();
      const out = await store.upsertToken(loginId, fcmToken, platform, deviceLabel || undefined);
      if (!out.ok) return res.status(400).json({ message: '토큰 등록에 실패했습니다.' });
      let fcmTokens = 1;
      try {
        if (store.listTokensForLoginIds) {
          const tokens = await store.listTokensForLoginIds([loginId]);
          fcmTokens = Array.isArray(tokens) ? Math.max(1, tokens.length) : 1;
        }
      } catch {
        fcmTokens = 1;
      }
      console.info('[push] POST /push/register OK', { loginId, fcmTokens, platform });
      res.json({ ok: true, fcmTokens });
    } catch (e) {
      console.error('[push] POST /push/register', e);
      res.status(500).json({ message: '토큰 등록에 실패했습니다.' });
    }
  });

  router.delete('/push/register', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) {
        return res.status(401).json({ message: '로그인이 필요합니다.' });
      }
      const store = getMemberPushTokenStore();
      if (!store) {
        return res.status(503).json({ message: '푸시 저장소가 준비되지 않았습니다.' });
      }
      const fcmToken = String(req.body?.fcmToken || req.body?.token || '').trim();
      if (!fcmToken) {
        return res.status(400).json({ message: 'fcmToken이 필요합니다.' });
      }
      await store.removeToken(loginId, fcmToken);
      res.json({ ok: true });
    } catch (e) {
      console.error('[push] DELETE /push/register', e);
      res.status(500).json({ message: '토큰 해제에 실패했습니다.' });
    }
  });

  return router;
}
