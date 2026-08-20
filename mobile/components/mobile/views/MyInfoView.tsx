
import React, { useState, useEffect, useCallback } from 'react';
import MobileSystemMenuPageHeader from '../common/MobileSystemMenuPageHeader';
import {
  User,
  Search,
  Briefcase,
  Phone,
  FileText,
  Image as ImageIcon,
  Lock,
  Check,
  Building2,
  Terminal,
  Fingerprint,
  IdCard,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react';
import { AppView, UserRole } from '../../../types';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import SpaceLayout from '../layout/SpaceLayout';
import { JOB_CATEGORIES, EMAIL_DOMAINS } from '../data/jobData';
import { CARRIERS } from '../constants';
import {
  loadMemberProfile,
  saveMemberProfile,
  readCurrentLoginId,
  clearCurrentLoginId,
  resolveAdmin1EmployerProfile,
  formatCompanyMemberNoDisplay,
  type MemberProfile,
} from '../../../services/profile/memberProfileStore';
import { resolveLoginPasswordForId } from '../../../services/auth/localCredentials';
import { getApiBaseUrl } from '../../../services/api/apiConfig';
import { clearStoredAccessToken, getStoredAccessToken } from '../../../services/api/authToken';
import { resolveSharpBackendMediaUrl } from '../../../services/api/mediaUrl';
import {
  PHOTO_FIT_FRAME_CLASS,
  PHOTO_FIT_IMG_CLASS,
} from '../../../services/media/sharpMobileMedia';
import {
  sendRegistrationPhoneOtp,
  verifyRegistrationPhoneOtp,
} from '../../../services/registration/phoneOtpApi';

export interface MyInfoViewProps {
  setCurrentView: (view: AppView) => void;
  userRole: UserRole | null;
  userName?: string;
  userLoginId?: string;
  toggleMenu?: (open: boolean) => void;
  /** 통합 로그아웃 — 탈퇴·세션 정리 시 네이티브 FGS·AI 세션 포함 */
  onUnifiedLogout?: (message?: string) => void;
}

function buildDefaultProfile(loginId: string, displayName: string, role: UserRole | null): MemberProfile {
  const isW = role === UserRole.WORKER;
  const name = displayName && displayName !== 'Guest' ? displayName : '';
  return {
    id: loginId || '',
    name,
    phone: '010-',
    role: isW ? 'Worker' : 'Employer',
    address: '',
    date: new Date().toISOString(),
    status: 'Active',
    color: isW ? 'blue' : 'purple',
    emailLocal: '',
    emailDomain: 'naver.com',
    jobCategory: 'construction',
    introduction: '',
    addressMain: '',
    detailAddress: '',
    registrationNumberFront: '',
    registrationNumberBack: '',
    age: '',
    isForeigner: false,
    images: {},
    business: isW ? undefined : { number: '', name: '', address: '', phone: '' },
    businessAddressMain: '',
    businessDetailAddress: '',
  };
}

function maskResident(front?: string, back?: string): string {
  if (!front || front.length < 6) return '미등록';
  const b = back?.charAt(0) ?? '*';
  return `${front}-${b}******`;
}

function SectionCard({
  title,
  subtitle,
  icon: Icon,
  accent = 'cyan',
  children,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accent?: 'cyan' | 'amber';
  children: React.ReactNode;
}) {
  const ring =
    accent === 'amber'
      ? 'border-amber-500/25 bg-gradient-to-br from-amber-950/20 to-slate-950/40'
      : 'border-cyan-500/20 bg-gradient-to-br from-cyan-950/15 to-slate-950/40';
  const iconC = accent === 'amber' ? 'text-amber-400' : 'text-cyan-400';
  return (
    <section className={`rounded-2xl border p-4 shadow-inner ${ring}`}>
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2">
        <Icon size={18} className={`shrink-0 ${iconC}`} />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold leading-tight text-white">{title}</h3>
          {subtitle ? <p className="mt-1 text-[10px] leading-snug text-white/45">{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/** 읽기 전용·비활성 필드 — 테두리·글자 톤을 낮춤 */
const inputRo =
  'w-full h-12 rounded-2xl px-4 text-sm outline-none transition-all bg-white/[0.02] border border-white/[0.06] text-white/40 cursor-not-allowed';
const rowRo =
  'flex h-12 w-full cursor-not-allowed items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 text-left text-white/40';
const labelRo = 'ml-1 text-[10px] font-bold uppercase tracking-wider text-white/30';
const inputEd =
  'w-full h-12 rounded-2xl px-4 text-white text-sm outline-none transition-all bg-black/30 border border-cyan-500/50 focus:border-cyan-400';

const MyInfoView: React.FC<MyInfoViewProps> = ({
  setCurrentView,
  userRole,
  userName,
  userLoginId = '',
  toggleMenu,
  onUnifiedLogout,
}) => {
  const [profile, setProfile] = useState<MemberProfile>(() =>
    buildDefaultProfile(userLoginId || readCurrentLoginId(), userName || '', userRole),
  );

  const [pwInputsEnabled, setPwInputsEnabled] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  /** 휴대폰 변경: idle → identity(본인확인) → verified(새 번호 입력) */
  const [phoneChangeOpen, setPhoneChangeOpen] = useState(false);
  const [phoneChangeRrnFront, setPhoneChangeRrnFront] = useState('');
  const [phoneChangeRrnBack, setPhoneChangeRrnBack] = useState('');
  const [phoneChangeCarrier, setPhoneChangeCarrier] = useState('');
  const [phoneChangeOtp, setPhoneChangeOtp] = useState('');
  const [phoneChangeVerified, setPhoneChangeVerified] = useState(false);
  const [phoneChangeNewPhone, setPhoneChangeNewPhone] = useState('');
  const [phoneChangeSending, setPhoneChangeSending] = useState(false);
  const [phoneChangeVerifying, setPhoneChangeVerifying] = useState(false);
  const [phoneChangeSaving, setPhoneChangeSaving] = useState(false);
  const [phoneChangeLine, setPhoneChangeLine] = useState('');

  const isWorker = userRole === UserRole.WORKER;
  const accent: 'cyan' | 'amber' = isWorker ? 'cyan' : 'amber';

  const effectiveLoginId = userLoginId || readCurrentLoginId();

  const displayLoginName = (() => {
    const cleaned = String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || '사용자';
  })();

  useEffect(() => {
    const lid = userLoginId || readCurrentLoginId();
    if (lid === 'admin1' && userRole === UserRole.EMPLOYER) {
      const stored = loadMemberProfile('admin1');
      const resolved = resolveAdmin1EmployerProfile(stored, userName || '일꾼상사');
      saveMemberProfile('admin1', resolved);
      setProfile(resolved);
      return;
    }
    if (lid) {
      const loaded = loadMemberProfile(lid);
      if (loaded) {
        const base = {
          ...buildDefaultProfile(lid, userName || '', userRole),
          ...loaded,
          images: { ...loaded.images },
          business: loaded.business
            ? { ...loaded.business }
            : userRole === UserRole.WORKER
              ? undefined
              : { number: '', name: '', address: '', phone: '' },
        };
        if (
          userRole === UserRole.EMPLOYER &&
          base.business?.address &&
          !base.businessAddressMain?.trim() &&
          !base.businessDetailAddress?.trim()
        ) {
          base.businessAddressMain = base.business.address;
        }
        if (base.address && !base.addressMain?.trim() && !base.detailAddress?.trim()) {
          base.addressMain = base.address;
        }
        setProfile(base);
        return;
      }
    }
    setProfile(buildDefaultProfile(lid, userName || '', userRole));
  }, [userLoginId, userName, userRole]);

  useEffect(() => {
    const token = getStoredAccessToken() || '';
    const lid = (effectiveLoginId || profile.id || '').trim();
    if (!token || !lid) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/users/me`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const me = (data.user ?? data.data ?? data) as Record<string, unknown>;
        if (cancelled || !me || typeof me !== 'object') return;

        const pickStr = (key: string): string | undefined => {
          const v = me[key];
          if (typeof v === 'string' && v.trim() && v.trim() !== '—') return v.trim();
          return undefined;
        };
        const pickAge = (): string | undefined => {
          const v = me.age;
          if (typeof v === 'number' && Number.isFinite(v)) return String(v);
          if (typeof v === 'string' && v.trim()) return v.trim();
          return undefined;
        };

        const images =
          me.images && typeof me.images === 'object' && !Array.isArray(me.images)
            ? (me.images as Record<string, string>)
            : undefined;
        const business =
          me.business && typeof me.business === 'object' && !Array.isArray(me.business)
            ? (me.business as MemberProfile['business'])
            : undefined;

        const roleRaw = String(me.role || me.accountType || '').trim().toLowerCase();
        const roleNorm =
          roleRaw === 'employer' || roleRaw === 'worker'
            ? (roleRaw === 'employer' ? 'Employer' : 'Worker')
            : undefined;

        const patch: Partial<MemberProfile> = {
          ...(images ? { images } : {}),
          ...(business ? { business } : {}),
          ...(pickStr('id') ? { id: pickStr('id')! } : {}),
          ...(pickStr('name') ? { name: pickStr('name')! } : {}),
          ...(pickStr('phone') ? { phone: pickStr('phone')! } : {}),
          ...(pickStr('memberNo') ? { memberNo: pickStr('memberNo')! } : {}),
          ...(pickStr('address') ? { address: pickStr('address')! } : {}),
          ...(pickStr('addressMain') ? { addressMain: pickStr('addressMain')! } : {}),
          ...(pickStr('detailAddress') ? { detailAddress: pickStr('detailAddress')! } : {}),
          ...(pickStr('businessAddressMain')
            ? { businessAddressMain: pickStr('businessAddressMain')! }
            : {}),
          ...(pickStr('businessDetailAddress')
            ? { businessDetailAddress: pickStr('businessDetailAddress')! }
            : {}),
          ...(pickStr('introduction') ? { introduction: pickStr('introduction')! } : {}),
          ...(pickStr('registrationNumberFront')
            ? {
                registrationNumberFront: pickStr('registrationNumberFront')!
                  .replace(/\D/g, '')
                  .slice(0, 6),
              }
            : {}),
          ...(pickStr('registrationNumberBack')
            ? {
                registrationNumberBack: pickStr('registrationNumberBack')!
                  .replace(/\D/g, '')
                  .slice(0, 1),
              }
            : {}),
          ...(pickStr('emailLocal') ? { emailLocal: pickStr('emailLocal')! } : {}),
          ...(pickStr('emailDomain') ? { emailDomain: pickStr('emailDomain')! } : {}),
          ...(pickStr('phoneCarrier') ? { phoneCarrier: pickStr('phoneCarrier')! } : {}),
          ...(pickStr('jobCategory') ? { jobCategory: pickStr('jobCategory')! } : {}),
          ...(pickAge() ? { age: pickAge()! } : {}),
          ...(typeof me.isForeigner === 'boolean' ? { isForeigner: me.isForeigner } : {}),
          ...(roleNorm ? { role: roleNorm } : {}),
        };

        if (!patch.emailLocal && typeof me.email === 'string' && me.email.includes('@')) {
          const at = me.email.indexOf('@');
          patch.emailLocal = me.email.slice(0, at).trim();
          patch.emailDomain = me.email.slice(at + 1).trim() || patch.emailDomain;
        }

        if (Object.keys(patch).length === 0) return;
        setProfile((prev) => {
          const next: MemberProfile = {
            ...prev,
            ...patch,
            images: { ...(prev.images || {}), ...((patch.images as Record<string, string> | undefined) || {}) },
            business: patch.business
              ? { ...(prev.business || { number: '', name: '', address: '', phone: '' }), ...(patch.business || {}) }
              : prev.business,
          };
          if (next.address && !next.addressMain?.trim() && !next.detailAddress?.trim()) {
            next.addressMain = next.address;
          }
          if (
            next.business?.address &&
            !next.businessAddressMain?.trim() &&
            !next.businessDetailAddress?.trim()
          ) {
            next.businessAddressMain = next.business.address;
          }
          saveMemberProfile(lid, next);
          return next;
        });
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [effectiveLoginId, profile.id]);

  const imgs = profile.images ?? {};
  const heroPhotoUrl = isWorker
    ? imgs.profile
    : (imgs.storePhoto || imgs.profile);
  const heroPhotoLabel = isWorker ? '증명사진' : '매장 사진';
  const toDisplayImageSrc = (raw?: string) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    return resolveSharpBackendMediaUrl(s, { displayPx: 480 });
  };

  const displayPrimaryName = isWorker
    ? String(profile.name || userName || '').trim() || '이름 미등록'
    : String(profile.business?.name || profile.name || userName || '').trim() || '상호 미등록';

  const handleApplyPassword = () => {
    if (!pwInputsEnabled) return;
    const id = (effectiveLoginId || profile.id || '').trim();
    const expected = id ? resolveLoginPasswordForId(id) : undefined;
    if (!expected) {
      showAppAlert('기존 비밀번호를 확인할 수 없어 변경할 수 없습니다.');
      return;
    }
    if (currentPassword !== expected) {
      showAppAlert('기존 비밀번호가 맞지 않습니다');
      return;
    }
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
    if (newPassword.length < 8 || !hasSpecial) {
      showAppAlert('새 비밀번호는 특수문자를 포함해 8자 이상이어야 합니다.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showAppAlert('비밀번호가 일치하지 않습니다.');
      return;
    }
    const next: MemberProfile = { ...profile, accountPassword: newPassword };
    saveMemberProfile(id, next);
    setProfile(next);
    showAppAlert('변경되었습니다');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwInputsEnabled(false);
  };

  const resetPhoneChangeForm = useCallback(() => {
    setPhoneChangeOpen(false);
    setPhoneChangeRrnFront('');
    setPhoneChangeRrnBack('');
    setPhoneChangeCarrier('');
    setPhoneChangeOtp('');
    setPhoneChangeVerified(false);
    setPhoneChangeNewPhone('');
    setPhoneChangeLine('');
  }, []);

  const openPhoneChange = useCallback(() => {
    setPhoneChangeOpen(true);
    setPhoneChangeRrnFront(String(profile.registrationNumberFront || '').trim());
    setPhoneChangeRrnBack(String(profile.registrationNumberBack || '').trim().slice(0, 1));
    setPhoneChangeCarrier('');
    setPhoneChangeOtp('');
    setPhoneChangeVerified(false);
    setPhoneChangeNewPhone('');
    setPhoneChangeLine('');
  }, [profile.registrationNumberFront, profile.registrationNumberBack]);

  const assertPhoneChangeIdentity = useCallback((): string | null => {
    const profName = String(profile.name || '').trim();
    const front = phoneChangeRrnFront.replace(/\D/g, '').slice(0, 6);
    const back = phoneChangeRrnBack.replace(/\D/g, '').slice(0, 1);
    if (!profName) return '가입된 성명이 없어 휴대폰을 변경할 수 없습니다. 고객센터로 문의해 주세요.';
    if (front.length !== 6) return '주민번호 앞자리 6자리를 입력해 주세요.';
    if (!back) return '주민번호 뒷자리 첫 숫자를 입력해 주세요.';
    if (!phoneChangeCarrier) return '통신사를 선택해 주세요.';
    const profFront = String(profile.registrationNumberFront || '').replace(/\D/g, '');
    const profBack = String(profile.registrationNumberBack || '').replace(/\D/g, '').slice(0, 1);
    if (profFront && front !== profFront) return '가입된 주민번호 앞자리와 일치하지 않습니다.';
    if (profBack && back !== profBack) return '가입된 주민번호 뒷자리와 일치하지 않습니다.';
    if (!profFront || !profBack) {
      return '가입 시 등록된 주민번호가 없어 휴대폰을 변경할 수 없습니다. 고객센터로 문의해 주세요.';
    }
    const currentDigits = String(profile.phone || '').replace(/\D/g, '');
    if (currentDigits.length < 10) return '등록된 휴대폰 번호가 올바르지 않습니다.';
    return null;
  }, [
    phoneChangeRrnFront,
    phoneChangeRrnBack,
    phoneChangeCarrier,
    profile.name,
    profile.registrationNumberFront,
    profile.registrationNumberBack,
    profile.phone,
  ]);

  const handleSendPhoneChangeOtp = async () => {
    const err = assertPhoneChangeIdentity();
    if (err) {
      setPhoneChangeLine(err);
      showAppAlert(err);
      return;
    }
    setPhoneChangeSending(true);
    setPhoneChangeLine('인증번호 발송 중…');
    try {
      await sendRegistrationPhoneOtp({
        phone: String(profile.phone || '').replace(/\D/g, ''),
        carrier: phoneChangeCarrier,
        name: String(profile.name || '').trim(),
        purpose: 'phone_change',
      });
      setPhoneChangeLine('기존 휴대폰으로 인증번호를 발송했습니다. 문자를 확인해 주세요.');
      showAppAlert('인증번호가 발송되었습니다.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '인증번호 발송에 실패했습니다.';
      setPhoneChangeLine(msg);
      showAppAlert(msg);
    } finally {
      setPhoneChangeSending(false);
    }
  };

  const handleVerifyPhoneChangeOtp = async () => {
    if (phoneChangeOtp.trim().length < 4) {
      setPhoneChangeLine('인증번호를 입력해 주세요.');
      showAppAlert('인증번호를 입력해 주세요.');
      return;
    }
    setPhoneChangeVerifying(true);
    setPhoneChangeLine('인증번호 확인 중…');
    try {
      await verifyRegistrationPhoneOtp(
        String(profile.phone || '').replace(/\D/g, ''),
        phoneChangeOtp.trim(),
        undefined,
        'phone_change',
      );
      setPhoneChangeVerified(true);
      setPhoneChangeLine('본인 인증이 완료되었습니다. 새 휴대폰 번호를 입력해 주세요.');
      showAppAlert('본인 인증이 완료되었습니다. 새 휴대폰 번호를 입력해 주세요.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '인증에 실패했습니다.';
      setPhoneChangeLine(msg);
      showAppAlert(msg);
    } finally {
      setPhoneChangeVerifying(false);
    }
  };

  const handleSaveNewPhone = async () => {
    const digits = phoneChangeNewPhone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      setPhoneChangeLine('새 휴대폰 번호 10~11자리를 입력해 주세요.');
      showAppAlert('새 휴대폰 번호 10~11자리를 입력해 주세요.');
      return;
    }
    const currentDigits = String(profile.phone || '').replace(/\D/g, '');
    if (digits === currentDigits) {
      setPhoneChangeLine('기존 번호와 다른 번호를 입력해 주세요.');
      showAppAlert('기존 번호와 다른 번호를 입력해 주세요.');
      return;
    }
    if (!phoneChangeVerified) {
      showAppAlert('본인 인증을 먼저 완료해 주세요.');
      return;
    }
    const lid = (effectiveLoginId || profile.id || '').trim();
    if (!lid) {
      showAppAlert('로그인 정보를 확인할 수 없습니다.');
      return;
    }
    setPhoneChangeSaving(true);
    try {
      const formatted =
        digits.length === 11
          ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
          : digits.length === 10
            ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
            : digits;
      const next: MemberProfile = {
        ...profile,
        phone: formatted,
        phoneCarrier: phoneChangeCarrier,
      };
      saveMemberProfile(lid, next);
      setProfile(next);
      const token = getStoredAccessToken() || '';
      if (token) {
        try {
          await fetch(`${getApiBaseUrl()}/users/me`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ phone: formatted, phoneCarrier: phoneChangeCarrier }),
          });
        } catch {
          /* 로컬 저장은 완료 — 서버 PATCH 미지원일 수 있음 */
        }
      }
      showAppAlert('휴대폰 번호가 변경되었습니다.');
      resetPhoneChangeForm();
    } finally {
      setPhoneChangeSaving(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    const reason = withdrawReason.trim();
    if (!reason) {
      showAppAlert('탈퇴 사유를 입력해 주세요.');
      return;
    }
    const token = getStoredAccessToken() || '';
    if (!token) {
      showAppAlert('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
      setCurrentView(AppView.MOBILE_LOGIN);
      return;
    }

    setWithdrawSubmitting(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/users/me/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(String(payload?.message || '회원 탈퇴 처리에 실패했습니다.'));
      }

      // 완전 탈퇴 후 통합 로그아웃(네이티브 FGS·AI 세션·토큰)
      setWithdrawConfirmOpen(false);
      if (onUnifiedLogout) {
        onUnifiedLogout('회원 탈퇴가 완료되었습니다.');
      } else {
        clearStoredAccessToken();
        localStorage.removeItem('ilkkun_user');
        sessionStorage.removeItem('ilkkun_user');
        localStorage.removeItem('ilkkun_auto_login_enabled');
        clearCurrentLoginId();
        showAppAlert('회원 탈퇴가 완료되었습니다.');
        setCurrentView(AppView.MOBILE_LOGIN);
      }
    } catch (e) {
      showAppAlert(e instanceof Error ? e.message : '회원 탈퇴 처리 중 오류가 발생했습니다.');
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  /** 개인·기업 동일 — 컨테이너에 전체 선명 표시(object-contain) */
  const photoFrameClass = `${PHOTO_FIT_FRAME_CLASS} rounded-lg border border-[#2d3748]`;
  const photoImgClass = PHOTO_FIT_IMG_CLASS;

  const DocSlot = ({ k, label }: { k: string; label: string }) => {
    const url = toDisplayImageSrc((imgs as Record<string, string | undefined>)[k]);
    return (
      <div
        role="img"
        aria-label={label}
        className={`${photoFrameClass} flex w-full flex-col items-center justify-center opacity-[0.82] cursor-default`}
      >
        {url ? (
          <>
            <img src={url} alt={label} className={photoImgClass} loading="lazy" decoding="async" />
            <div className="absolute inset-x-0 bottom-0 z-[1] bg-black/65 py-1 text-center">
              <span className="text-[9px] font-bold text-cyan-300">{label}</span>
            </div>
          </>
        ) : (
          <>
            <ImageIcon size={22} className="mb-1 text-white/25" />
            <span className="px-2 text-center text-[10px] text-white/40">{label}</span>
          </>
        )}
      </div>
    );
  };

  return (
    <SpaceLayout className="p-0">
      <style>{`
        ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
        * { -ms-overflow-style: none !important; scrollbar-width: none !important; }
      `}</style>

      <div className="flex h-full flex-col overflow-x-hidden bg-[#020617]">
        <MobileSystemMenuPageHeader
          title="내 정보"
          displayLoginName={displayLoginName}
          setCurrentView={setCurrentView}
          onOpenMenu={() => toggleMenu?.(true)}
        />

        <div className="scrollbar-hide flex-1 space-y-6 overflow-y-auto px-3 py-4 pb-28 sm:p-6">
          {/* 프로필: 개인·기업 동일 프레임(기업회원 매장 사진 사이즈) + 우측 성명/상호 */}
          <div className="flex w-full min-w-0 flex-row items-center gap-4">
            <div
              className={`${photoFrameClass} w-[min(12rem,38vw)] shrink-0 shadow-xl sm:w-[13.75rem]`}
            >
              <div className="pointer-events-none absolute left-2 top-2 z-[1] h-1.5 w-1.5 rounded-tl border-l border-t border-white/10" />
              <div className="pointer-events-none absolute right-2 top-2 z-[1] h-1.5 w-1.5 rounded-tr border-r border-t border-white/10" />
              <div className="pointer-events-none absolute bottom-2 left-2 z-[1] h-1.5 w-1.5 rounded-bl border-b border-l border-white/10" />
              <div className="pointer-events-none absolute bottom-2 right-2 z-[1] h-1.5 w-1.5 rounded-br border-b border-r border-white/10" />
              {heroPhotoUrl ? (
                <>
                  <img
                    src={toDisplayImageSrc(heroPhotoUrl)}
                    alt={heroPhotoLabel}
                    className={photoImgClass}
                    loading="eager"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] bg-black/65 py-1 text-center">
                    <span className="text-[9px] font-bold text-white/95">{heroPhotoLabel}</span>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2 text-white/35">
                  <User size={46} strokeWidth={1.75} />
                  <span className="text-center text-[9px] font-semibold">{heroPhotoLabel} 미등록</span>
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <h3 className="break-words text-lg font-bold leading-snug text-white sm:text-xl">{displayPrimaryName}</h3>
              <p
                className={`mt-1.5 text-sm font-semibold sm:text-[15px] ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'}`}
              >
                {isWorker ? '개인회원' : '기업회원'}
              </p>
              {isWorker && profile.memberNo ? (
                <p className="mt-1.5 font-mono text-[10px] text-white/45">개인회원번호 {profile.memberNo}</p>
              ) : null}
            </div>
          </div>

          {/* 시스템 접속 계정 */}
          <SectionCard
            title="시스템 접속 계정"
            subtitle="로그인 아이디는 변경할 수 없습니다. 기존 비밀번호 확인 후 새 비밀번호로 변경할 수 있습니다."
            icon={Terminal}
            accent={accent}
          >
            <div className="space-y-3">
              <div className="space-y-1">
                <label className={labelRo}>아이디</label>
                <input value={profile.id || effectiveLoginId} disabled readOnly className={inputRo} />
              </div>
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="ml-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/40">
                    <Lock size={12} className="text-white/35" />
                    비밀번호 변경
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPwInputsEnabled((v) => {
                        if (v) {
                          setCurrentPassword('');
                          setNewPassword('');
                          setConfirmPassword('');
                        }
                        return !v;
                      });
                    }}
                    className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-cyan-400 hover:bg-white/5"
                  >
                    {pwInputsEnabled ? '입력 취소' : '입력 활성화'}
                  </button>
                </div>
                <input
                  type="password"
                  value={currentPassword}
                  disabled={!pwInputsEnabled}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="기존 비밀번호"
                  className={pwInputsEnabled ? inputEd : inputRo}
                  autoComplete="current-password"
                />
                <input
                  type="password"
                  value={newPassword}
                  disabled={!pwInputsEnabled}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="새 비밀번호 (특수문자 포함 8자 이상)"
                  className={pwInputsEnabled ? inputEd : inputRo}
                  autoComplete="new-password"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  disabled={!pwInputsEnabled}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="새 비밀번호 확인"
                  className={pwInputsEnabled ? inputEd : inputRo}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  disabled={!pwInputsEnabled}
                  onClick={handleApplyPassword}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-[11px] font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check size={14} /> 비밀번호 변경 적용
                </button>
              </div>
              <div className="space-y-2 border-t border-rose-500/20 pt-3">
                <div className="ml-1 text-[10px] font-bold uppercase tracking-wider text-rose-300/70">회원 탈퇴</div>
                <textarea
                  value={withdrawReason}
                  onChange={(e) => setWithdrawReason(e.target.value)}
                  rows={3}
                  placeholder="탈퇴 사유를 입력해 주세요."
                  className="w-full resize-none rounded-2xl border border-rose-500/40 bg-rose-950/20 px-4 py-3 text-sm leading-relaxed text-rose-100 outline-none placeholder:text-rose-200/40 focus:border-rose-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!withdrawReason.trim()) {
                      showAppAlert('탈퇴 사유를 입력해 주세요.');
                      return;
                    }
                    setWithdrawConfirmOpen(true);
                  }}
                  className="flex w-full items-center justify-center rounded-xl border border-rose-400/50 bg-gradient-to-r from-rose-600/85 to-red-500/85 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(244,63,94,0.32)] transition hover:from-rose-500 hover:to-red-500"
                >
                  탈퇴
                </button>
              </div>
            </div>
          </SectionCard>

          {!isWorker ? (
            <SectionCard
              title="사업자 정보"
              subtitle="가입 시 등록한 사업자 및 사업장 정보입니다. (앱에서 수정할 수 없습니다 — 관리자 문의)"
              icon={Building2}
              accent="amber"
            >
              <div className="grid grid-cols-1 gap-3">
                <div className="space-y-1">
                  <label className={labelRo}>사업자등록번호</label>
                  <input
                    value={profile.business?.number || ''}
                    disabled
                    readOnly
                    className={inputRo}
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelRo}>상호(법인명)</label>
                  <input value={profile.business?.name || ''} disabled readOnly className={inputRo} />
                </div>
                <div className="space-y-1">
                  <label className={labelRo}>기업회원번호</label>
                  <input
                    value={
                      profile.memberNo
                        ? formatCompanyMemberNoDisplay(profile.memberNo)
                        : '가입 시 발급된 번호 없음'
                    }
                    disabled
                    readOnly
                    className={`${inputRo} font-mono`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelRo}>사업장 전화</label>
                  <input value={profile.business?.phone || ''} disabled readOnly className={inputRo} />
                </div>
                <div className={rowRo} aria-readonly>
                  <Search size={16} className="shrink-0 text-white/25" />
                  <span className="flex-1 truncate text-sm">
                    {profile.businessAddressMain || profile.business?.address || '사업장 주소 없음'}
                  </span>
                </div>
                <input
                  value={profile.businessDetailAddress || ''}
                  disabled
                  readOnly
                  placeholder="사업장 상세주소"
                  className={inputRo}
                />
              </div>
            </SectionCard>
          ) : null}

          {/* 인적 사항 */}
          <SectionCard
            title="인적 사항"
            subtitle="연락처·주민등록·주소 등 회원 본인 정보입니다."
            icon={Fingerprint}
            accent={accent}
          >
            <div className="grid grid-cols-1 gap-3">
              <div className="space-y-1">
                <label className={labelRo}>이름</label>
                <input value={profile.name} disabled readOnly className={inputRo} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className={labelRo}>휴대폰</label>
                  {!phoneChangeOpen ? (
                    <button
                      type="button"
                      onClick={openPhoneChange}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                        accent === 'cyan'
                          ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                          : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      }`}
                    >
                      번호 변경
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resetPhoneChangeForm}
                      className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/60 hover:bg-white/10"
                    >
                      취소
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    value={profile.phone}
                    disabled
                    readOnly
                    className={`${inputRo} pl-10 font-mono`}
                  />
                  <Phone size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                </div>

                {phoneChangeOpen ? (
                  <div
                    className={`mt-1 space-y-3 rounded-xl border p-3 ${
                      accent === 'cyan'
                        ? 'border-cyan-500/25 bg-cyan-950/20'
                        : 'border-amber-500/25 bg-amber-950/20'
                    }`}
                  >
                    <p className="text-[10px] leading-snug text-white/55">
                      성명은 가입 시 등록된 이름이며 변경할 수 없습니다. 주민번호·통신사 확인 후 기존 번호로
                      인증번호를 받으며, 인증이 완료되면 새 휴대폰 번호를 등록할 수 있습니다.
                    </p>

                    <div className="space-y-1">
                      <label className="ml-1 text-[10px] font-bold text-white/50">성명 (변경 불가)</label>
                      <input
                        value={profile.name || ''}
                        disabled
                        readOnly
                        className={inputRo}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="ml-1 text-[10px] font-bold text-white/50">주민번호 앞자리</label>
                        <input
                          value={phoneChangeRrnFront}
                          onChange={(e) =>
                            setPhoneChangeRrnFront(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          disabled={phoneChangeVerified}
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="6자리"
                          className={phoneChangeVerified ? inputRo : inputEd}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="ml-1 text-[10px] font-bold text-white/50">뒷자리(첫 숫자)</label>
                        <input
                          value={phoneChangeRrnBack}
                          onChange={(e) =>
                            setPhoneChangeRrnBack(e.target.value.replace(/\D/g, '').slice(0, 1))
                          }
                          disabled={phoneChangeVerified}
                          inputMode="numeric"
                          maxLength={1}
                          placeholder="1자리"
                          className={phoneChangeVerified ? inputRo : inputEd}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="ml-1 text-[10px] font-bold text-white/50">통신사</label>
                      <div className="relative">
                        <select
                          value={phoneChangeCarrier}
                          onChange={(e) => setPhoneChangeCarrier(e.target.value)}
                          disabled={phoneChangeVerified}
                          className={`h-12 w-full appearance-none rounded-2xl px-4 text-sm outline-none ${
                            phoneChangeVerified
                              ? 'cursor-not-allowed border border-white/[0.06] bg-white/[0.02] text-white/40'
                              : accent === 'cyan'
                                ? 'border border-cyan-500/50 bg-black/30 text-white focus:border-cyan-400'
                                : 'border border-amber-500/50 bg-black/30 text-white focus:border-amber-400'
                          }`}
                        >
                          <option value="" className="bg-slate-900">
                            통신사 선택
                          </option>
                          {CARRIERS.map((c) => (
                            <option key={c.value} value={c.value} className="bg-slate-900">
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                      </div>
                    </div>

                    {!phoneChangeVerified ? (
                      <>
                        <div className="space-y-1">
                          <label className="ml-1 text-[10px] font-bold text-white/50">인증번호</label>
                          <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
                            <input
                              value={phoneChangeOtp}
                              onChange={(e) =>
                                setPhoneChangeOtp(e.target.value.replace(/\D/g, '').slice(0, 8))
                              }
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              placeholder="6자리"
                              className={`${inputEd} tracking-widest`}
                            />
                            <button
                              type="button"
                              onClick={() => void handleSendPhoneChangeOtp()}
                              disabled={phoneChangeSending}
                              className={`h-12 rounded-2xl text-[11px] font-black text-white disabled:opacity-40 ${
                                accent === 'cyan' ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-amber-600 hover:bg-amber-500'
                              }`}
                            >
                              {phoneChangeSending ? '발송 중' : '인증발송'}
                            </button>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleVerifyPhoneChangeOtp()}
                          disabled={phoneChangeVerifying}
                          className="h-11 w-full rounded-2xl bg-emerald-600 text-xs font-black text-white hover:bg-emerald-500 disabled:opacity-40"
                        >
                          {phoneChangeVerifying ? '확인 중…' : '인증번호 확인'}
                        </button>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                          <CheckCircle2 size={14} /> 본인 인증 완료 — 새 번호를 입력하세요
                        </p>
                        <div className="space-y-1">
                          <label className="ml-1 text-[10px] font-bold text-white/50">새 휴대폰 번호</label>
                          <input
                            value={phoneChangeNewPhone}
                            onChange={(e) =>
                              setPhoneChangeNewPhone(e.target.value.replace(/\D/g, '').slice(0, 11))
                            }
                            inputMode="numeric"
                            autoComplete="tel"
                            placeholder="01012345678"
                            className={`${inputEd} font-mono`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleSaveNewPhone()}
                          disabled={phoneChangeSaving}
                          className={`h-11 w-full rounded-2xl text-xs font-black text-white disabled:opacity-40 ${
                            accent === 'cyan' ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-amber-600 hover:bg-amber-500'
                          }`}
                        >
                          {phoneChangeSaving ? '저장 중…' : '새 번호로 변경'}
                        </button>
                      </div>
                    )}

                    {phoneChangeLine ? (
                      <p
                        className={`text-[11px] font-semibold leading-snug ${
                          phoneChangeLine.includes('실패') ||
                          phoneChangeLine.includes('일치') ||
                          phoneChangeLine.includes('없어') ||
                          phoneChangeLine.includes('올바르')
                            ? 'text-amber-300'
                            : 'text-white/70'
                        }`}
                        role="status"
                      >
                        {phoneChangeLine}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="space-y-1">
                <label className={labelRo}>이메일</label>
                <div className="flex gap-2">
                  <input value={profile.emailLocal || ''} disabled readOnly className={`flex-1 ${inputRo}`} />
                  <select
                    value={profile.emailDomain || 'naver.com'}
                    disabled
                    className="h-12 w-32 cursor-not-allowed rounded-2xl border border-white/[0.06] bg-white/[0.02] px-2 text-xs text-white/40 outline-none"
                  >
                    {EMAIL_DOMAINS.map((d) => (
                      <option key={d.value} value={d.value} className="bg-slate-900">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className={labelRo}>
                    주민번호 앞자리
                  </label>
                  <input
                    value={profile.registrationNumberFront || ''}
                    disabled
                    readOnly
                    className={inputRo}
                    placeholder="6자리"
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelRo}>
                    뒷자리(첫 숫자)
                  </label>
                  <input value={profile.registrationNumberBack || ''} disabled readOnly className={inputRo} maxLength={1} />
                </div>
              </div>
              <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 font-mono text-[11px] text-white/40">
                표시: {maskResident(profile.registrationNumberFront, profile.registrationNumberBack)}
              </p>
              <div className="space-y-1">
                <label className={labelRo}>나이</label>
                <input value={profile.age || ''} disabled readOnly className={inputRo} />
              </div>
              <div className="flex gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2 opacity-90">
                <span className="text-[10px] font-bold text-white/30">국적</span>
                <span className="text-xs text-white/45">{profile.isForeigner ? '외국인' : '내국인'}</span>
              </div>
              <div className={rowRo} aria-readonly>
                <Search size={16} className="shrink-0 text-white/25" />
                <span className="flex-1 truncate text-sm">
                  {profile.addressMain || '자택 주소 없음'}
                </span>
              </div>
              <input
                value={profile.detailAddress || ''}
                disabled
                readOnly
                placeholder="상세 주소"
                className={inputRo}
              />
            </div>
          </SectionCard>

          {isWorker ? (
            <SectionCard title="희망분야" subtitle="가입 시 선택한 직종입니다." icon={Briefcase} accent="cyan">
              <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
                {JOB_CATEGORIES.map((job) => (
                  <div
                    key={job.value}
                    className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border p-1.5 sm:p-2 ${
                      profile.jobCategory === job.value
                        ? 'border-cyan-500 bg-cyan-500/20 text-white shadow-lg shadow-cyan-500/10'
                        : 'border-white/5 bg-black/20 text-white/30'
                    } cursor-default`}
                  >
                    <job.icon size={16} className="shrink-0" />
                    <span className="w-full max-w-full truncate text-center text-[7px] font-bold leading-none sm:text-[8px]">
                      {job.label}
                    </span>
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}

          <SectionCard title="자기소개" subtitle="구인·구직 시 활용되는 소개글입니다." icon={FileText} accent={accent}>
            <textarea
              value={profile.introduction || ''}
              disabled
              readOnly
              className="min-h-[120px] w-full cursor-not-allowed resize-none rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs leading-relaxed text-white/40 outline-none"
              placeholder="소개를 입력하세요."
            />
          </SectionCard>

          {/* 서류 — 개인 / 기업 구분 */}
          <SectionCard
            title={isWorker ? '개인회원 서류' : '기업회원 서류'}
            subtitle="가입 시 촬영·등록한 이미지입니다. (앱에서 교체할 수 없습니다)"
            icon={IdCard}
            accent={accent}
          >
            <div className="relative grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              {isWorker ? (
                <>
                  <div className="relative">
                    <DocSlot k="profile" label="증명사진" />
                  </div>
                  <div className="relative">
                    <DocSlot k="license" label="운전면허증" />
                  </div>
                  <div className="relative">
                    <DocSlot k="alien" label="외국인등록증" />
                  </div>
                  <div className="relative">
                    <DocSlot k="certificate" label="자격·건강증명" />
                  </div>
                </>
              ) : (
                <>
                  <div className="relative">
                    <DocSlot k="businessReg" label="사업자등록증" />
                  </div>
                  <div className="relative">
                    <DocSlot k="storePhoto" label="매장(사업장) 사진" />
                  </div>
                  <div className="relative">
                    <DocSlot k="profile" label="대표자 사진" />
                  </div>
                </>
              )}
            </div>
          </SectionCard>
        </div>

        {withdrawConfirmOpen ? (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 px-3 backdrop-blur-sm sm:px-6">
            <div className="w-full max-w-sm rounded-3xl border border-rose-300/40 bg-gradient-to-br from-slate-950 via-rose-950/70 to-slate-950 p-5 shadow-[0_30px_70px_rgba(0,0,0,0.62),0_0_40px_rgba(251,113,133,0.24)]">
              <h4 className="text-lg font-extrabold tracking-tight text-white">정말로 탈퇴 하시겠습니까?</h4>
              <p className="mt-2 text-sm leading-relaxed text-rose-100/85">
                탈퇴 후에는 계정이 완전 삭제되어 로그인 및 서비스 이용이 불가능합니다.
              </p>
              <div className="mt-4 rounded-xl border border-rose-400/25 bg-black/30 px-3 py-2 text-xs text-rose-100/80">
                탈퇴 사유: {withdrawReason.trim()}
              </div>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawConfirmOpen(false)}
                  disabled={withdrawSubmitting}
                  className="flex-1 rounded-xl border border-white/20 bg-white/5 py-2.5 text-sm font-bold text-white/90 disabled:opacity-40"
                >
                  아니오
                </button>
                <button
                  type="button"
                  onClick={handleConfirmWithdraw}
                  disabled={withdrawSubmitting}
                  className="flex-1 rounded-xl border border-rose-300/50 bg-rose-500/85 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(244,63,94,0.35)] disabled:opacity-40"
                >
                  {withdrawSubmitting ? '처리 중...' : '예, 탈퇴'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </SpaceLayout>
  );
};

export default MyInfoView;
