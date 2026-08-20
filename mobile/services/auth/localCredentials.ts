import { UserRole } from '../../types';
import { loadMemberProfile } from '../profile/memberProfileStore';

export const TEST_USER_IDS = {
  EMPLOYER: 'ab7861c2-c09b-4aa8-9692-0edecb6c78ea',
  WORKER: '428401f7-2a21-4d52-86d0-19393fea5879',
};

export type LocalDemoAccount = { pw: string; role: UserRole; name: string; userId?: string };

/** 로컬 데모 로그인 계정 (회원가입 저장 비밀번호가 있으면 그 값이 우선) */
export const LOCAL_DEMO_ACCOUNTS: Record<string, LocalDemoAccount> = {
  leemaster4879: { pw: 'ping1004', role: UserRole.ADMIN, name: '최고관리자님' },
  admin: { pw: 'admin', role: UserRole.WORKER, name: '김일꾼', userId: TEST_USER_IDS.WORKER },
  admin1: { pw: 'admin1', role: UserRole.EMPLOYER, name: '일꾼상사', userId: TEST_USER_IDS.EMPLOYER },
  /** admin2 는 PC 관리자(https://admin.ilkkun.store) 전용 — 모바일 데모 계정에 넣지 않음 */
};

/** 로그인·비밀번호 변경 검증용 현재 비밀번호 (프로필에 저장된 값 우선) */
export function resolveLoginPasswordForId(loginId: string): string | undefined {
  if (!loginId) return undefined;
  const fromProfile = loadMemberProfile(loginId)?.accountPassword;
  if (fromProfile) return fromProfile;
  return LOCAL_DEMO_ACCOUNTS[loginId]?.pw;
}
