import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppView, UserRole } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { loginWithServer, fetchEmployerTradeFromMe } from '../../../services/auth/loginService';
import { getApiBaseUrl } from '../../../services/api/apiConfig';
import {
  loadMemberProfile,
  saveMemberProfile,
  resolveAdmin1EmployerProfile,
  type MemberProfile,
} from '../../../services/profile/memberProfileStore';
import { LOCAL_DEMO_ACCOUNTS, resolveLoginPasswordForId } from '../../../services/auth/localCredentials';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { resolvePostLoginView } from '../../../services/native/nativePermissionSetup';
import LoginRocketHero from '../common/LoginRocketHero';
import FindAccountModal from '../modals/FindAccountModal';
import { ScanLine, User, ArrowRight, AlertTriangle, Key, Check } from 'lucide-react';

type LoginViewProps = {
  setCurrentView: (v: AppView) => void;
  setUserRole: (r: UserRole) => void;
  setUserName?: (name: string) => void;
  /** 내정보·프로필 저장 키용 로그인 아이디 */
  setUserLoginId?: (loginId: string) => void;
  onAdminLogin?: () => void;
};

const TechInput = ({
  label,
  fieldId,
  value,
  onChange,
  type = 'text',
  placeholder,
  icon: Icon,
  isLast = false,
  dense = false,
  deferReadOnlyUntilFocus = false,
  name,
  autoComplete,
}: {
  label: string;
  fieldId: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  placeholder: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  isLast?: boolean;
  dense?: boolean;
  /** 첫 포커스 전까지 readOnly — 로그인 화면 진입 시 브라우저 자동완성으로 필드가 채워지는 것을 막음 */
  deferReadOnlyUntilFocus?: boolean;
  name?: string;
  /** 비우면 type 기본값(username / current-password). 로그인 폼은 "off" 권장 */
  autoComplete?: string;
}) => {
  const [readOnlyGuard, setReadOnlyGuard] = useState(deferReadOnlyUntilFocus);
  const [isFocused, setIsFocused] = useState(false);
  const hasValue = value.length > 0;
  const mb = dense ? (isLast ? 'mb-3' : 'mb-2') : isLast ? 'mb-6' : 'mb-4';
  const rowH = dense ? 'h-[44px]' : 'h-[52px]';

  return (
    <div className={`w-full ${mb}`}>
      <label
        className={`${dense ? 'mb-1 text-[12px]' : 'mb-2 text-[13px]'} block font-bold ${isFocused ? 'text-amber-200/95' : 'text-amber-100/55'}`}
        htmlFor={fieldId}
      >
        {label}
      </label>
      <div
        className={`
          flex ${rowH} items-stretch overflow-hidden rounded-xl border-2 bg-black/40 transition-all duration-200
          border-amber-500/35 shadow-[inset_0_1px_0_rgba(253,230,138,0.12)]
          ${isFocused ? 'border-amber-400 shadow-[0_0_0_2px_rgba(234,179,8,0.35),0_0_18px_rgba(234,179,8,0.22),inset_0_1px_0_rgba(253,230,138,0.18)]' : 'hover:border-amber-400/50 hover:shadow-[0_0_14px_rgba(234,179,8,0.12)]'}
        `}
      >
        <div
          className={`flex w-12 shrink-0 items-center justify-center border-r border-amber-500/25 bg-amber-950/20 ${isFocused ? 'text-amber-200' : 'text-amber-200/55'}`}
        >
          <Icon size={20} strokeWidth={2} />
        </div>
        <input
          id={fieldId}
          name={name}
          value={value}
          onChange={onChange}
          onFocus={() => {
            if (deferReadOnlyUntilFocus && readOnlyGuard) setReadOnlyGuard(false);
            setIsFocused(true);
          }}
          onBlur={() => setIsFocused(false)}
          readOnly={deferReadOnlyUntilFocus && readOnlyGuard}
          type={type}
          className="min-w-0 flex-1 bg-transparent px-4 text-[16px] font-semibold text-white outline-none placeholder:font-normal placeholder:text-white/35"
          placeholder={placeholder}
          autoComplete={autoComplete ?? (type === 'password' ? 'current-password' : 'username')}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <div className="flex w-10 items-center justify-center border-l border-amber-500/25 bg-amber-950/10">
          <span
            className={`h-2 w-2 rounded-full ${hasValue ? 'bg-emerald-400' : 'bg-white/20'} `}
          />
        </div>
      </div>
    </div>
  );
};

