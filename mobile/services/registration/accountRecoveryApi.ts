import { getApiBaseUrl } from '../api/apiConfig';
import { ENDPOINTS } from '../api/endpoints';

async function postJson(path: string, body: Record<string, unknown>) {
  const base = getApiBaseUrl().replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string; loginId?: string; ok?: boolean };
  return { res, data };
}

export async function postAccountRecoveryLookup(input: {
  recoveryToken: string;
  mode: 'find_id' | 'find_pw';
  name: string;
  registrationNumberFront: string;
  registrationNumberBack: string;
}): Promise<{ loginId: string }> {
  const { res, data } = await postJson(ENDPOINTS.REGISTRATION.RECOVERY_LOOKUP, {
    recoveryToken: input.recoveryToken,
    mode: input.mode,
    name: input.name.trim(),
    registrationNumberFront: input.registrationNumberFront,
    registrationNumberBack: input.registrationNumberBack,
  });
  if (!res.ok) {
    throw new Error(data.message || '계정 조회에 실패했습니다.');
  }
  const loginId = String(data.loginId || '').trim();
  if (!loginId) throw new Error('응답에 아이디가 없습니다.');
  return { loginId };
}

export async function postAccountRecoveryPassword(input: {
  recoveryToken: string;
  name: string;
  registrationNumberFront: string;
  registrationNumberBack: string;
  newPassword: string;
}): Promise<void> {
  const { res, data } = await postJson(ENDPOINTS.REGISTRATION.RECOVERY_PASSWORD, {
    recoveryToken: input.recoveryToken,
    name: input.name.trim(),
    registrationNumberFront: input.registrationNumberFront,
    registrationNumberBack: input.registrationNumberBack,
    newPassword: input.newPassword,
  });
  if (!res.ok) {
    throw new Error(data.message || '비밀번호 변경에 실패했습니다.');
  }
}
