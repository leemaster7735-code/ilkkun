import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Lock, User, ChevronRight, AlertCircle, Smartphone, Mail, X, Check, Loader2, ScanLine, ChevronDown } from 'lucide-react';
import AdminLoginRocketHero from '../../common/AdminLoginRocketHero';
import { adminAlert } from '../../../utils/adminDialog';
import { type AdminSession } from '../../../services/adminSession';
import { resolveViteAdminBearer } from '../../../services/api/adminBearerResolve';
import { adminNodeApiUrl } from '../../../services/api/adminNodeApi';
import { AdminGrade } from '../../../types';

interface AdminLoginViewProps {
    onLoginSuccess: (session: AdminSession) => void;
}

type LoginPhase = 'credentials' | 'otp';

const CARRIERS = ['SKT', 'KT', 'LGU+', 'SKT 알뜰폰', 'KT 알뜰폰', 'LGU+ 알뜰폰'];

function adminPcApiUrl(apiPath: string): string {
    const p = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
    return adminNodeApiUrl(p);
}

function formatLoginApiError(err: unknown, phase: 'request' | 'verify'): string {
    if (err instanceof TypeError) {
        const hint =
            phase === 'request'
                ? '서버에 연결하지 못했습니다. 로컬 개발 시 mobile/server(Node 8888) 실행·vite 프록시(/api)를 확인하세요.'
                : '서버에 연결하지 못했습니다. 네트워크·Node 실행 상태를 확인하세요.';
        return hint;
    }
    return err instanceof Error ? err.message : phase === 'request' ? '로그인 요청에 실패했습니다.' : '휴대폰 인증에 실패했습니다.';
}

function mapAdminGrade(s: string): AdminGrade {
    if (s === 'A') return AdminGrade.A;
    if (s === 'C') return AdminGrade.C;
    return AdminGrade.B;
}

function isProductionAdminHost(): boolean {
    if (typeof window === 'undefined') return false;
    const h = String(window.location.hostname || '').toLowerCase();
    return h === 'admin.ilkkun.store' || h.endsWith('.admin.ilkkun.store');
}