const LoginView: React.FC<LoginViewProps> = ({
  setCurrentView,
  setUserRole,
  setUserName,
  setUserLoginId,
  onAdminLogin: _onAdminLogin,
}) => {
  void _onAdminLogin;
  const auth = useAuth();
  const AUTO_LOGIN_KEY = 'ilkkun_auto_login_enabled';
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [autoLogin, setAutoLogin] = useState(() => {
    try {
      return localStorage.getItem(AUTO_LOGIN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showFindAccount, setShowFindAccount] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [canResubmitDocs, setCanResubmitDocs] = useState(false);
  const showInvalidLoginPopup = useCallback(() => {
    setLoginError('');
    setCanResubmitDocs(false);
    showAppAlert('아이디 비밀번호 확인후 이용하세요');
  }, []);

  const canSubmit = useMemo(() => id.trim().length > 0 && password.length > 0, [id, password]);

  /** 운영 API(ilkkun-node) 다운 시 로그인 전에 안내 — 502 는 앱 버그가 아니라 서버 미기동 */
  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    void (async () => {
      try {
        const base = getApiBaseUrl().replace(/\/$/, '');
        const res = await fetch(`${base}/health`, {
          method: 'GET',
          signal: ac.signal,
          headers: { Accept: 'application/json' },
        });
        if (cancelled) return;
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          setLoginError(
            `로그인 API 서버에 연결할 수 없습니다(HTTP ${res.status}).\n` +
              '서버에서 ilkkun-node(Node, :8888)가 실행 중인지 확인·재시작이 필요합니다.',
          );
        }
      } catch {
        if (!cancelled) {
          setLoginError(
            '로그인 API 서버에 연결할 수 없습니다.\n인터넷·VPN을 확인하거나 잠시 후 다시 시도해 주세요.',
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
    };
  }, []);

  const handleLogin = async () => {
    if (isLoading) return;
    if (!canSubmit) {
      showInvalidLoginPopup();
      return;
    }
    setIsLoading(true);
    setLoginError('');
    setCanResubmitDocs(false);

    try {
      const trimmedId = id.trim();

      /** PC 관리자 계정은 별도 앱 — 모바일 앱 로그인과 혼용하지 않음 */
      if (trimmedId.toLowerCase() === 'admin2') {
        showAppAlert(
          'PC 관리자 계정은 모바일 앱이 아니라\nhttps://admin.ilkkun.store 에서 로그인해 주세요.\n(일반 회원·기업 회원만 모바일에서 이용 가능합니다.)',
        );
        return;
      }

      // 로컬 데모 계정은 개발(DEV)에서만 사용합니다.
      // 운영/배포 빌드에서는 실제 서버 계정과 충돌(leemaster4879 등)할 수 있으므로 서버 로그인만 허용합니다.
      const localAccount = import.meta.env.DEV ? LOCAL_DEMO_ACCOUNTS[trimmedId] : undefined;

      if (localAccount) {
        const expectedPw = resolveLoginPasswordForId(trimmedId);
        if (!expectedPw || password !== expectedPw) {
          showInvalidLoginPopup();
          return;
        }
        setUserRole(localAccount.role);
        if (setUserName) setUserName(localAccount.name);
        setUserLoginId?.(trimmedId);
        if (trimmedId === 'admin1' && localAccount.role === UserRole.EMPLOYER) {
          const stored = loadMemberProfile('admin1');
          saveMemberProfile('admin1', resolveAdmin1EmployerProfile(stored, localAccount.name));
        }
        auth.login(
          { id: localAccount.userId || `local_${trimmedId}`, name: localAccount.name, role: localAccount.role },
          `mock-token-${trimmedId}`,
          autoLogin,
        );
        setCurrentView(resolvePostLoginView());
        return;
      }

      const { token, user } = await loginWithServer(trimmedId, password);
      let loggedInUser = user;
      if (user.role === UserRole.EMPLOYER && !String(user.tradeName || '').trim()) {
        const meTrade = await fetchEmployerTradeFromMe(token);
        if (meTrade) loggedInUser = { ...user, tradeName: meTrade };
      }
      setUserRole(loggedInUser.role);
      setUserLoginId?.(trimmedId);
      /** 가입 시 로컬에 저장된 status=Pending 이 남으면 일부 화면이 오동작할 수 있어, 승인 후 로그인 성공 시 Active 로 정리 */
      let headerDisplayName = loggedInUser.name;
      try {
        const roleStr = loggedInUser.role === UserRole.EMPLOYER ? 'Employer' : 'Worker';
        const existing = loadMemberProfile(trimmedId);
        const next: MemberProfile = {
          ...(existing || {
            id: trimmedId,
            name: loggedInUser.name,
            phone: '—',
            address: '—',
            date: new Date().toISOString(),
            role: roleStr,
            color: loggedInUser.role === UserRole.EMPLOYER ? 'purple' : 'blue',
          }),
          id: trimmedId,
          name: loggedInUser.name,
          role: roleStr,
          status: 'Active',
          accountPassword: undefined,
        };
        if (loggedInUser.memberNo) next.memberNo = loggedInUser.memberNo;
        if (loggedInUser.role === UserRole.EMPLOYER) {
          const tradeFromApi = String(loggedInUser.tradeName || '').trim();
          const tradeFromLocal =
            tradeFromApi ||
            String(next.tradeName || '').trim() ||
            String(next.business?.name || '').trim();
          if (tradeFromApi) next.tradeName = tradeFromApi;
          next.business = {
            number: next.business?.number ?? '',
            phone: next.business?.phone ?? '',
            address: next.business?.address ?? '',
            name: tradeFromLocal || next.business?.name || '',
          };
          headerDisplayName = tradeFromLocal || loggedInUser.name;
        }
        saveMemberProfile(trimmedId, next);
      } catch {
        /* ignore */
      }
      if (setUserName) setUserName(headerDisplayName);
      auth.login(
        {
          id: loggedInUser.id,
          name: loggedInUser.name,
          role: loggedInUser.role,
          ...(loggedInUser.memberNo ? { memberNo: loggedInUser.memberNo } : {}),
          ...(String(loggedInUser.tradeName || '').trim()
            ? { tradeName: String(loggedInUser.tradeName).trim() }
            : {}),
        },
        token,
        autoLogin,
      );
      setCurrentView(resolvePostLoginView());
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string; reason?: string };
      if (e?.code === 'PENDING_APPROVAL') {
        showAppAlert('가입 신청이 접수된 상태입니다. PC 관리자 검수·승인이 완료된 뒤에 로그인할 수 있습니다.');
        return;
      }
      if (e?.code === 'WITHDRAWN') {
        showAppAlert(e?.message || '탈퇴 처리된 계정입니다. 다시 가입해 주세요.');
        return;
      }
      if (e?.code === 'REJECTED') {
        const reason = String(e.reason || '').trim();
        showAppAlert(`서류 검수가 반려되었습니다.${reason ? `\n사유: ${reason}` : ''}\n아래 버튼으로 서류를 다시 제출할 수 있습니다.`);
        return;
      }
      const msg =
        e?.message && typeof e.message === 'string' ? e.message.trim() : '';
      if (msg && msg !== '로그인에 실패했습니다.') {
        const serverDown =
          /502|503|504/.test(msg) ||
          msg.includes('서버가 응답하지 않') ||
          msg.includes('연결할 수 없습니다');
        if (serverDown) {
          setLoginError(msg);
          return;
        }
        showAppAlert(msg);
        return;
      }
      showInvalidLoginPopup();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mil-login-page relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-[#050B14]">
      <div className="mil-login-page relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#050B14] font-sans text-white">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,#020617_0%,#050B14_38%,#0c1220_100%)]" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.22]"
          style={{
            backgroundImage: `linear-gradient(rgba(148,163,184,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.06)_1px,transparent_1px)`,
            backgroundSize: '28px 28px',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[min(28vh,220px)] bg-gradient-to-b from-cyan-500/12 via-transparent to-transparent" />

        <div className="relative z-10 flex h-full min-h-0 flex-1 flex-col overflow-hidden px-3 pt-2 sm:px-6 [text-rendering:optimizeLegibility]">
          {/* 로켓·로그인 카드·하단 문구: 화면 세로 중앙 */}
          <div className="mx-auto flex min-h-0 w-full max-w-[min(100%,400px)] flex-1 flex-col items-stretch justify-center gap-3 py-2 sm:gap-3.5 sm:py-3">
            <LoginRocketHero />
            <div className="w-full shrink-0">
              {/* 로그인 카드: 배경 글로우 + 회전 테두리 + 안쪽 살짝 떠 있는 3D 패널 */}
              <div className="mil-login-card-stack relative px-1 pt-1">
                {/* 회전 네온은 ::before(전체) + 아래 안쪽 패널이 가운데를 가려서, 바깥~안쪽 사이 고리에만 보임 */}
                <div className="mil-login-card-ring relative overflow-hidden rounded-2xl border border-white/[0.06] shadow-[0_28px_80px_-32px_rgba(0,0,0,0.75),inset_0_0_0_1px_rgba(255,255,255,0.04)]">
                  <div className="mil-login-card-raised relative z-10 m-[4px] min-h-0 rounded-2xl border border-white/[0.09] bg-[#0c1219] p-2.5 shadow-[0_10px_28px_-6px_rgba(0,0,0,0.65),0_3px_0_0_rgba(255,255,255,0.04),inset_0_1px_0_rgba(255,255,255,0.07)] sm:p-3.5">
                  <form
                    method="post"
                    autoComplete="off"
                    className="contents"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleLogin();
                    }}
                  >
                  {/* 브라우저가 첫 번째 text/password에 자격 증명을 넣도록 유도해 실제 필드는 비워 둠 */}
                  <div
                    className="pointer-events-none absolute left-[-9999px] top-0 z-[-1] h-px w-px overflow-hidden opacity-0"
                    aria-hidden
                  >
                    <input type="text" name="ilkkun_decoy_user" autoComplete="username" tabIndex={-1} />
                    <input type="password" name="ilkkun_decoy_pw" autoComplete="current-password" tabIndex={-1} />
                  </div>
                  <div className="mb-3 text-center">
                    <h2
                      data-ilkkun-brand-wordmark
                      className="ilkkun-brand-gugi text-transparent bg-clip-text bg-gradient-to-r from-cyan-200 via-sky-300 to-violet-300 [transform:translateZ(0)]"
                      style={{
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        textShadow:
                          '0 0 20px rgba(34,211,238,0.28), 0 0 6px rgba(167,139,250,0.2)',
                      }}
                    >
                      일꾼 플랫폼
                    </h2>
                    <div
                      className="mx-auto mt-2.5 h-px w-[min(100%,14rem)] rounded-full bg-gradient-to-r from-transparent via-cyan-400/75 to-transparent"
                      aria-hidden
                    />
                    <p className="mt-2.5 text-[10px] font-medium uppercase tracking-[0.38em] text-slate-400/80">
                      Administrator
                    </p>
                  </div>
                  <TechInput
                    label="아이디"
                    fieldId="login-id"
                    name="ilkkun-login-id"
                    value={id}
                    onChange={(e) => setId(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                    icon={User}
                    placeholder="아이디를 입력하세요"
                    dense
                    autoComplete="off"
                  />

                  <TechInput
                    label="비밀번호"
                    fieldId="login-password"
                    name="ilkkun-login-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    icon={Key}
                    placeholder="비밀번호를 입력하세요"
                    isLast
                    dense
                    autoComplete="off"
                  />
                  </form>

                  <label className="mb-2 flex cursor-pointer items-center gap-2">
                    <div
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-md border-2 transition-colors ${autoLogin ? 'border-cyan-400 bg-cyan-500' : 'border-white/25 bg-white/5'}`}
                    >
                      {autoLogin ? <Check size={12} className="text-white" strokeWidth={3} /> : null}
                    </div>
                    <input
                      type="checkbox"
                      checked={autoLogin}
                      onChange={(e) => setAutoLogin(e.target.checked)}
                      className="sr-only"
                    />
                    <span className="text-[13px] font-semibold text-white/60">자동 로그인</span>
                  </label>

                  {loginError ? (
                    <div className="mb-2 flex gap-2 rounded-lg border border-red-500/35 bg-red-950/40 p-2">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-400" />
                      <div className="min-w-0 flex-1">
                        {loginError.split('\n').map((line, i) => (
                          <p key={i} className="text-[13px] font-medium leading-relaxed text-red-200">
                            {line}
                          </p>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginError('');
                          setCanResubmitDocs(false);
                        }}
                        className="shrink-0 text-red-300/80 hover:text-red-200"
                        aria-label="닫기"
                      >
                        ×
                      </button>
                    </div>
                  ) : null}

                  {canResubmitDocs ? (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const tid = id.trim();
                          if (tid) sessionStorage.setItem('ilkkun_signup_resubmit_hint', tid);
                        } catch {
                          /* ignore */
                        }
                        setLoginError('');
                        setCanResubmitDocs(false);
                        setCurrentView(AppView.MOBILE_SIGNUP);
                      }}
                      className="mb-2 flex h-11 w-full items-center justify-center rounded-xl border border-amber-500/50 bg-amber-500/15 text-[13px] font-bold text-amber-200 transition-colors hover:bg-amber-500/25"
                    >
                      서류 다시 제출 (회원가입)
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleLogin}
                    disabled={isLoading}
                    className={`
                mil-login-submit mil-login-submit--future group relative mt-1 flex h-12 w-full select-none items-center justify-center overflow-hidden rounded-lg border text-[15px] font-semibold tracking-[0.22em]
                transition-[transform,box-shadow,border-color] duration-200 ease-out
                ${isLoading ? 'cursor-not-allowed' : 'active:scale-[0.99]'}
              `}
                  >
                    <span className="mil-login-submit-grid pointer-events-none absolute inset-0 rounded-[inherit]" aria-hidden />
                    <span className="mil-login-submit-scan pointer-events-none absolute inset-0 rounded-[inherit]" aria-hidden />
                    <span className="mil-login-submit-corners pointer-events-none absolute inset-0 rounded-[inherit]" aria-hidden />
                    {isLoading ? (
                      <>
                        <ScanLine className="relative z-[2] animate-spin text-cyan-200/90" size={18} strokeWidth={2} />
                        <span className="relative z-[2] text-cyan-100/95">확인 중</span>
                      </>
                    ) : (
                      <span className="mil-login-submit-label relative z-[2]">로그인</span>
                    )}
                  </button>

                  <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                    <div className="flex gap-2">
                    <button
                      type="button"
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-[11px] font-bold text-white/80 transition-colors hover:border-cyan-500/35 hover:bg-cyan-500/10 hover:text-cyan-200"
                      onClick={() => setCurrentView(AppView.MOBILE_ROLE_SELECT)}
                    >
                      회원가입
                      <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-[11px] font-bold text-white/80 transition-colors hover:border-amber-500/35 hover:bg-amber-500/10 hover:text-amber-200"
                      onClick={() => setShowFindAccount(true)}
                    >
                      계정 찾기
                    </button>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>

            <p className="ilkkun-brand-gugi shrink-0 px-1 pt-1 text-center text-[10px] font-semibold leading-snug tracking-tight text-white/40 pb-[max(0.85rem,calc(env(safe-area-inset-bottom,0px)+0.65rem))]">
              일꾼-실시간 양방향매칭서비스
            </p>
          </div>
        </div>

        {showFindAccount && <FindAccountModal onClose={() => setShowFindAccount(false)} />}
      </div>
    </div>
  );
};

export default LoginView;
