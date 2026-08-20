/**
 * SMS 발송 속도 제한 — 순수 계산 + 내부 발송 이력 관리.
 */

const SMS_WINDOW_MS = 60 * 60 * 1000;
const smsSendHistory = new Map(); // phone -> number[] (발송 성공 시각만 누적)

/** 재발송 간격(초). env: ILKKUN_SMS_COOLDOWN_SEC (기본 45, 범위 15~300) */
export function smsCooldownMs() {
  const s = Number(process.env.ILKKUN_SMS_COOLDOWN_SEC);
  const sec = Number.isFinite(s) && s > 0 ? Math.min(300, Math.max(15, s)) : 45;
  return sec * 1000;
}

/** 동일 번호 1시간당 최대 발송 성공 횟수. env: ILKKUN_SMS_MAX_PER_HOUR (기본 8, 범위 3~30) */
export function smsMaxPerHour() {
  const n = Number(process.env.ILKKUN_SMS_MAX_PER_HOUR);
  return Number.isFinite(n) && n > 0 ? Math.min(30, Math.max(3, Math.floor(n))) : 8;
}

/** null 이면 통과, 문자열이면 429 메시지 */
export function smsRateLimitRejectMessage(phone, now) {
  const cooldownMs = smsCooldownMs();
  const maxPer = smsMaxPerHour();
  const hist = smsSendHistory.get(phone) || [];
  const recent = hist.filter((t) => now - t < SMS_WINDOW_MS);
  if (recent.length >= maxPer) {
    const oldest = Math.min(...recent);
    const waitMs = Math.max(0, oldest + SMS_WINDOW_MS - now);
    const waitMin = Math.max(1, Math.ceil(waitMs / 60000));
    return `같은 번호로 인증 문자는 1시간에 최대 ${maxPer}회까지 보낼 수 있습니다. 약 ${waitMin}분 후 다시 시도해 주세요.`;
  }
  const last = recent.length ? recent[recent.length - 1] : 0;
  if (last && now - last < cooldownMs) {
    const waitSec = Math.max(1, Math.ceil((cooldownMs - (now - last)) / 1000));
    return `너무 잦은 요청입니다. ${waitSec}초 후에 다시 발송해 주세요.`;
  }
  return null;
}

export function smsRecordSuccessfulSend(phone, now) {
  const hist = smsSendHistory.get(phone) || [];
  const recent = hist.filter((t) => now - t < SMS_WINDOW_MS);
  recent.push(now);
  smsSendHistory.set(phone, recent);
}

export function requireSensEnv() {
  const accessKey = process.env.NCP_ACCESS_KEY;
  const secretKey = process.env.NCP_SECRET_KEY;
  const serviceId = process.env.SENS_SERVICE_ID;
  const from = process.env.SENS_FROM_NUMBER;
  return { accessKey, secretKey, serviceId, from };
}

export function requireAligoEnv() {
  const userId = process.env.ALIGO_USER_ID;
  const key = process.env.ALIGO_API_KEY;
  const sender = process.env.ALIGO_SENDER || '01077356899';
  return { userId, key, sender };
}

export function smsBodyBrandBracket() {
  const s = String(process.env.ILKKUN_SMS_BRAND_IN_MESSAGE || '일꾼').trim();
  return s || '일꾼';
}

export function makeSensSignature({ method, url, timestamp, accessKey, secretKey }) {
  const space = ' ';
  const newLine = '\n';
  const message = [method, space, url, newLine, timestamp, newLine, accessKey].join('');
  return crypto.createHmac('sha256', secretKey).update(message).digest('base64');
}