const AdminLoginView: React.FC<AdminLoginViewProps> = ({ onLoginSuccess }) => {
    const fieldNameNonce = useId().replace(/:/g, '');
    const [id, setId] = useState('');
    const [pw, setPw] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    /** 제출·이탈 후 입력 DOM을 새로 마운트해 자동완성·스냅샷 잔류 완화 */
    const [phase, setPhase] = useState<LoginPhase>('credentials');
    const [loginOtpInput, setLoginOtpInput] = useState('');
    const [pendingChallengeId, setPendingChallengeId] = useState<string | null>(null);
    const [pendingLoginId, setPendingLoginId] = useState('');
    const [pendingOtpPhoneMask, setPendingOtpPhoneMask] = useState('');
    const [credentialFieldKey, setCredentialFieldKey] = useState(0);
    /** OTP 재발송용 — 화면에서는 clearLoginCredentials 로 비움 */
    const pendingPasswordRef = useRef('');

    // --- Find Account Modal States ---
    const [showFindModal, setShowFindModal] = useState(false);
    const [findTab, setFindTab] = useState<'id' | 'pw'>('id');
    const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
    
    // Step 1: Input & Verify, Step 2: Result
    const [findStep, setFindStep] = useState(1); 
    
    const [findName, setFindName] = useState('');
    const [findCarrier, setFindCarrier] = useState(''); // 통신사
    const [findContact, setFindContact] = useState('');
    const [authCode, setAuthCode] = useState('');

    const prodAdminApiTokenMissing = useMemo(
        () => isProductionAdminHost() && !resolveViteAdminBearer(),
        [],
    );

    const clearLoginCredentials = useCallback(() => {
        setId('');
        setPw('');
        setCredentialFieldKey((k) => k + 1);
    }, []);

    useEffect(() => {
        const onPageShow = (ev: Event) => {
            const e = ev as PageTransitionEvent;
            if (e.persisted) clearLoginCredentials();
        };
        const onPageHide = () => {
            clearLoginCredentials();
        };
        const onPopState = () => {
            clearLoginCredentials();
        };
        window.addEventListener('pageshow', onPageShow);
        window.addEventListener('pagehide', onPageHide);
        window.addEventListener('popstate', onPopState);
        return () => {
            window.removeEventListener('pageshow', onPageShow);
            window.removeEventListener('pagehide', onPageHide);
            window.removeEventListener('popstate', onPopState);
        };
    }, [clearLoginCredentials]);

    /** 이 화면이 마운트된 동안만 로그인 폼에 대한 캐시 억제 힌트(브라우저·프록시에 힌트) */
    useEffect(() => {
        const meta = document.createElement('meta');
        meta.httpEquiv = 'Cache-Control';
        meta.content = 'no-store, no-cache, must-revalidate, max-age=0';
        meta.setAttribute('data-admin-login-cache', '1');
        document.head.appendChild(meta);
        return () => {
            meta.remove();
        };
    }, []);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        const submittedId = id.trim();
        const submittedPw = pw;
        setError('');
        clearLoginCredentials();
        setLoading(true);

        void (async () => {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 45000);
            try {
                const res = await fetch(adminPcApiUrl('/api/admin/pc-2fa/login-request'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ loginId: submittedId, password: submittedPw }),
                    signal: controller.signal,
                });
                const j = (await res.json().catch(() => ({}))) as {
                    message?: string;
                    challengeId?: string;
                    phoneMask?: string;
                };
                if (!res.ok) {
                    throw new Error(j.message || '아이디·비밀번호 또는 문자 발송을 확인해 주세요.');
                }
                if (!j.challengeId) {
                    throw new Error('서버 응답이 올바르지 않습니다. Node를 최신으로 배포했는지 확인해 주세요.');
                }
                pendingPasswordRef.current = submittedPw;
                setPendingChallengeId(j.challengeId);
                setPendingLoginId(submittedId.toLowerCase());
                setPendingOtpPhoneMask(String(j.phoneMask || '등록 휴대폰'));
                setLoginOtpInput('');
                setPhase('otp');
            } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') {
                    setError('서버 응답이 지연되고 있습니다. SMS 설정·네트워크를 확인한 뒤 다시 시도해 주세요.');
                } else {
                    setError(formatLoginApiError(err, 'request'));
                }
            } finally {
                window.clearTimeout(timeoutId);
                setLoading(false);
            }
        })();
    };

    const handleVerifyLoginOtp = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!pendingChallengeId || !pendingLoginId) {
            setPhase('credentials');
            return;
        }
        void (async () => {
            try {
                const res = await fetch(adminPcApiUrl('/api/admin/pc-2fa/login-verify'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({
                        challengeId: pendingChallengeId,
                        loginId: pendingLoginId,
                        code: loginOtpInput.replace(/\D/g, ''),
                    }),
                });
                const j = (await res.json().catch(() => ({}))) as {
                    message?: string;
                    session?: { adminId: string; grade: string };
                };
                if (!res.ok || !j.session?.adminId) {
                    throw new Error(j.message || '인증번호가 올바르지 않습니다.');
                }
                const session: AdminSession = {
                    adminId: j.session.adminId,
                    grade: mapAdminGrade(String(j.session.grade || 'B')),
                };
                onLoginSuccess(session);
                setLoginOtpInput('');
                setPendingChallengeId(null);
                setPendingLoginId('');
                setPendingOtpPhoneMask('');
            } catch (err) {
                setError(formatLoginApiError(err, 'verify'));
            }
        })();
    };

    const handleResendLoginOtp = () => {
        if (!pendingLoginId || loading) return;
        const password = pendingPasswordRef.current;
        if (!password) {
            setError('비밀번호가 없습니다. 아이디·비밀번호를 다시 입력해 주세요.');
            setPhase('credentials');
            return;
        }
        setError('');
        setLoading(true);
        void (async () => {
            try {
                const res = await fetch(adminPcApiUrl('/api/admin/pc-2fa/login-request'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ loginId: pendingLoginId, password }),
                });
                const j = (await res.json().catch(() => ({}))) as {
                    message?: string;
                    challengeId?: string;
                    phoneMask?: string;
                };
                if (!res.ok) {
                    throw new Error(j.message || '인증번호 재발송에 실패했습니다.');
                }
                if (!j.challengeId) {
                    throw new Error('서버 응답이 올바르지 않습니다.');
                }
                setPendingChallengeId(j.challengeId);
                if (j.phoneMask) setPendingOtpPhoneMask(String(j.phoneMask));
                setLoginOtpInput('');
                await adminAlert('인증번호를 다시 발송했습니다.', 'success');
            } catch (err) {
                setError(formatLoginApiError(err, 'request'));
            } finally {
                setLoading(false);
            }
        })();
    };

    const handleBackToCredentials = () => {
        pendingPasswordRef.current = '';
        setPendingChallengeId(null);
        setPendingLoginId('');
        setLoginOtpInput('');
        setPendingOtpPhoneMask('');
        setError('');
        setPhase('credentials');
    };

    // Find Account Handlers
    const resetFindModal = () => {
        setFindStep(1);
        setFindName('');
        setFindCarrier('');
        setFindContact('');
        setAuthCode('');
        setError('');
    };

    const handleSendAuth = async () => {
        if (!findName) {
            await adminAlert('이름을 입력해주세요.', 'error');
            return;
        }
        if (authMethod === 'phone') {
            if (!findCarrier) {
                await adminAlert('통신사를 선택해주세요.', 'error');
                return;
            }
            if (!findContact) {
                await adminAlert('휴대폰 번호를 입력해주세요.', 'error');
                return;
            }
        } else {
            if (!findContact) {
                await adminAlert('이메일 주소를 입력해주세요.', 'error');
                return;
            }
        }
        
        await adminAlert(`[모의 발송] ${authMethod === 'phone' ? '휴대폰' : '이메일'}으로 인증번호가 발송되었습니다.\n인증번호: 123456`, 'info');
    };

    const handleVerifyAuth = async () => {
        if (!authCode) {
            await adminAlert('인증번호를 입력해주세요.', 'error');
            return;
        }
        if (authCode === '123456') {
            setFindStep(2); // Move to Result
        } else {
            await adminAlert('인증번호가 일치하지 않습니다.', 'error');
        }
    };

    return (
        <div
            id="admin-login-scope"
            className="relative flex h-full min-h-screen w-full items-center justify-center overflow-hidden"
        >
            {/* 배경: admin.theme.css #admin-login-scope 차콜 그라데이션 + 은은한 블루 광원 */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[-18%] left-[-8%] h-[48%] w-[48%] rounded-full bg-blue-600/12 blur-[110px]" />
                <div className="absolute bottom-[-18%] right-[-8%] h-[48%] w-[48%] rounded-full bg-blue-500/10 blur-[110px]" />
                <div className="absolute inset-0 bg-[linear-gradient(rgba(120,150,190,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(120,150,190,0.05)_1px,transparent_1px)] bg-[size:28px_28px] opacity-50" />
            </div>

            <div className="admin-login-scale-70 relative z-10 w-full max-w-md px-6 py-8 sm:px-8">
                <AdminLoginRocketHero />

                <div className="admin-login-card group relative space-y-5 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/75 p-6 shadow-[8px_10px_22px_rgba(0,0,0,0.5),-5px_-5px_16px_rgba(255,255,255,0.04),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl sm:p-8">
                    <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-cyan-500 via-fuchsia-500 to-cyan-500 opacity-60" />

                    <div className="text-center">
                        <h2
                            className="font-['Gugi'] text-2xl text-transparent bg-clip-text bg-gradient-to-r from-cyan-200 via-sky-300 to-violet-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)] md:text-3xl [transform:translateZ(0)]"
                            style={{
                                WebkitBackgroundClip: 'text',
                                backgroundClip: 'text',
                            }}
                        >
                            {phase === 'otp' ? '휴대폰 OTP 인증' : '일꾼 플랫폼 로그인'}
                        </h2>
                        <p className="mt-4 px-2 text-center text-[11px] leading-relaxed text-white/45 sm:text-xs">
                            {phase === 'credentials' &&
                                '아이디·비밀번호 확인 후 등록 휴대폰으로 SMS 인증번호가 한 번 발송됩니다.'}
                            {phase === 'otp' && pendingOtpPhoneMask && (
                                <>
                                    <span className="text-cyan-300/90">{pendingOtpPhoneMask}</span> 번호로 발송된 6자리 인증번호를
                                    입력해 주세요.
                                </>
                            )}
                        </p>
                        <div
                            className="mx-auto mt-2.5 h-px w-14 rounded-full bg-gradient-to-r from-transparent via-cyan-400/75 to-transparent"
                            aria-hidden
                        />
                    </div>

                    {error ? (
                        <div className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400 animate-[fadeIn_0.2s_ease-out]">
                            <AlertCircle size={14} />
                            {error}
                        </div>
                    ) : null}

                    {phase === 'credentials' ? (
                        <form onSubmit={handleLogin} method="post" action="#" autoComplete="off" className="admin-login-form space-y-5">
                            <div className="space-y-1">
                                <label className="ml-1 text-[10px] font-bold text-white/40">아이디</label>
                                <div className="relative group/input">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                                        <User size={18} className="text-white/30 transition-colors group-focus-within/input:text-cyan-400" />
                                    </div>
                                    <input
                                        key={`admin-id-${fieldNameNonce}-${credentialFieldKey}`}
                                        type="text"
                                        name={`admin-id-${fieldNameNonce}-${credentialFieldKey}`}
                                        id={`admin-id-${fieldNameNonce}-${credentialFieldKey}`}
                                        value={id}
                                        onChange={(e) => setId(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                                        className="admin-login-field-input admin-login-field-input--icon"
                                        autoComplete="off"
                                        autoCorrect="off"
                                        autoCapitalize="off"
                                        spellCheck={false}
                                        inputMode="text"
                                        data-lpignore="true"
                                        data-1p-ignore="true"
                                        data-form-type="other"
                                        data-bwignore="true"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="ml-1 text-[10px] font-bold text-white/40">비밀번호</label>
                                <div className="relative group/input">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                                        <Lock size={18} className="text-white/30 transition-colors group-focus-within/input:text-cyan-400" />
                                    </div>
                                    <input
                                        key={`admin-pw-${fieldNameNonce}-${credentialFieldKey}`}
                                        type="password"
                                        name={`admin-pw-${fieldNameNonce}-${credentialFieldKey}`}
                                        id={`admin-pw-${fieldNameNonce}-${credentialFieldKey}`}
                                        value={pw}
                                        onChange={(e) => setPw(e.target.value.replace(/[ㄱ-ㅎ|ㅏ-ㅣ|가-힣]/g, ''))}
                                        className="admin-login-field-input admin-login-field-input--icon"
                                        autoComplete="new-password"
                                        autoCorrect="off"
                                        autoCapitalize="off"
                                        spellCheck={false}
                                        data-lpignore="true"
                                        data-1p-ignore="true"
                                        data-form-type="other"
                                        data-bwignore="true"
                                    />
                                </div>
                            </div>

                            <div className="mb-2 flex items-center justify-between px-1 text-xs text-white/40">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFindTab('id');
                                        resetFindModal();
                                        setShowFindModal(true);
                                    }}
                                    className="transition-colors hover:text-cyan-400"
                                >
                                    아이디 찾기
                                </button>
                                <div className="h-3 w-px bg-white/10" aria-hidden />
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFindTab('pw');
                                        resetFindModal();
                                        setShowFindModal(true);
                                    }}
                                    className="transition-colors hover:text-cyan-400"
                                >
                                    비밀번호 찾기
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="admin-login-btn-primary relative overflow-hidden rounded-xl border border-cyan-500/30 bg-slate-900 text-sm font-bold transition-all hover:border-cyan-400 hover:shadow-[0_0_30px_rgba(34,211,238,0.2)] active:scale-[0.98] group/btn disabled:opacity-70"
                            >
                                <div className="absolute inset-0 bg-gradient-to-r from-cyan-600/20 to-purple-600/20 transition-opacity group-hover/btn:opacity-100" />
                                <div className="relative z-10 flex h-full items-center justify-center gap-2">
                                    {loading ? (
                                        <>
                                            <Loader2 size={18} className="animate-spin text-cyan-400" />
                                            <span className="uppercase text-white">Verifying...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span className="uppercase text-white transition-colors group-hover/btn:text-cyan-50">
                                                인증번호 받기 (SMS)
                                            </span>
                                            <ChevronRight size={16} className="text-cyan-400 transition-transform group-hover/btn:translate-x-1" />
                                        </>
                                    )}
                                </div>
                                {!loading ? (
                                    <div className="pointer-events-none absolute top-0 bottom-0 left-[-100%] w-1/2 skew-x-[-20deg] bg-gradient-to-r from-transparent via-white/10 to-transparent group-hover/btn:animate-[shimmer_1s_infinite]" />
                                ) : null}
                            </button>
                        </form>
                    ) : null}

                    {phase === 'otp' && pendingChallengeId && pendingLoginId ? (
                        <form onSubmit={handleVerifyLoginOtp} method="post" action="#" autoComplete="off" className="admin-login-form space-y-5">
                            <div className="space-y-1">
                                <label className="ml-1 text-[10px] font-bold text-white/40">인증번호</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={loginOtpInput}
                                    onChange={(e) => setLoginOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    className="admin-login-field-input admin-login-field-input--otp"
                                    placeholder="000000"
                                    maxLength={6}
                                    autoComplete="one-time-code"
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                />
                            </div>
                            <div className="min-h-[7.5rem] flex-1" aria-hidden />
                            <button
                                type="submit"
                                className="admin-login-btn-primary relative overflow-hidden rounded-xl border border-emerald-500/35 bg-slate-900 text-sm font-bold transition-all hover:border-emerald-400 hover:shadow-[0_0_28px_rgba(16,185,129,0.18)] active:scale-[0.98]"
                            >
                                <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/20 to-cyan-600/15 opacity-90" />
                                <span className="relative z-10 flex h-full items-center justify-center uppercase text-white">
                                    로그인 완료
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => void handleResendLoginOtp()}
                                className="admin-login-btn-secondary rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-sm text-cyan-100/90 transition-colors hover:bg-cyan-500/15 hover:text-white disabled:opacity-50"
                            >
                                인증번호 다시 받기 (SMS)
                            </button>
                            <button
                                type="button"
                                onClick={handleBackToCredentials}
                                className="admin-login-btn-secondary rounded-xl border border-white/10 bg-white/5 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                            >
                                아이디·비밀번호 다시 입력
                            </button>
                        </form>
                    ) : null}
                </div>

                {prodAdminApiTokenMissing ? (
                    <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-950/50 px-4 py-3 text-left text-[11px] leading-relaxed text-amber-100/95">
                        <strong className="text-amber-50">Node 관리자 API 토큰이 없습니다.</strong> 이 화면의 로그인(admin2)과 별개로, 대시보드·신규가입·광고 등은 서버{' '}
                        <code className="rounded bg-black/35 px-1">ILKKUN_ADMIN_TOKEN</code>과 같은 값이 브라우저에 있어야 합니다. 모바일 DB 작업만으로는 여기가 자동으로
                        고쳐지지 않습니다.
                        <span className="mt-2 block text-amber-200/85">
                            <strong className="text-amber-50/95">우선순위:</strong> 빌드 <code className="rounded bg-black/35 px-1">.env</code>의{' '}
                            <code className="rounded bg-black/35 px-1">VITE_ADMIN_API_BEARER</code> (또는 <code className="rounded bg-black/35 px-1">ILKKUN_ADMIN_TOKEN</code> — vite가
                            번들에 넣음) → <code className="rounded bg-black/35 px-1">index.html</code> meta → 그다음에만{' '}
                            <code className="rounded bg-black/35 px-1">localStorage</code>. PC에서 <code className="rounded bg-black/35 px-1">npm run build</code> 후{' '}
                            <code className="rounded bg-black/35 px-1">dist</code> 전체를 다시 올리세요. Nginx는{' '}
                            <code className="rounded bg-black/35 px-1">deploy/nginx-ilkkun-admin-subdomain-full-replace.conf</code> 참고.
                        </span>
                    </div>
                ) : null}

                <p className="mt-8 text-center font-['Gugi'] text-sm text-transparent bg-clip-text bg-gradient-to-r from-cyan-200 via-sky-300 to-violet-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)] sm:text-[15px]">
                    일꾼 실시간양방향매칭서비스
                </p>
            </div>

            {/* --- Find Account Modal --- */}
            {showFindModal && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md animate-[fadeIn_0.2s_ease-out]" onClick={() => setShowFindModal(false)}>
                    <div
                        className="relative flex w-full max-w-[420px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-900 font-['Gugi'] shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        
                        {/* Modal Header */}
                        <div className="p-5 border-b border-white/10 flex justify-between items-center bg-white/5">
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                <ScanLine size={20} className="text-cyan-400" />
                                계정 찾기
                            </h3>
                            <button onClick={() => setShowFindModal(false)} className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        {/* Tabs */}
                        <div className="flex border-b border-white/5 bg-black/20">
                            <button 
                                onClick={() => { setFindTab('id'); resetFindModal(); }}
                                className={`flex-1 py-4 text-xs font-bold transition-colors relative ${findTab === 'id' ? 'text-cyan-400' : 'text-white/40 hover:text-white/70'}`}
                            >
                                아이디 찾기
                                {findTab === 'id' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-400 shadow-[0_0_10px_cyan]"></div>}
                            </button>
                            <button 
                                onClick={() => { setFindTab('pw'); resetFindModal(); }}
                                className={`flex-1 py-4 text-xs font-bold transition-colors relative ${findTab === 'pw' ? 'text-cyan-400' : 'text-white/40 hover:text-white/70'}`}
                            >
                                비밀번호 찾기
                                {findTab === 'pw' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-400 shadow-[0_0_10px_cyan]"></div>}
                            </button>
                        </div>

                        {/* Modal Content */}
                        <div className="p-6">
                            {findStep === 1 && (
                                <div className="space-y-5 animate-[fadeIn_0.3s_ease-out]">
                                    <div className="flex p-1 bg-black/40 rounded-xl border border-white/5">
                                        <button 
                                            onClick={() => { setAuthMethod('phone'); setFindContact(''); }}
                                            className={`flex-1 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${authMethod === 'phone' ? 'bg-cyan-600 text-white shadow-lg' : 'text-white/30 hover:text-white/60'}`}
                                        >
                                            <Smartphone size={14} /> 휴대폰 인증
                                        </button>
                                        <button 
                                            onClick={() => { setAuthMethod('email'); setFindContact(''); }}
                                            className={`flex-1 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${authMethod === 'email' ? 'bg-cyan-600 text-white shadow-lg' : 'text-white/30 hover:text-white/60'}`}
                                        >
                                            <Mail size={14} /> 이메일 인증
                                        </button>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="space-y-1">
                                            <label className="ml-1 text-[10px] font-bold text-white/40">이름</label>
                                            <input 
                                                type="text" 
                                                value={findName}
                                                onChange={(e) => setFindName(e.target.value)}
                                                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-white text-sm outline-none focus:border-cyan-500 transition-colors"
                                                placeholder="이름 입력"
                                            />
                                        </div>

                                        {authMethod === 'phone' ? (
                                            <div className="space-y-1">
                                                <label className="ml-1 text-[10px] font-bold text-white/40">휴대폰 번호</label>
                                                <div className="space-y-2">
                                                    {/* Carrier Select */}
                                                    <div className="relative">
                                                        <select 
                                                            value={findCarrier}
                                                            onChange={(e) => setFindCarrier(e.target.value)}
                                                            className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-white text-sm outline-none focus:border-cyan-500 transition-colors appearance-none cursor-pointer"
                                                        >
                                                            <option value="" className="bg-slate-900 text-white/50">통신사 선택</option>
                                                            {CARRIERS.map(c => <option key={c} value={c} className="bg-slate-900">{c}</option>)}
                                                        </select>
                                                        <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                                                    </div>
                                                    
                                                    <input 
                                                        type="tel" 
                                                        value={findContact}
                                                        onChange={(e) => setFindContact(e.target.value)}
                                                        className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-white text-sm outline-none focus:border-cyan-500 transition-colors"
                                                        placeholder="'-' 없이 휴대폰 번호 입력"
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="space-y-1">
                                                <label className="ml-1 text-[10px] font-bold text-white/40">이메일 주소</label>
                                                <input 
                                                    type="email" 
                                                    value={findContact}
                                                    onChange={(e) => setFindContact(e.target.value)}
                                                    className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-white text-sm outline-none focus:border-cyan-500 transition-colors"
                                                    placeholder="example@email.com"
                                                />
                                            </div>
                                        )}
                                        
                                        <button 
                                            onClick={handleSendAuth}
                                            className="w-full h-12 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-sm transition-colors border border-white/10"
                                        >
                                            인증번호 받기
                                        </button>
                                        
                                        {/* Verification Code Input (Always Visible) */}
                                        <div className="pt-2 border-t border-white/5">
                                            <label className="mb-1 ml-1 block text-[10px] font-bold text-white/40">인증번호 입력</label>
                                            <input 
                                                type="text" 
                                                value={authCode}
                                                onChange={(e) => setAuthCode(e.target.value)}
                                                className="h-12 w-full rounded-xl border border-cyan-500/50 bg-black/40 px-4 text-center text-lg tracking-[0.5em] text-white outline-none transition-all placeholder:text-xs placeholder:tracking-normal placeholder:text-white/20 focus:shadow-[0_0_15px_rgba(6,182,212,0.2)]"
                                                placeholder="인증번호 6자리"
                                                maxLength={6}
                                            />
                                        </div>
                                    </div>

                                    <button 
                                        onClick={handleVerifyAuth}
                                        className="w-full h-12 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl text-sm transition-colors shadow-lg shadow-cyan-900/30"
                                    >
                                        인증 확인
                                    </button>
                                </div>
                            )}

                            {findStep === 2 && (
                                <div className="space-y-6 text-center animate-[fadeIn_0.3s_ease-out]">
                                    <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto border border-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                                        <Check size={32} className="text-emerald-400" />
                                    </div>
                                    
                                    <div>
                                        <h4 className="text-lg font-bold text-white mb-2">
                                            {findTab === 'id' ? '아이디 찾기 성공' : '비밀번호 재설정'}
                                        </h4>
                                        {findTab === 'id' ? (
                                            <div className="bg-white/5 border border-white/10 rounded-xl p-4 mt-4">
                                                <p className="text-xs text-white/50 mb-1">회원님의 아이디는</p>
                                                <p className="text-xl font-bold text-cyan-400 tracking-wide">admin2</p>
                                                <p className="text-xs text-white/50 mt-1">입니다.</p>
                                            </div>
                                        ) : (
                                            <p className="text-sm text-white/60 leading-relaxed">
                                                임시 비밀번호가<br/>
                                                <span className="text-white font-bold">{authMethod === 'phone' ? '휴대폰 문자' : '이메일'}</span>로 발송되었습니다.
                                            </p>
                                        )}
                                    </div>

                                    <button 
                                        onClick={() => setShowFindModal(false)}
                                        className="w-full h-12 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-sm transition-colors border border-white/10"
                                    >
                                        로그인 화면으로
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes shimmer {
                    0% { left: -100%; }
                    100% { left: 200%; }
                }
            `}} />
        </div>
    );
};

export default AdminLoginView;
