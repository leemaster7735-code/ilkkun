import { getApiBaseUrl } from '../api/apiConfig';
import { ENDPOINTS } from '../api/endpoints';
import type { MemberProfile } from '../profile/memberProfileStore';
import { loadPointBalance } from '../payment/paymentClientStore';

/**
 * 회원가입 신청 → 서버(server/data)에 저장, PC 관리자 승인 후 로그인 가능
 */
export async function submitRegistration(profile: MemberProfile): Promise<void> {
  const base = getApiBaseUrl();
  const url = `${base}${ENDPOINTS.REGISTRATION.SUBMIT}`;
  const balanceWon =
    typeof window !== 'undefined' ? Math.max(0, Math.floor(loadPointBalance() || 0)) : 0;
  const profileWithPoints: MemberProfile = { ...profile, pointBalanceWon: balanceWon };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: profileWithPoints }),
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
  if (!res.ok) {
    const err = new Error(data.message || '가입 신청에 실패했습니다.') as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
}
