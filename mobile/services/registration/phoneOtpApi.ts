import { getApiBaseUrl } from '../api/apiConfig';
import { ENDPOINTS } from '../api/endpoints';
import { safeCapacitorIsNativePlatform } from '../utils/capacitorSafe';

type PhoneOtpSendInput = {
  phone: string;
  carrier?: string;
  name?: string;
  purpose?: string;
};

const REQUEST_MS = 28_000;

/** 발송·확인이 같은 번호 키를 쓰도록 숫자만 남김 */
function normalizePhoneDigits(phone: string): string {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length >= 10 && d.startsWith('82')) return `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith('10')) return `0${d}`;
  return d;
}

function isAbortError(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && e.name === 'AbortError')
  );
}

async function postJson(path: string, body: Record<string, unknown>): Promise<Response> {
  const base = getApiBaseUrl().replace(/\/$/, '');
  const url = `${base}${path}`;
  const ac = new AbortController();
  const tid = typeof window !== 'undefined' ? window.setTimeout(() => ac.abort(), REQUEST_MS) : undefined;
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
  } catch (e) {
    if (isAbortError(e)) {
      throw new Error(
        `서버 응답이 ${Math.round(REQUEST_MS / 1000)}초 안에 오지 않았습니다. Wi‑Fi·데이터 또는 운영 API(ilkkun.store) 연결을 확인해 주세요.`,
      );
    }
    if (e instanceof TypeError) {
      throw new Error(
        '네트워크 요청에 실패했습니다. 앱(API) 배포본과 서버(CORS·Node 라우팅)를 확인해 주세요.',
      );
    }
    throw e;
  } finally {
    if (tid != null) clearTimeout(tid);
  }
}

function pickRecoveryToken(data: Record<string, unknown>): string | undefined {
  const v = data.recoveryToken ?? data.recovery_token;
  if (typeof v === 'string' && v.trim()) return v.trim();
  return undefined;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function shouldTryAltEndpoint(status: number, message: string): boolean {
  if (status === 404 || status === 405 || status === 501 || status >= 500) return true;
  if (status !== 400) return false;
  const m = String(message || '').toLowerCase();
  // auth ↔ registrations 경로 불일치·필드 차이·미발송/만료/불일치 시 반대 엔드포인트 재시도
  return (
    m.includes('name') ||
    m.includes('required') ||
    m.includes('body') ||
    m.includes('not found') ||
    m.includes('지원') ||
    m.includes('필요') ||
    m.includes('이름') ||
    m.includes('없') ||
    m.includes('만료') ||
    m.includes('일치') ||
    m.includes('요청') ||
    m.includes('확인') ||
    m.includes('입력')
  );
}

/** 휴대폰 변경·계정찾기·네이티브는 registrations(Node) 우선 — auth 경로 400 회피 */
function preferRegistrationPhonePath(purpose?: string): boolean {
  const p = String(purpose || '').trim();
  if (p === 'find_id' || p === 'find_pw' || p === 'phone_change') return true;
  return safeCapacitorIsNativePlatform();
}

/** 가입/계정찾기/휴대폰변경 인증 발송 */
export async function sendRegistrationPhoneOtp({
  phone,
  carrier,
  name,
  purpose,
}: PhoneOtpSendInput): Promise<{ devCode?: string; message?: string; provider?: string }> {
  const phoneDigits = normalizePhoneDigits(phone);
  if (phoneDigits.length < 10) {
    throw new Error('휴대폰 번호를 확인해 주세요.');
  }
  const displayName = String(name || '').trim() || '회원님';
  const bodyAuth: Record<string, unknown> = {
    phone: phoneDigits,
    name: displayName,
    purpose: purpose || undefined,
  };
  const bodyReg: Record<string, unknown> = {
    phone: phoneDigits,
    carrier: carrier || undefined,
    name: displayName,
    purpose: purpose || undefined,
  };

  const registrationSend = ENDPOINTS.REGISTRATION.PHONE_SEND;
  const authSend = ENDPOINTS.AUTH.SMS_SEND;
  const useRegistrationFirst = preferRegistrationPhonePath(purpose);
  let path = useRegistrationFirst ? registrationSend : authSend;
  let body: Record<string, unknown> = useRegistrationFirst ? bodyReg : bodyAuth;

  let res = await postJson(path, body);
  let data = (await parseJsonSafe(res)) as { message?: string; devCode?: string; provider?: string };
  if (!res.ok && shouldTryAltEndpoint(res.status, String(data.message || ''))) {
    path = useRegistrationFirst ? authSend : registrationSend;
    body = useRegistrationFirst ? bodyAuth : bodyReg;
    res = await postJson(path, body);
    data = (await parseJsonSafe(res)) as { message?: string; devCode?: string; provider?: string };
  }
  if (!res.ok) throw new Error(data.message || '인증번호 발송에 실패했습니다.');
  const message = typeof data.message === 'string' ? data.message.trim() : undefined;
  const provider = typeof data.provider === 'string' ? data.provider.trim() : undefined;
  return {
    ...(typeof data.devCode === 'string' && data.devCode.trim() ? { devCode: data.devCode.trim() } : {}),
    ...(message ? { message } : {}),
    ...(provider ? { provider } : {}),
  };
}

/**
 * 가입/계정찾기/휴대폰변경 인증 확인.
 * @param purpose 발송과 동일 경로를 쓰기 위해 전달 (phone_change → registrations 우선)
 */
export async function verifyRegistrationPhoneOtp(
  phone: string,
  code: string,
  /** 계정찾기: 발송 단계에서 purpose가 유실돼도 Node가 recoveryToken 발급 가능 */
  recoveryFlow?: 'find_id' | 'find_pw',
  purpose?: string,
): Promise<{ recoveryToken?: string }> {
  const phoneDigits = normalizePhoneDigits(phone);
  const codeDigits = String(code || '').replace(/\D/g, '').trim();
  if (phoneDigits.length < 10) {
    throw new Error('휴대폰 번호를 확인해 주세요.');
  }
  if (codeDigits.length < 4) {
    throw new Error('인증번호를 입력해 주세요.');
  }
  const body: Record<string, unknown> = { phone: phoneDigits, code: codeDigits };
  if (recoveryFlow) body.recoveryFlow = recoveryFlow;

  const useRegistrationFirst =
    Boolean(recoveryFlow) || preferRegistrationPhonePath(purpose);
  const primary = useRegistrationFirst
    ? ENDPOINTS.REGISTRATION.PHONE_VERIFY
    : ENDPOINTS.AUTH.SMS_VERIFY;
  const secondary =
    primary === ENDPOINTS.REGISTRATION.PHONE_VERIFY
      ? ENDPOINTS.AUTH.SMS_VERIFY
      : ENDPOINTS.REGISTRATION.PHONE_VERIFY;

  let res = await postJson(primary, body);
  let data = (await parseJsonSafe(res)) as Record<string, unknown> & { message?: string };
  if (!res.ok) {
    // 발송·확인 경로가 어긋난 경우(400 포함) 반대 엔드포인트 항상 재시도
    res = await postJson(secondary, body);
    data = (await parseJsonSafe(res)) as Record<string, unknown> & { message?: string };
  }
  if (!res.ok) throw new Error(data.message || '인증번호 확인에 실패했습니다.');
  const tok = pickRecoveryToken(data);
  if (recoveryFlow && !tok) {
    throw new Error(
      '인증은 완료되었으나 계정 찾기 토큰을 받지 못했습니다. API가 Node 최신본인지, nginx에서 /api/registrations/phone/verify 또는 /api/auth/sms/verify 가 Node로 가는지 확인해 주세요.',
    );
  }
  return { recoveryToken: tok };
}