export async function runMatchOwnerSmsReminderTick(deps) {
  const { readJobsFile, shouldNotifyMatchStatus, normalizePhone, smsBodyBrandBracket, sendSmsWithConfiguredProvider, maskPhone, matchAlertState, MATCH_ALERT_INTERVAL_MS } = deps;
  const jobs = await readJobsFile();
  const now = Date.now();

  const existingIds = new Set(jobs.map((j) => String(j?.id)));
  for (const key of [...matchAlertState.keys()]) {
    if (!existingIds.has(key)) matchAlertState.delete(key);
  }

  for (const j of jobs) {
    const jobId = String(j?.id || '');
    if (!jobId) continue;

    const status = String(j?.status || '').trim();
    if (!shouldNotifyMatchStatus(status)) {
      matchAlertState.delete(jobId);
      continue;
    }

    const ownerPhone = normalizePhone(j?.phone || j?.ownerPhone || '');
    if (!ownerPhone || ownerPhone.length < 10) continue;

    const prev = matchAlertState.get(jobId);
    const statusChanged = !prev || prev.status !== status;
    if (statusChanged) {
      matchAlertState.set(jobId, { status, nextAt: now });
    }

    const st = matchAlertState.get(jobId);
    if (!st || now < st.nextAt) continue;

    const subjectName = String(j?.name || j?.title || '').trim() || '등록 공고';
    const content = `[${smsBodyBrandBracket()}] 매칭내역 확인 및 매칭승인 필요 (${subjectName}, 상태:${status})`;
    const sent = await sendSmsWithConfiguredProvider(smsProviderDeps, { toPhone: ownerPhone, content });
    if (!sent.ok) {
      console.error('[MATCH_ALERT_SMS] send failed', { jobId, status, reason: sent.reason });
      st.nextAt = now + MATCH_ALERT_INTERVAL_MS;
      continue;
    }
    console.log('[MATCH_ALERT_SMS] sent', { jobId, to: maskPhone(ownerPhone), provider: sent.provider, status });
    st.nextAt = now + MATCH_ALERT_INTERVAL_MS;
    st.status = status;
    matchAlertState.set(jobId, st);
  }
}

export async function sendSmsWithConfiguredProvider(deps, { toPhone, content }) {
  const { normalizePhone, requireAligoEnv, requireSensEnv, makeSensSignature } = deps;
  const phone = normalizePhone(toPhone);
  if (!phone || phone.length < 10) {
    return { ok: false, reason: 'invalid_phone' };
  }

  const aligo = requireAligoEnv();
  const sens = requireSensEnv();
  const hasAligo = !!(aligo.userId && aligo.key && aligo.sender);
  const hasSens = !!(sens.accessKey && sens.secretKey && sens.serviceId && sens.from);
  if (!hasAligo && !hasSens) {
    return { ok: false, reason: 'provider_not_configured' };
  }

  if (hasAligo) {
    const params = new URLSearchParams();
    params.set('key', aligo.key);
    params.set('user_id', aligo.userId);
    params.set('sender', normalizePhone(aligo.sender));
    params.set('receiver', phone);
    params.set('msg', content);
    const r = await fetch('https://apis.aligo.in/send/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: params.toString(),
    });
    const text = await r.text().catch(() => '');
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    if (!r.ok || !data || String(data.result_code) !== '1') {
      return { ok: false, reason: 'aligo_send_failed', detail: data || text };
    }
    return { ok: true, provider: 'aligo' };
  }

  const method = 'POST';
  const url = `/sms/v2/services/${sens.serviceId}/messages`;
  const timestamp = Date.now().toString();
  const signature = makeSensSignature({
    method,
    url,
    timestamp,
    accessKey: sens.accessKey,
    secretKey: sens.secretKey,
  });

  const r = await fetch(`https://sens.apigw.ntruss.com${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'x-ncp-iam-access-key': sens.accessKey,
      'x-ncp-apigw-timestamp': timestamp,
      'x-ncp-apigw-signature-v2': signature,
    },
    body: JSON.stringify({
      type: 'SMS',
      contentType: 'COMM',
      countryCode: '82',
      from: normalizePhone(sens.from),
      content,
      messages: [{ to: phone, content }],
    }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    return { ok: false, reason: 'sens_send_failed', detail: t };
  }
  return { ok: true, provider: 'sens' };
}
