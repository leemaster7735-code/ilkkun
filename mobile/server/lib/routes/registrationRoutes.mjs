import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import { readJobsFile } from '../jobUtils.mjs';
import { countRecruitMatchingInProgressJobs } from '../recruitUiCanonical.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import {
  normalizeRegPhoneDigits,
  normalizePhone,
  makeCode,
  logSmsFailure,
} from '../commonUtils.mjs';
import {
  smsRateLimitRejectMessage,
  smsRecordSuccessfulSend,
  sendSmsWithConfiguredProvider,
  smsBodyBrandBracket,
  requireAligoEnv,
  requireSensEnv,
  makeSensSignature,
} from '../smsRateLimit.mjs';

/** auth SMS 와 동일(10분) — 문자 안내와 맞춤 */
const REG_PHONE_VERIFY_TTL_MS = 10 * 60 * 1000;

export function createRegistrationRouter(deps) {
  const {
    registrationApi,
    phoneCodeStore,
    CODE_TTL_MS,
  } = deps;

  const router = express.Router();

  // --- Registration phone verification ---
  const regPhoneVerifyStore = new Map();
  const smsProviderDeps = {
    normalizePhone,
    requireAligoEnv,
    requireSensEnv,
    makeSensSignature,
  };

  router.post('/registrations/phone/send', async (req, res) => {
    try {
      const phone = normalizeRegPhoneDigits(String(req.body?.phone || ''));
      const name = String(req.body?.name || '').trim() || '회원님';
      const purpose = String(req.body?.purpose || '').trim() || 'registration';
      if (phone.length < 10) {
        return res.status(400).json({ message: '휴대폰 번호를 확인해 주세요.' });
      }

      const aligo = requireAligoEnv();
      const sens = requireSensEnv();
      const hasAligo = !!(aligo.userId && aligo.key && aligo.sender);
      const hasSens = !!(sens.accessKey && sens.secretKey && sens.serviceId && sens.from);
      if (!hasAligo && !hasSens) {
        return res.status(500).json({
          message:
            'SMS 발송 설정이 없습니다. (ALIGO_USER_ID / ALIGO_API_KEY / ALIGO_SENDER 또는 NCP_ACCESS_KEY / NCP_SECRET_KEY / SENS_SERVICE_ID / SENS_FROM_NUMBER 필요)',
        });
      }

      const now = Date.now();
      const rateMsg = smsRateLimitRejectMessage(phone, now);
      if (rateMsg) return res.status(429).json({ message: rateMsg });

      const code = makeCode();
      const brand = smsBodyBrandBracket();
      const content = `[${brand}] 인증번호 ${code} (10분 내 입력)`;
      const sent = await sendSmsWithConfiguredProvider(smsProviderDeps, { toPhone: phone, content });
      if (!sent.ok) {
        logSmsFailure('POST /api/registrations/phone/send', sent);
        return res.status(500).json({ message: '문자 발송에 실패했습니다. SMS 설정을 확인해 주세요.' });
      }

      smsRecordSuccessfulSend(phone, now);
      phoneCodeStore.set(phone, { code, exp: Date.now() + CODE_TTL_MS, name, purpose });
      regPhoneVerifyStore.set(phone, { code, exp: Date.now() + REG_PHONE_VERIFY_TTL_MS });
      const exposeCode = String(process.env.ILKKUN_SMS_EXPOSE_CODE_IN_API || '').trim() === '1';
      res.json({
        ok: true,
        message: '인증번호가 발송되었습니다.',
        provider: sent.provider,
        ...(exposeCode ? { devCode: code } : {}),
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '인증번호 발송 처리 중 오류가 발생했습니다.' });
    }
  });

  router.post('/registrations/phone/verify', async (req, res) => {
    try {
      const phone = normalizeRegPhoneDigits(String(req.body?.phone || ''));
      const code = String(req.body?.code ?? req.body?.otp ?? req.body?.verificationCode ?? '')
        .replace(/\D/g, '')
        .trim();
      if (phone.length < 10) return res.status(400).json({ message: '휴대폰 번호를 확인해 주세요.' });
      const row = regPhoneVerifyStore.get(phone) || phoneCodeStore.get(phone);
      if (!row || row.exp < Date.now()) {
        regPhoneVerifyStore.delete(phone);
        phoneCodeStore.delete(phone);
        return res.status(400).json({ message: '인증번호가 만료되었거나 먼저 발송을 눌러 주세요.' });
      }
      if (row.code !== code) return res.status(400).json({ message: '인증번호가 일치하지 않습니다.' });
      const pcRow = phoneCodeStore.get(phone);
      const regPurpose = String(pcRow?.purpose || 'registration').trim();
      const recoveryFlow = String(req.body?.recoveryFlow || '').trim();
      const purposeForRecovery =
        recoveryFlow === 'find_id' || recoveryFlow === 'find_pw' ? recoveryFlow : regPurpose;
      const needsRecoveryToken =
        purposeForRecovery === 'find_id' || purposeForRecovery === 'find_pw';
      const recoveryToken =
        typeof registrationApi.issueAccountRecoverySmsToken === 'function'
          ? registrationApi.issueAccountRecoverySmsToken(phone, purposeForRecovery)
          : null;
      if (needsRecoveryToken && !recoveryToken) {
        return res.status(503).json({
          message:
            '계정 찾기용 토큰을 발급하지 못했습니다. Node(server/index.mjs, registrationApi.mjs) 최신 버전과 재시작을 확인해 주세요.',
        });
      }
      regPhoneVerifyStore.delete(phone);
      phoneCodeStore.delete(phone);
      res.json({ ok: true, ...(recoveryToken ? { recoveryToken } : {}) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '인증 확인 중 오류가 발생했습니다.' });
    }
  });

  // --- Registration routes ---
  router.post('/registrations', (req, res) => registrationApi.postRegistration(req, res));
  router.post('/registrations/login', (req, res) => registrationApi.postLoginLocal(req, res));
  router.post('/registrations/recovery/lookup', (req, res) =>
    registrationApi.postAccountRecoveryLookup(req, res),
  );
  router.post('/registrations/recovery/password', (req, res) =>
    registrationApi.postAccountRecoveryPassword(req, res),
  );

  // --- Stats ---
  router.get('/stats/dashboard', async (req, res) => {
    try {
      const range = String(req.query?.range || '').trim();
      const store = await registrationApi.getRegistrationStoreCounts();
      const now = new Date();
      const thisYear = now.getFullYear();
      const thisMonth = now.getMonth() + 1;
      const monthly = await registrationApi.computeSignupMonthlyStats(thisYear);
      const totalUsers = Math.max(0, Math.floor(Number(monthly?.totals?.members ?? 0) || 0));
      const currentMonthNewUsers = Math.max(
        0,
        Math.floor(Number((monthly?.months || []).find((m) => Number(m?.month) === thisMonth)?.total ?? 0) || 0),
      );
      const pendingApproval = Math.max(0, Math.floor(Number(store?.pendingCount ?? 0) || 0));

      let liveMatches = 0;
      try {
        const jobs = await readJobsFile();
        liveMatches = countRecruitMatchingInProgressJobs(jobs);
      } catch {
        liveMatches = 0;
      }

      const chartData = [
        { name: '09:00', users: 0, matches: 0 },
        { name: '11:00', users: 0, matches: 0 },
        { name: '13:00', users: 0, matches: 0 },
        { name: '15:00', users: 0, matches: 0 },
        { name: '17:00', users: 0, matches: 0 },
        { name: '19:00', users: 0, matches: 0 },
      ];

      res.json({
        chartData,
        summary: {
          totalUsers,
          newUsers: currentMonthNewUsers,
          pendingApproval,
          liveMatches,
          unmatched: 0,
          withdrawn: 0,
          ...(range ? { range } : {}),
        },
      });
    } catch (e) {
      console.error('[stats/dashboard]', e);
      res.status(500).json({ message: '대시보드 통계를 불러오지 못했습니다.' });
    }
  });

  router.get('/stats/signups-by-region', async (_req, res) => {
    try {
      const data = await registrationApi.computeSignupRegionStats();
      res.json(data);
    } catch (e) {
      console.error('[stats/signups-by-region]', e);
      res.status(500).json({ message: '지역별 가입 통계를 불러오지 못했습니다.' });
    }
  });

  router.get('/stats/signups-by-month', async (req, res) => {
    try {
      const data = await registrationApi.computeSignupMonthlyStats(req.query.year);
      res.json(data);
    } catch (e) {
      console.error('[stats/signups-by-month]', e);
      res.status(500).json({ message: '월별 가입 통계를 불러오지 못했습니다.' });
    }
  });

  // --- Admin stats ---
  router.get('/admin/stats/signups-by-region', requireAdminApi, async (_req, res) => {
    try {
      const data = await registrationApi.computeSignupRegionStats();
      res.json(data);
    } catch (e) {
      console.error('[admin/stats/signups-by-region]', e);
      res.status(500).json({ message: '지역별 가입 통계를 불러오지 못했습니다.' });
    }
  });

  router.get('/admin/stats/signups-by-month', requireAdminApi, async (req, res) => {
    try {
      const data = await registrationApi.computeSignupMonthlyStats(req.query.year);
      res.json(data);
    } catch (e) {
      console.error('[admin/stats/signups-by-month]', e);
      res.status(500).json({ message: '월별 가입 통계를 불러오지 못했습니다.' });
    }
  });

  // --- Admin registrations ---
  router.get('/admin/registrations', requireAdminApi, (req, res) =>
    registrationApi.getAdminRegistrations(req, res),
  );
  router.post('/admin/registrations/:requestId/approve', requireAdminApi, (req, res) =>
    registrationApi.postApprove(req, res),
  );
  router.post('/admin/registrations/:requestId/reject', requireAdminApi, (req, res) =>
    registrationApi.postReject(req, res),
  );

  // --- Admin members ---
  router.get('/admin/member-directory', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberDirectory(req, res),
  );
  /** 매칭상세 등 — 가입 서류 이미지(사업자등록증·매장사진·증명사진) */
  router.get('/admin/members/:loginId/join-info', requireAdminApi, async (req, res) => {
    try {
      const loginId = String(req.params.loginId || '').trim();
      if (!loginId) return res.status(400).json({ message: 'loginId 가 필요합니다.' });
      const info = await registrationApi.getMemberJoinInfoByLoginId(loginId);
      if (!info) return res.status(404).json({ message: '회원을 찾을 수 없습니다.' });
      return res.json({ ok: true, loginId, ...info });
    } catch (e) {
      console.error('[GET /api/admin/members/:loginId/join-info]', e);
      return res.status(500).json({ message: '회원 서류 조회에 실패했습니다.' });
    }
  });
  router.get('/admin/members/:loginId/point-profile', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberPointProfile(req, res),
  );
  router.post('/admin/members/:loginId/point-adjust', requireAdminApi, (req, res) =>
    registrationApi.postAdminMemberPointAdjust(req, res),
  );
  router.get('/admin/members/:loginId/point-ledger', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberPointLedger(req, res),
  );
  router.get('/admin/member-ratings', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberRatingSummary(req, res),
  );
  router.get('/admin/member-ratings/:loginId', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberRatingDetail(req, res),
  );
  router.get('/admin/member-reviews', requireAdminApi, (req, res) =>
    registrationApi.getAdminMemberReviews(req, res),
  );
  router.patch('/admin/member-reviews/:reviewId', requireAdminApi, (req, res) =>
    registrationApi.patchAdminMemberReview(req, res),
  );
  router.delete('/admin/member-reviews/:reviewId', requireAdminApi, (req, res) =>
    registrationApi.deleteAdminMemberReview(req, res),
  );
  router.post('/admin/members/:loginId/force-withdraw', requireAdminApi, (req, res) =>
    registrationApi.postAdminForceWithdraw(req, res),
  );
  router.patch('/admin/members/:loginId/profile', requireAdminApi, async (req, res) => {
    try {
      const loginId = String(req.params.loginId || '').trim();
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const patch = body.profile && typeof body.profile === 'object' ? body.profile : body;
      const assignMemberNoIfMissing = Boolean(body.assignMemberNoIfMissing);
      const out = await registrationApi.patchApprovedMemberProfile(loginId, patch, {
        assignMemberNoIfMissing,
      });
      if (!out?.ok) {
        const status = out?.code === 'NOT_FOUND' ? 404 : 400;
        return res.status(status).json({ message: out?.message || '프로필 갱신에 실패했습니다.' });
      }
      return res.json(out);
    } catch (e) {
      console.error('[PATCH /api/admin/members/:loginId/profile]', e);
      return res.status(500).json({ message: '프로필 갱신 중 오류가 발생했습니다.' });
    }
  });
  router.delete('/admin/members/:loginId', requireAdminApi, (req, res) =>
    registrationApi.deleteAdminWithdrawnMember(req, res),
  );

  // --- Notifications ---
  router.get('/notifications', (req, res) => registrationApi.getMemberNotifications(req, res));
  router.get('/notifications/approvals', (req, res) =>
    registrationApi.getMemberApprovalNotifications(req, res),
  );
  router.post('/notifications/:id/read', (req, res) => registrationApi.postMarkNotificationRead(req, res));

  // --- Auth login (Node local) ---
  router.post('/auth/login', (req, res) => registrationApi.postLoginLocal(req, res));

  return router;
}

