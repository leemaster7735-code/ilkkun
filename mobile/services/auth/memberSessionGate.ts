import { AppView } from '../../types';
import { readStoredAuthUser } from '../../context/AuthContext';
import { hasStoredMemberSessionToken } from '../api/authToken';
import { performUnifiedLogout } from '../auth/performUnifiedLogout';
import { getUnifiedLogoutSystemHandler } from '../auth/unifiedLogoutBridge';
import { usersRealRepo as usersRepo } from '../repositories/usersRepo';
import { showAppAlert } from '../ui/appAlertStore';

export function canUseMemberSessionAction(isAuthenticated: boolean): boolean {
  if (!hasStoredMemberSessionToken()) return false;
  return Boolean(isAuthenticated) || readStoredAuthUser() !== null;
}

/** 만료·미로그인 세션 정리 후 로그인 화면으로 이동(새 세션 시작) */
export function forceFreshLoginSession(
  logout: () => void,
  setCurrentView: (view: AppView) => void,
  message: string,
  systemLogout?: () => void,
): void {
  void performUnifiedLogout({
    authLogout: logout,
    systemLogout: systemLogout ?? getUnifiedLogoutSystemHandler(),
    setCurrentView,
    message,
  });
}

export function promptLoginForMemberAction(
  isAuthenticated: boolean,
  logout: () => void,
  setCurrentView: (view: AppView) => void,
  message = '로그인 후 이용해 주세요.',
): boolean {
  if (canUseMemberSessionAction(isAuthenticated)) return true;
  forceFreshLoginSession(logout, setCurrentView, message);
  return false;
}

/** 등록·결제 등 — 서버 `/users/me` 로 세션 유효성 확인 후 진행 */
/** 구인·구직·일당·아르바이트 매칭 신청 — 로컬 토큰·AuthContext 확인(매칭 API가 서버 세션 검증) */
export function ensureRecruitMatchSession(opts: {
  isAuthenticated: boolean;
  logout: () => void;
  setCurrentView: (view: AppView) => void;
}): boolean {
  return promptLoginForMemberAction(
    opts.isAuthenticated,
    opts.logout,
    opts.setCurrentView,
    '로그인 후 매칭을 신청해 주세요.',
  );
}

/** 매칭 API 401·토큰 누락 — 로그인 화면으로 유도. 처리했으면 true */
export function handleRecruitMatchAuthError(
  e: unknown,
  logout: () => void,
  setCurrentView: (view: AppView) => void,
): boolean {
  const status = (e as { status?: number }).status;
  const code = (e as { code?: string }).code;
  if (status === 401 || code === 'AUTH_TOKEN_MISSING') {
    const raw = e instanceof Error ? e.message : String(e);
    const msg = raw.replace(/^서버 매칭 실패:\s*/, '').trim();
    forceFreshLoginSession(
      logout,
      setCurrentView,
      msg || '로그인 후 매칭을 신청해 주세요.',
    );
    return true;
  }
  return false;
}

export async function ensureFreshMemberSession(opts: {
  isAuthenticated: boolean;
  logout: () => void;
  setCurrentView: (view: AppView) => void;
  loginMessage?: string;
  expiredMessage?: string;
}): Promise<boolean> {
  const loginMessage = opts.loginMessage ?? '로그인 후 이용해 주세요.';
  const expiredMessage =
    opts.expiredMessage ?? '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.';

  if (!canUseMemberSessionAction(opts.isAuthenticated)) {
    forceFreshLoginSession(opts.logout, opts.setCurrentView, loginMessage);
    return false;
  }

  try {
    await usersRepo.getMyInfo();
    return true;
  } catch (e) {
    const status = (e as { status?: number })?.status;
    const code = (e as { code?: string })?.code;
    if (status === 401 || code === 'AUTH_TOKEN_MISSING') {
      forceFreshLoginSession(opts.logout, opts.setCurrentView, expiredMessage);
      return false;
    }
    return true;
  }
}
