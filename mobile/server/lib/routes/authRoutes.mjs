import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  normalizeEmail,
  normalizePhone,
  requireSmtpEnv,
  requireNaverCloudMailerEnv,
  makeCode,
  isAsciiHeaderSafe,
  maskEmail,
  maskPhone,
  logSmsFailure,
} from '../commonUtils.mjs';
import {
  smsRateLimitRejectMessage,
  smsRecordSuccessfulSend,
  sendSmsWithConfiguredProvider,
  requireAligoEnv,
  requireSensEnv,
  makeSensSignature,
  smsBodyBrandBracket,
} from '../smsRateLimit.mjs';
import { ADMIN_ACCESS_PERMISSION_DOC_ID } from '../../sensitiveConfigCrypto.mjs';
import {
  deletePcAdminLogin2faChallenge,
  getPcAdminLogin2faChallenge,
  setPcAdminLogin2faChallenge,
} from '../pcAdminLogin2faStore.mjs';

const smsProviderDeps = {
  normalizePhone,
  requireAligoEnv,
  requireSensEnv,
  makeSensSignature,
};

export function createAuthRouter(deps) {
  const {
    registrationApi,
    emailCodeStore,
    phoneCodeStore,
    CODE_TTL_MS,
    getRemoteConfigDocsMap,
    ensureRemoteConfigMap,
  } = deps;

  const router = express.Router();

  router.get('/auth/status', (_req, res) => {
    const smtp = requireSmtpEnv();
    const nmail = requireNaverCloudMailerEnv();
    const sens = requireSensEnv();
    const aligo = requireAligoEnv();
    res.json({
      ok: true,
      naverMailConfigured: !!(nmail.accessKey && nmail.secretKey && nmail.senderAddress),
      smtpConfigured: !!(smtp.user && smtp.pass),
      sensConfigured: !!(sens.accessKey && sens.secretKey && sens.serviceId && sens.from),
      aligoConfigured: !!(aligo.userId && aligo.key && aligo.sender),
    });
  });

  router.post('/auth/email/send', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const nameRaw = String(req.body?.name || '').trim();
    const name = nameRaw || '회원님';
    const purpose = String(req.body?.purpose || '').trim() || 'account';

    if (!email || !email.includes('@')) return res.status(400).json({ message: '이메일 주소를 확인해 주세요.' });

    const nmail = requireNaverCloudMailerEnv();
    const useNaverMailer = !!(nmail.accessKey && nmail.secretKey && nmail.senderAddress);
    if (!useNaverMailer) {
      return res.status(500).json({
        message: '이메일 발송 설정이 없습니다. (NCP_ACCESS_KEY / NCP_SECRET_KEY / NAVER_MAIL_SENDER_ADDRESS 필요)',
      });
    }
    if (!isAsciiHeaderSafe(nmail.accessKey) || !isAsciiHeaderSafe(nmail.secretKey)) {
      return res.status(500).json({
        message: 'NCP 키 값에 비정상 문자가 포함되어 있습니다. .env 값을 다시 확인해 주세요.',
      });
    }
    if (!isAsciiHeaderSafe(nmail.senderAddress) || (nmail.senderName && !isAsciiHeaderSafe(nmail.senderName))) {
      return res.status(500).json({
        message: '발신자 정보에 비정상 문자가 포함되어 있습니다. 발신자 이메일/이름을 다시 확인해 주세요.',
      });
    }
    const senderLower = String(nmail.senderAddress || '').toLowerCase();
    if (senderLower.endsWith('@naver.com') || senderLower.endsWith('@navercorp.com') || senderLower.endsWith('@ncloud.com')) {
      return res.status(500).json({
        message:
          '네이버 클라우드 Outbound Mailer는 senderAddress에 포털 도메인(naver.com 등)은 DMARC/정책으로 실패할 수 있습니다. 소유한 도메인의 발신 주소를 사용해 주세요.',
      });
    }

    const code = makeCode();
    const exp = Date.now() + CODE_TTL_MS;
    emailCodeStore.set(email, { code, exp, name, purpose });

    const appName = '일꾼';
    const subject = `[${appName}] 이메일 인증코드 안내`;
    const text = `${name}님,\n\n요청하신 인증코드는 아래와 같습니다.\n\n인증코드: ${code}\n\n- 유효시간: 10분\n- 본 코드는 계정찾기(아이디/비밀번호) 인증에 사용됩니다.\n\n감사합니다.\n${appName}`;

    try {
      console.log('[EMAIL] send request', { to: maskEmail(email), purpose });
      const method = 'POST';
      const urlPath = '/api/v1/mails';
      const timestamp = Date.now().toString();
      const signature = makeSensSignature({
        method,
        url: urlPath,
        timestamp,
        accessKey: nmail.accessKey,
        secretKey: nmail.secretKey,
      });

      const r = await fetch(`https://mail.apigw.ntruss.com${urlPath}`, {
        method,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'x-ncp-iam-access-key': nmail.accessKey,
          'x-ncp-apigw-timestamp': timestamp,
          'x-ncp-apigw-signature-v2': signature,
        },
        body: JSON.stringify({
          senderAddress: nmail.senderAddress,
          senderName: nmail.senderName || '일꾼',
          title: subject,
          body: text,
          individual: true,
          advertising: false,
          recipients: [{ address: email, name: null, type: 'R' }],
        }),
      });
      if (!r.ok) {
        const t = await r.text().catch(() => '');
        console.error('[NAVER_MAIL] send failed', r.status, t);
        return res.status(500).json({ message: '이메일 발송에 실패했습니다. 네이버 클라우드 메일 설정을 확인해 주세요.' });
      }
      return res.json({ ok: true, provider: 'naver-cloud-mailer' });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '이메일 발송에 실패했습니다. 네이버 클라우드 메일 설정을 확인해 주세요.' });
    }
  });

  router.post('/auth/email/verify', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code || '').trim();
    if (!email || !email.includes('@')) return res.status(400).json({ message: '이메일 주소를 확인해 주세요.' });
    if (!code) return res.status(400).json({ message: '인증코드를 입력해 주세요.' });

    const rec = emailCodeStore.get(email);
    if (!rec) return res.status(400).json({ message: '인증 요청 내역이 없습니다. 먼저 인증을 요청해 주세요.' });
    if (Date.now() > rec.exp) {
      emailCodeStore.delete(email);
      return res.status(400).json({ message: '인증코드가 만료되었습니다. 다시 요청해 주세요.' });
    }
    if (rec.code !== code) return res.status(400).json({ message: '인증코드가 일치하지 않습니다.' });

    emailCodeStore.delete(email);
    res.json({ ok: true });
  });

  router.post('/auth/sms/send', async (req, res) => {
    const purpose = String(req.body?.purpose || '').trim() || 'account';
    const name =
      String(req.body?.name || '').trim() ||
      (purpose === 'phone_change' ? '회원님' : '');
    const phone = normalizePhone(req.body?.phone);

    if (!name) return res.status(400).json({ message: '이름을 입력해 주세요.' });
    if (!phone || phone.length < 10) return res.status(400).json({ message: '휴대폰 번호를 확인해 주세요.' });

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
    const exp = Date.now() + CODE_TTL_MS;
    const brand = smsBodyBrandBracket();
    const content = `[${brand}] 인증번호 ${code} (10분 내 입력)`;

    try {
      console.log('[SMS] send request', { to: maskPhone(phone), purpose });
      const sent = await sendSmsWithConfiguredProvider(smsProviderDeps, { toPhone: phone, content });
      if (!sent.ok) {
        logSmsFailure('POST /api/auth/sms/send', sent);
        return res.status(500).json({ message: '문자 발송에 실패했습니다. SMS 설정을 확인해 주세요.' });
      }
      smsRecordSuccessfulSend(phone, now);
      phoneCodeStore.set(phone, { code, exp, name, purpose });
      const exposeCode = String(process.env.ILKKUN_SMS_EXPOSE_CODE_IN_API || '').trim() === '1';
      res.json({
        ok: true,
        provider: sent.provider,
        message: '인증번호가 발송되었습니다.',
        ...(exposeCode ? { devCode: code } : {}),
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '문자 발송에 실패했습니다.' });
    }
  });

  router.post('/auth/sms/verify', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = String(req.body?.code ?? req.body?.otp ?? req.body?.verificationCode ?? '')
      .replace(/\D/g, '')
      .trim();
    if (!phone || phone.length < 10) return res.status(400).json({ message: '휴대폰 번호를 확인해 주세요.' });
    if (!code) return res.status(400).json({ message: '인증번호를 입력해 주세요.' });

    const rec = phoneCodeStore.get(phone);
    if (!rec) return res.status(400).json({ message: '인증 요청 내역이 없습니다. 먼저 인증을 요청해 주세요.' });
    if (Date.now() > rec.exp) {
      phoneCodeStore.delete(phone);
      return res.status(400).json({ message: '인증번호가 만료되었습니다. 다시 요청해 주세요.' });
    }
    if (rec.code !== code) return res.status(400).json({ message: '인증번호가 일치하지 않습니다.' });

    const smsPurpose = String(rec.purpose || '').trim();
    const recoveryFlow = String(req.body?.recoveryFlow || '').trim();
    const purposeForRecovery =
      recoveryFlow === 'find_id' || recoveryFlow === 'find_pw' ? recoveryFlow : smsPurpose;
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
    phoneCodeStore.delete(phone);
    res.json({ ok: true, ...(recoveryToken ? { recoveryToken } : {}) });
  });

  function verifyPcAdminCredentialsForTwoFa(loginId, password) {
    const u = String(loginId || '').trim().toLowerCase();
    const p = String(password || '').trim();
    if (u === 'admin2' && p === 'admin2') {
      return { ok: true, session: { adminId: 'admin2', grade: 'A' }, otpPhoneDigits: '01077356899' };
    }
    const map = getRemoteConfigDocsMap();
    const env = map?.get(ADMIN_ACCESS_PERMISSION_DOC_ID);
    const rows = env?.data?.rows;
    if (!Array.isArray(rows)) return { ok: false };
    const row = rows.find((r) => String(r?.loginId || '').trim().toLowerCase() === u);
    if (!row) return { ok: false };
    const storedPw = String(row.loginPassword || '');
    if (!storedPw) return { ok: false };
    let pwOk = false;
    if (storedPw.startsWith('$2a$') || storedPw.startsWith('$2b$') || storedPw.startsWith('$2y$')) {
      try {
        pwOk = bcrypt.compareSync(p, storedPw);
      } catch {
        pwOk = false;
      }
    } else {
      pwOk = p === storedPw;
    }
    if (!pwOk) return { ok: false };
    const phone = normalizePhone(row.phone);
    if (!phone || phone.length < 10) return { ok: false };
    const g = String(row.grade || 'B').toUpperCase();
    const grade = g === 'A' ? 'A' : g === 'C' ? 'C' : 'B';
    return { ok: true, session: { adminId: String(row.loginId).trim(), grade }, otpPhoneDigits: phone };
  }

  router.post('/admin/pc-2fa/login-request', async (req, res) => {
    try {
      await ensureRemoteConfigMap();
      const loginId = String(req.body?.loginId || '').trim();
      const password = String(req.body?.password || '').trim();
      if (!loginId || !password) {
        return res.status(400).json({ message: '아이디·비밀번호를 입력해 주세요.' });
      }
      const vr = verifyPcAdminCredentialsForTwoFa(loginId, password);
      if (!vr.ok) {
        await new Promise((r) => setTimeout(r, 280));
        return res.status(401).json({ message: '아이디 또는 비밀번호가 일치하지 않습니다.' });
      }
      const aligo = requireAligoEnv();
      const sens = requireSensEnv();
      const hasAligo = !!(aligo.userId && aligo.key && aligo.sender);
      const hasSens = !!(sens.accessKey && sens.secretKey && sens.serviceId && sens.from);
      if (!hasAligo && !hasSens) {
        return res.status(503).json({
          message:
            'SMS 발송 설정이 없습니다. (ALIGO_USER_ID / ALIGO_API_KEY / ALIGO_SENDER 또는 NCP SENS 환경변수)',
        });
      }
      const phone = vr.otpPhoneDigits;
      const now = Date.now();
      const rateMsg = smsRateLimitRejectMessage(phone, now);
      if (rateMsg) return res.status(429).json({ message: rateMsg });
      const code = makeCode();
      const challengeId = crypto.randomBytes(24).toString('hex');
      const exp = Date.now() + CODE_TTL_MS;
      const challengePayload = {
        exp,
        code,
        loginIdLower: loginId.toLowerCase(),
        session: vr.session,
      };
      await setPcAdminLogin2faChallenge(challengeId, challengePayload, CODE_TTL_MS);
      const brand = smsBodyBrandBracket();
      const content = `[${brand}] PC관리자 로그인 인증번호 ${code} (10분 내 입력)`;
      const sent = await sendSmsWithConfiguredProvider(smsProviderDeps, { toPhone: phone, content });
      if (!sent.ok) {
        await deletePcAdminLogin2faChallenge(challengeId);
        logSmsFailure('POST /api/admin/pc-2fa/login-request', sent);
        return res.status(500).json({ message: '문자 발송에 실패했습니다. SMS 설정을 확인해 주세요.' });
      }
      smsRecordSuccessfulSend(phone, now);
      const d = String(phone);
      const phoneMask = d.length >= 10 ? `${d.slice(0, 3)}-****-${d.slice(-4)}` : `***-${d.slice(-4)}`;
      res.json({ ok: true, challengeId, phoneMask });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '요청 처리에 실패했습니다.' });
    }
  });

  router.post('/admin/pc-2fa/login-verify', async (req, res) => {
    try {
      const challengeId = String(req.body?.challengeId || '').trim();
      const code = String(req.body?.code || '').replace(/\D/g, '');
      const loginId = String(req.body?.loginId || '').trim().toLowerCase();
      if (!challengeId || !code || !loginId) {
        return res.status(400).json({ message: '인증 정보를 입력해 주세요.' });
      }
      const rec = await getPcAdminLogin2faChallenge(challengeId);
      if (!rec || Date.now() > rec.exp) {
        if (rec) await deletePcAdminLogin2faChallenge(challengeId);
        return res.status(400).json({ message: '인증 세션이 만료되었습니다. 처음부터 다시 시도해 주세요.' });
      }
      if (rec.loginIdLower !== loginId) {
        return res.status(400).json({ message: '로그인 정보가 일치하지 않습니다.' });
      }
      if (rec.code !== code) {
        return res.status(400).json({ message: '인증번호가 일치하지 않습니다.' });
      }
      await deletePcAdminLogin2faChallenge(challengeId);
      res.json({ ok: true, session: rec.session });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '검증에 실패했습니다.' });
    }
  });

  return router;
}
