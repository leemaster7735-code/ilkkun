
import React, { useState, useRef, useEffect, useMemo } from 'react';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import { ChevronDown, Briefcase, Camera, Lock, User, CheckCircle2, Check, Search, Globe, FileBadge, Hash, Terminal, AlertTriangle, Shield, X, Eye, Building2, Award, ScanLine, Sparkles, RotateCcw } from 'lucide-react';
import { UserRole, UserRegistrationData, AppView } from '../../../types';
import { SignUpViewProps } from '../types';
import SpaceLayout from '../layout/SpaceLayout';
import AddressSearchModal from '../modals/AddressSearchModal';
import ValidationErrorModal from '../modals/ValidationErrorModal';
import SignupSuccessModal from '../modals/SignupSuccessModal';
import { JOB_CATEGORIES, EMAIL_DOMAINS } from '../data/jobData';
import { formatPhoneNumber } from '../utils/formatter';
import { ensureNaverMapsReady, getCoordsFromAddressOrFallback } from '../../../services/map/mapService';
import { compressImage } from '../utils/imageCompressor';
import { saveMemberProfile, type MemberProfile } from '../../../services/profile/memberProfileStore';
import { submitRegistration } from '../../../services/registration/submitRegistration';
import { sendRegistrationPhoneOtp, verifyRegistrationPhoneOtp } from '../../../services/registration/phoneOtpApi';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import {
  isDocumentScanKey,
  scanDocumentImage,
  type DocumentScanStage,
} from '../../../services/registration/documentScanService';
import { CARRIERS } from '../constants';
import { RECRUIT_SIGNUP_MEMBER_PHOTO_BOX } from '../constants/recruitMemberPhotoLayout';

/** 이메일 도메인 셀렉트에서 "직접 입력" 선택 시 */
const EMAIL_DOMAIN_CUSTOM = '__custom__';

// --- 회원유형 색상: 개인(cyan) / 기업(amber) - RoleSelectView와 통일 ---
type AccentTheme = 'cyan' | 'amber';
const accentStyles = {
  cyan: {
    bar: 'bg-cyan-500/50',
    border: 'border-cyan-500/30',
    dot: 'bg-cyan-500',
    text: 'text-cyan-400',
    textMuted: 'text-cyan-600/80',
    inputMissing: 'border-cyan-600/40 focus:border-cyan-500 shadow-[inset_0_0_8px_rgba(34,211,238,0.08)]',
    inputCorner: 'border-cyan-500',
    badge: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
  },
  amber: {
    bar: 'bg-amber-500/50',
    border: 'border-amber-500/30',
    dot: 'bg-amber-500',
    text: 'text-amber-400',
    textMuted: 'text-amber-600/80',
    inputMissing: 'border-amber-600/40 focus:border-amber-500 shadow-[inset_0_0_8px_rgba(245,158,11,0.08)]',
    inputCorner: 'border-amber-500',
    badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
  },
};

const MilSection = ({ title, icon: Icon, children, step, accent = 'amber' }: any) => {
  const s = accentStyles[accent as AccentTheme];
  return (
    <div className={`relative mb-6 w-full min-w-0 max-w-none rounded-lg bg-[#151c24] border ${s.border} shadow-lg overflow-hidden group`}>
      <div className={`absolute top-0 left-0 w-1 ${s.bar} h-full z-10`}></div>
      <div className="flex items-center gap-3 px-5 py-3 bg-[#1a202c] border-b border-[#2d3748]">
        <div className="flex items-center justify-center w-6 h-6 bg-[#2d3748] rounded-md text-gray-400">
          <span className="font-mono text-[10px] font-bold">{step}</span>
        </div>
        <h3 className="text-sm font-bold text-gray-300 tracking-wider uppercase font-mono flex items-center gap-2">
          {Icon ? <Icon size={14} className={`${s.textMuted} flex-shrink-0`} aria-hidden /> : null}
          {title}
        </h3>
        <div className="ml-auto flex gap-1 opacity-50">
          <div className="w-1 h-1 bg-gray-500 rounded-full"></div>
          <div className="w-1 h-1 bg-gray-500 rounded-full"></div>
          <div className={`w-1 h-1 ${s.dot} rounded-full animate-pulse`}></div>
        </div>
      </div>
      <div className="p-5">
        {children}
      </div>
    </div>
  );
};

const MilInput = ({
  label,
  required,
  value,
  accent = 'amber',
  deferReadOnlyUntilFocus = false,
  className = '',
  onFocus,
  ...props
}: any) => {
  const isMissing = required && (!value || value === '');
  const s = accentStyles[accent as AccentTheme];
  const [readOnlyGuard, setReadOnlyGuard] = useState(deferReadOnlyUntilFocus);
  return (
    <div className="group relative mb-4 w-full min-w-0 max-w-none">
      {label && (
        <div className="flex justify-between items-center gap-2 mb-1.5 px-1">
          <label className={`text-[11px] font-bold tracking-wide flex items-center gap-1.5 ${isMissing ? s.textMuted : 'text-gray-400'}`}>
            {required && <span className="text-red-400 font-bold leading-none" title="필수 입력">*</span>}
            {isMissing && <AlertTriangle size={10} className="animate-pulse flex-shrink-0" />}
            {label}
          </label>
          {required && <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${s.badge} border shrink-0`}>필수</span>}
        </div>
      )}
      <div className="relative">
        <input
          {...props}
          value={value}
          readOnly={Boolean(deferReadOnlyUntilFocus && readOnlyGuard)}
          onFocus={(e) => {
            if (deferReadOnlyUntilFocus && readOnlyGuard) setReadOnlyGuard(false);
            onFocus?.(e);
          }}
          className={`
            w-full min-w-0 max-w-none h-12 bg-[#0e1217] text-gray-200 text-sm px-4 outline-none font-sans tracking-wide transition-all duration-300
            border rounded-lg placeholder:text-gray-600 placeholder:text-xs box-border
            ${isMissing ? s.inputMissing : 'border-[#2d3748] focus:border-gray-400'}
            ${className}
          `}
        />
        <div className={`absolute bottom-0 right-0 w-2 h-2 border-r border-b rounded-br-lg ${isMissing ? s.inputCorner : 'border-gray-500/30'}`}></div>
      </div>
    </div>
  );
};

type AgreementKey = 'service' | 'privacy' | 'location' | 'thirdParty' | 'pointReview';

function buildAgreementSamples(): Record<AgreementKey, { title: string; body: string }> {
  return {
    service: {
      title: '서비스 이용약관',
      body: `[서비스 이용약관]

○ 서비스 성격: 일꾼은 구인 구직 및 심부름을 연결하는 중개 플랫폼이며 고용 계약의 당사자가 아닙니다. 채용과 구직의 선택 및 책임은 100퍼센트 업주와 개인에게 있습니다.

○ 회사의 면책: 회사는 건별 정보 등록 비용만 수취하므로 매칭의 성공 여부를 보장하지 않으며, 매칭 이후 발생하는 임금 미지급, 노동 분쟁, 업무 중 사고, 계약 불이행, 채팅 및 커뮤니티 내 회원 간 분쟁 등 일체의 민 형사상 사건에 대해 법적 책임을 전혀 지지 않습니다.

○ 이용 제한: 명의 도용, 사진 도용, 매크로 프로그램 사용, 허위 사실 게시로 타인의 영업을 방해할 경우 사전 통보 없이 즉시 계정이 정지됩니다.

○ 분쟁 관할: 서비스 관련 법적 분쟁이 발생할 경우 회사의 본사 소재지 관할 법원에서 해결합니다.`,
    },
    privacy: {
      title: '개인정보 수집 이용 동의',
      body: `[개인정보 수집 이용 동의]

○ 수집 항목: 증명사진, 생년월일 주민번호 앞 6자리, 성별 주민번호 뒷 1자리, 휴대폰 번호, 주소

○ 목적 및 보호: 회원 본인 확인용으로만 사용되며, 외부나 상대방에게 절대 노출되지 않고 암호화되어 안전하게 보관됩니다.

○ 보관 및 파기: 회원 탈퇴 시 즉시 파기하는 것을 원칙으로 합니다. 단, 악성 회원의 부정 재가입 방지를 위해 위반 기록이 있는 경우 탈퇴 후 6개월간 보관 후 파기합니다.

○ 개인정보 보호 책임자: 이삼범 010-7735-6899 leemaster4879@naver.com`,
    },
    location: {
      title: '위치기반 서비스 및 개인위치정보 이용약관',
      body: `[위치기반 서비스 및 개인위치정보 이용약관]

○ 실시간 자동 배차: 본 서비스는 AI 실시간 자동 배차를 운용합니다. 이를 위해 배차 요청 시점부터 심부름 종료 시점까지 사용자의 실시간 위치 정보를 수집합니다.

○ 백그라운드 수집: 원활한 심부름 경로 계산을 위해 앱이 백그라운드 상태이거나 화면이 꺼진 경우에도 위치 정보가 수집될 수 있습니다. 단, 회원이 단말기 설정에서 위치 정보 제공을 차단할 경우 서비스 이용이 제한될 수 있습니다. 배차 종료 즉시 수집은 중단되며 기록은 법령에 따라 보관 후 파기됩니다.`,
    },
    thirdParty: {
      title: '개인정보 제3자 제공 동의',
      body: `[개인정보 제3자 제공 동의]

○ 제공받는 자: 매칭이 확정된 상대 회원 구인자, 구직자, 심부름 요청자 및 수행자

○ 제공 목적: 매칭 당사자 간의 상호 신원 확인 및 원활한 업무 수행

○ 제공 항목: 닉네임, 증명사진, 매장사진. 그 외 연락처나 주민등록번호 등 민감한 개인정보는 절대 상대방에게 노출되지 않습니다.

○ 보유 및 이용 기간: 매칭 목적 달성 및 해당 서비스 종료 시까지 보관 후 즉시 파기합니다.

○ 동의 거부 권리: 본 정보 제공은 일꾼 매칭 서비스의 본질적인 이행을 위해 필수적인 항목입니다. 회원은 동의를 거부할 권리가 있으나, 거부 시 매칭 서비스 이용이 제한될 수 있습니다.`,
    },
    pointReview: {
      title: '포인트 환불 및 리뷰 제재 운영 정책',
      body: `[포인트 환불 및 리뷰 제재 운영 정책]

○ 환불 원칙: 회원이 보유한 유료 포인트는 언제든 환불 신청 시 정상 처리됩니다. 단, 환불 시 결제 대행 수수료 등이 차감될 수 있습니다.

○ 환불 제한: 사실과 다른 허위 리뷰나 고의적인 평점 테러로 상대방의 영업을 방해한 경우, 해당 건의 등록 비용 포인트는 환불되지 않으며 리뷰는 즉시 삭제 및 계정 정지 조치됩니다. 대상자에게는 48시간의 소명 기회가 제공됩니다.`,
    },
  };
}

const SIGNUP_AGREEMENT_ITEMS: {
  key: AgreementKey;
  badge: string;
  label: string;
  required: boolean;
}[] = [
  { key: 'service', badge: '[필수]', label: '서비스 이용약관 동의', required: true },
  { key: 'privacy', badge: '[필수]', label: '개인정보 수집·이용 동의', required: true },
  { key: 'location', badge: '[필수]', label: '위치기반 서비스 및 개인위치정보 이용약관 동의', required: true },
  { key: 'thirdParty', badge: '[필수]', label: '개인정보 제3자 제공 동의', required: true },
  { key: 'pointReview', badge: '[운영 정책]', label: '포인트 환불 및 리뷰 제재 운영 정책 동의', required: true },
];

const SignUpView: React.FC<SignUpViewProps> = ({ setCurrentView, userRole, onUserSignup }) => {
  const [formData, setFormData] = useState({
    id: '', password: '', name: '', 
    registrationNumberFront: '', registrationNumberBack: '', age: '',
    phone: '010', address: '', detailAddress: '', 
    certificate1: '', certificate2: '', 
    emailLocal: '',
    emailDomain: 'naver.com',
    emailDomainManual: '',
    carrier: '',
    jobCategory: 'construction',
    addressInfo: { sido: '', sigungu: '', dong: '' },
    geo: undefined as undefined | { lat: number; lng: number; source?: 'naver' | 'manual' },
    memberNo: '',
    introduction: '',
    businessNumber: '',
    businessName: '',
    businessAddress: '',
    businessDetailAddress: '',
    businessPhone: '',
    businessSido: '',
    businessSigungu: '',
  });
  
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [idStatus, setIdStatus] = useState<{ status: 'none' | 'checking' | 'available' | 'invalid' | 'taken'; message: string }>({ status: 'none', message: '' });
  const [pwStatus, setPwStatus] = useState<{ match: boolean; valid: boolean; message: string }>({ match: false, valid: false, message: '' });
  
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneSending, setPhoneSending] = useState(false);
  const [phoneVerifying, setPhoneVerifying] = useState(false);
  /** APK WebView 등에서 알림창이 가려져도 문자 단계 피드백이 보이도록 본문 인라인 표시 */
  const [phoneSmsLine, setPhoneSmsLine] = useState('');
  const [showAddressSearch, setShowAddressSearch] = useState(false);
  const [showBusinessAddressSearch, setShowBusinessAddressSearch] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');

  /** 보안: 회원유형 전환/재진입 시 계정 민감정보(아이디·비밀번호)는 항상 비움 */
  useEffect(() => {
    setFormData((prev) => ({ ...prev, id: '', password: '' }));
    setPasswordConfirm('');
    setIdStatus({ status: 'none', message: '' });
    setPwStatus({ match: false, valid: false, message: '' });
  }, [userRole]);

  useEffect(() => {
    try {
      const hint = sessionStorage.getItem('ilkkun_signup_resubmit_hint');
      if (hint) {
        setFormData((prev) => ({ ...prev, id: hint.replace(/[^a-zA-Z0-9]/g, '') }));
        sessionStorage.removeItem('ilkkun_signup_resubmit_hint');
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setPhoneVerified(false);
    setPhoneOtp('');
  }, [formData.phone]);

  const [isForeigner, setIsForeigner] = useState(false);

  const resolvedEmailDomain = useMemo(() => {
    if (formData.emailDomain === EMAIL_DOMAIN_CUSTOM) {
      return String(formData.emailDomainManual || '')
        .trim()
        .replace(/^@+/, '');
    }
    return formData.emailDomain;
  }, [formData.emailDomain, formData.emailDomainManual]);

  // 필수 약관 동의 (개인/기업 공통)
  const [agreeService, setAgreeService] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeLocation, setAgreeLocation] = useState(false);
  const [agreeThirdParty, setAgreeThirdParty] = useState(false);
  const [agreePointReview, setAgreePointReview] = useState(false);
  const [agreeAll, setAgreeAll] = useState(false);
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [agreementModalContent, setAgreementModalContent] = useState<{ title: string; body: string }>({
    title: '',
    body: '',
  });

  const agreementChecked: Record<AgreementKey, boolean> = {
    service: agreeService,
    privacy: agreePrivacy,
    location: agreeLocation,
    thirdParty: agreeThirdParty,
    pointReview: agreePointReview,
  };
  const agreementSetters: Record<AgreementKey, (v: boolean) => void> = {
    service: setAgreeService,
    privacy: setAgreePrivacy,
    location: setAgreeLocation,
    thirdParty: setAgreeThirdParty,
    pointReview: setAgreePointReview,
  };

  const [attachmentFiles, setAttachmentFiles] = useState<{ [key: string]: string | null }>({
      profile: null, license: null, alien: null, healthCert: null, businessReg: null, storePhoto: null
  });
  const [documentStages, setDocumentStages] = useState<Record<string, DocumentScanStage | null>>({});
  const [documentNotices, setDocumentNotices] = useState<Record<string, string>>({});
  const fileInputRefs = useRef<{[key: string]: HTMLInputElement | null}>({});
  const isDocumentProcessing = Object.values(documentStages).some(Boolean);

  const isWorker = userRole === UserRole.WORKER;

  // 회원번호 자동 생성 로직 (기업: UN, 개인: IL / 난수 7자리)
  useEffect(() => {
    if (!formData.memberNo) {
        const date = new Date();
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        
        // 7자리 난수 생성 (0 ~ 9999999)
        const random = Math.floor(Math.random() * 10000000).toString().padStart(7, '0');
        
        // 접두사 결정 (개인: IL, 기업: UN)
        const prefix = isWorker ? 'IL' : 'UN';
        
        const newMemberNo = `${prefix}-${yyyy}${mm}${dd}-${random}`;
        setFormData(prev => ({ ...prev, memberNo: newMemberNo }));
    }
  }, [isWorker]);

  const syncBusinessGeoFromRoadAddress = async (roadAddress: string) => {
    try {
      await ensureNaverMapsReady();
      const { coords, verified } = await getCoordsFromAddressOrFallback(roadAddress);
      setFormData((prev) => ({
        ...prev,
        geo: { lat: coords.lat, lng: coords.lng, source: verified ? 'naver' : 'manual' },
      }));
    } catch (e) {
      console.warn('[SignUp] business geocode / maps init failed:', e);
    }
  };

  // 아이디 체크
  useEffect(() => {
    const { id } = formData;
    if (!id) { setIdStatus({ status: 'none', message: '' }); return; }
    const hasAlpha = /[a-zA-Z]/.test(id);
    const hasNumber = /[0-9]/.test(id);
    if (!hasAlpha || !hasNumber || id.length < 8) {
        setIdStatus({ status: 'invalid', message: '영문+숫자 8자 이상' });
        return;
    }
    setIdStatus({ status: 'available', message: '사용 가능 (OK)' });
  }, [formData.id]);

  // 비밀번호 체크
  useEffect(() => {
    const { password } = formData;
    if (!password) { setPwStatus({ match: false, valid: false, message: '' }); return; }
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    const isMatch = password === passwordConfirm && passwordConfirm !== '';
    let valid = password.length >= 8 && hasSpecial;
    let message = !isMatch ? '비밀번호 불일치' : (valid ? '비밀번호 일치 (OK)' : '특수문자 포함 8자 이상');
    setPwStatus({ match: isMatch, valid, message });
  }, [formData.password, passwordConfirm]);

  // 주민등록번호 로직
  useEffect(() => {
    const { registrationNumberFront, registrationNumberBack } = formData;
    if (registrationNumberFront.length === 6 && registrationNumberBack.length >= 1) {
        const front = registrationNumberFront;
        const genderDigit = registrationNumberBack.charAt(0);
        const yy = parseInt(front.substring(0, 2), 10);
        const mm = parseInt(front.substring(2, 4), 10);
        const dd = parseInt(front.substring(4, 6), 10);
        let yearPrefix = 1900;
        if (['3', '4', '7', '8'].includes(genderDigit)) yearPrefix = 2000;
        else if (['0', '9'].includes(genderDigit)) yearPrefix = 1800;
        
        if (['5', '6', '7', '8'].includes(genderDigit)) setIsForeigner(true);
        
        const birthYear = yearPrefix + yy;
        const today = new Date();
        let age = today.getFullYear() - birthYear;
        const birthDate = new Date(birthYear, mm - 1, dd);
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
        
        setFormData(prev => ({ ...prev, age: age >= 0 ? age.toString() : '' }));
    } else if (formData.age !== '') {
        setFormData(prev => ({ ...prev, age: '' }));
    }
  }, [formData.registrationNumberFront, formData.registrationNumberBack]);

  const handleFileChange = async (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (isDocumentScanKey(key)) {
        setDocumentNotices((prev) => ({ ...prev, [key]: '' }));
        const scanned = await scanDocumentImage(file, (stage) =>
          setDocumentStages((prev) => ({ ...prev, [key]: stage })),
        );
        setAttachmentFiles((prev) => ({ ...prev, [key]: scanned.dataUrl }));
        setDocumentStages((prev) => ({ ...prev, [key]: 'quality' }));
        await new Promise<void>((resolve) => window.setTimeout(resolve, 220));
        setDocumentNotices((prev) => ({
          ...prev,
          [key]: scanned.autoCropped
            ? '배경 제거·화질·선명도 자동 보정 완료'
            : '화질·선명도 자동 보정 완료',
        }));
        return;
      }
      const compressedDataUrl = await compressImage(file, { maxWidth: 1920, maxHeight: 1920, quality: 0.95 });
      setAttachmentFiles((prev) => ({ ...prev, [key]: compressedDataUrl }));
    } catch {
      showAppAlert('이미지 처리 오류');
    } finally {
      if (isDocumentScanKey(key)) {
        setDocumentStages((prev) => ({ ...prev, [key]: null }));
      }
    }
  };

  // 전체동의 ↔ 개별 동의 연동
  useEffect(() => {
    const allChecked =
      agreeService && agreePrivacy && agreeLocation && agreeThirdParty && agreePointReview;
    setAgreeAll(allChecked);
  }, [agreeService, agreePrivacy, agreeLocation, agreeThirdParty, agreePointReview]);

  const handleAgreeAllChange = (checked: boolean) => {
    setAgreeAll(checked);
    setAgreeService(checked);
    setAgreePrivacy(checked);
    setAgreeLocation(checked);
    setAgreeThirdParty(checked);
    setAgreePointReview(checked);
  };

  const openAgreement = (key: AgreementKey) => {
    const samples = buildAgreementSamples();
    setAgreementModalContent(samples[key]);
    setShowAgreementModal(true);
  };

  // [New] Real-time Form Validation
  const canSubmit = useMemo(() => {
      // 1. Basic Fields
      if (!formData.id || idStatus.status !== 'available') return false;
      if (!formData.password || !pwStatus.valid || !pwStatus.match) return false;
      if (!formData.name) return false;
      if (!formData.carrier) return false;
      if (!formData.phone || formData.phone.replace(/\D/g, '').length < 10) return false;
      if (!phoneVerified) return false;
      if (!formData.emailLocal) return false;
      if (formData.emailDomain === EMAIL_DOMAIN_CUSTOM) {
        const d = resolvedEmailDomain;
        if (!d || !/^[\w.-]+\.[A-Za-z]{2,}$/.test(d)) return false;
      }
      if (isWorker && !formData.address.trim()) return false;
      if (!isWorker) {
        const bn = formData.businessNumber.replace(/\D/g, '');
        if (bn.length !== 10 || !formData.businessName.trim() || !formData.businessAddress.trim()) return false;
        if (!formData.businessPhone || formData.businessPhone.replace(/\D/g, '').length < 9) return false;
      }

      // 2. Documents (Worker needs Profile Image)
      if (isWorker && !attachmentFiles.profile) return false;
      if (isDocumentProcessing) return false;
      
      // 3. Resident Number
      if (!formData.registrationNumberFront || !formData.registrationNumberBack) return false;

      // 4. 필수 약관 동의
      if (!agreeService || !agreePrivacy || !agreeLocation || !agreeThirdParty || !agreePointReview) return false;

      return true;
  }, [
    formData,
    idStatus,
    pwStatus,
    isWorker,
    attachmentFiles,
    isDocumentProcessing,
    agreeService,
    agreePrivacy,
    agreeLocation,
    agreeThirdParty,
    agreePointReview,
    phoneVerified,
    resolvedEmailDomain,
  ]);

  const handleSendPhoneOtp = async () => {
    if (!formData.carrier) {
      setPhoneSmsLine('통신사를 선택해 주세요.');
      showAppAlert('통신사를 선택해 주세요.');
      return;
    }
    const digits = formData.phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setPhoneSmsLine('휴대폰 번호를 확인해 주세요.');
      showAppAlert('휴대폰 번호를 확인해 주세요.');
      return;
    }
    setPhoneSending(true);
    setPhoneSmsLine('서버에 인증 요청 중… (잠시만 기다려 주세요)');
    try {
      await sendRegistrationPhoneOtp({
        phone: formData.phone,
        carrier: formData.carrier,
        name: formData.name,
        purpose: 'registration',
      });
      setPhoneSmsLine('인증번호를 발송했습니다. 문자를 확인해 주세요.');
      showAppAlert('인증번호가 발송되었습니다. 문자를 확인해 주세요.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '인증번호 발송에 실패했습니다.';
      setPhoneSmsLine(msg);
      showAppAlert(msg);
    } finally {
      setPhoneSending(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (phoneOtp.trim().length < 4) {
      setPhoneSmsLine('인증번호를 입력해 주세요.');
      showAppAlert('인증번호를 입력해 주세요.');
      return;
    }
    setPhoneVerifying(true);
    setPhoneSmsLine('인증번호 확인 중…');
    try {
      await verifyRegistrationPhoneOtp(formData.phone, phoneOtp.trim());
      setPhoneVerified(true);
      setPhoneSmsLine('휴대폰 인증이 완료되었습니다.');
      showAppAlert('휴대폰 인증이 완료되었습니다.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '인증에 실패했습니다.';
      setPhoneSmsLine(msg);
      showAppAlert(msg);
    } finally {
      setPhoneVerifying(false);
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) { setShowErrorModal(true); return; }
    setApiError('');
    setIsSubmitting(true);
    try {
    const imagesPayload = {
        profile: attachmentFiles.profile || undefined,
        license: attachmentFiles.license || undefined,
        alien: attachmentFiles.alien || undefined,
        certificate: attachmentFiles.certificate || attachmentFiles.healthCert || undefined, 
        businessReg: attachmentFiles.businessReg || undefined,
        storePhoto: attachmentFiles.storePhoto || undefined,
    };

    const signupPayload: MemberProfile = {
      id: formData.id,
      accountPassword: formData.password,
      memberNo: formData.memberNo,
      name: formData.name,
      phone: formData.phone,
      phoneCarrier: formData.carrier,
      phoneVerified: true,
      role: isWorker ? 'Worker' : 'Employer',
      address: `${formData.address} ${formData.detailAddress}`.trim(),
      date: new Date().toISOString(),
      status: 'Pending',
      color: isWorker ? 'blue' : 'purple',
      geo: formData.geo,
      introduction: formData.introduction,
      tradeName: isWorker ? undefined : formData.businessName,
      business: isWorker
        ? undefined
        : {
            number: formData.businessNumber,
            name: formData.businessName,
            address: `${formData.businessAddress} ${formData.businessDetailAddress}`.trim(),
            phone: formData.businessPhone,
          },
      businessAddressMain: isWorker ? undefined : formData.businessAddress,
      businessDetailAddress: isWorker ? undefined : formData.businessDetailAddress,
      emailLocal: formData.emailLocal,
      emailDomain: resolvedEmailDomain,
      registrationNumberFront: formData.registrationNumberFront,
      registrationNumberBack: formData.registrationNumberBack,
      age: formData.age,
      jobCategory: formData.jobCategory,
      isForeigner,
      addressMain: formData.address,
      detailAddress: formData.detailAddress,
      signupSido: isWorker ? String(formData.addressInfo.sido || '').trim() || undefined : undefined,
      signupSigungu: isWorker ? String(formData.addressInfo.sigungu || '').trim() || undefined : undefined,
      signupBusinessSido: isWorker ? undefined : String(formData.businessSido || '').trim() || undefined,
      signupBusinessSigungu: isWorker ? undefined : String(formData.businessSigungu || '').trim() || undefined,
      certificate1: formData.certificate1,
      certificate2: formData.certificate2,
      images: imagesPayload,
    };
    await submitRegistration(signupPayload);
    const safe: MemberProfile = { ...signupPayload, accountPassword: undefined };
    saveMemberProfile(formData.id, safe);
    onUserSignup?.(safe as UserRegistrationData);
    setShowSuccessModal(true);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'DUPLICATE_PHONE' || err.code === 'DUPLICATE_RRN' || err.code === 'DUPLICATE_BIRTH' || err.code === 'DUPLICATE_ID') {
        showAppAlert(err.message || '중복된 정보로 가입할 수 없습니다.');
      }
      setApiError(err.message || '가입 신청에 실패했습니다. API 서버(npm run server) 연결을 확인해 주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const accent: AccentTheme = isWorker ? 'cyan' : 'amber';
  const theme = accentStyles[accent];

  const renderFileSlot = (key: string, label: string, required: boolean = false, na: boolean = false) => {
    const isMissing = required && !attachmentFiles[key];
    const t = theme;
    const isNa = na;
    const isDocument = isDocumentScanKey(key);
    const stage = documentStages[key];
    const documentNotice = documentNotices[key];
    const stageLabel: Record<DocumentScanStage, string> = {
      detecting: '문서 영역 찾는 중…',
      enhancing: '밝기·선명도 보정 중…',
      quality: '서류 품질·선명도 확인 중…',
    };
    return (
        <div key={key} className="flex w-40 max-w-full flex-col gap-1 group">
            {/* 고정 높이 라벨 영역: 필수 표시 유무와 관계없이 가로 정렬 유지 */}
            <div className="flex w-full justify-between items-center gap-2 px-1 mb-1 h-6 min-h-6">
                <span className={`text-[10px] font-bold tracking-wide flex items-center gap-1 min-w-0 truncate ${isNa ? 'text-gray-600' : isMissing ? t.textMuted : 'text-gray-400'}`}>
                  {required && !isNa && <span className="text-red-400 font-bold shrink-0" title="필수">*</span>}
                  <span className="truncate">{label}</span>
                </span>
                {required && !isNa ? (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${t.badge}`}>필수</span>
                ) : (
                  <span className="w-10 shrink-0" aria-hidden />
                )}
            </div>
            <div 
                onClick={isNa || stage ? undefined : () => fileInputRefs.current[key]?.click()}
                className={`
                    ${RECRUIT_SIGNUP_MEMBER_PHOTO_BOX} relative flex flex-col items-center justify-center transition-colors
                    bg-[#0e1217] rounded-xl overflow-hidden border
                    ${isNa 
                      ? 'border-[#1a202c] cursor-default opacity-60' 
                      : `${stage ? 'cursor-wait border-cyan-400/50' : 'cursor-pointer'} ${isMissing ? t.inputMissing : 'border-[#2d3748] hover:border-gray-400'}`
                    }
                `}
            >
                <div className="absolute top-2 left-2 w-1.5 h-1.5 border-t border-l border-white/10 rounded-tl"></div>
                <div className="absolute top-2 right-2 w-1.5 h-1.5 border-t border-r border-white/10 rounded-tr"></div>
                <div className="absolute bottom-2 left-2 w-1.5 h-1.5 border-b border-l border-white/10 rounded-bl"></div>
                <div className="absolute bottom-2 right-2 w-1.5 h-1.5 border-b border-r border-white/10 rounded-br"></div>

                {isNa ? (
                    <span className="text-[9px] text-gray-600 font-mono">해당 없음</span>
                ) : attachmentFiles[key] ? (
                    <>
                        <img src={attachmentFiles[key] as string} alt={label} className="ilk-sharp-media h-full w-full object-cover object-center opacity-90 transition-opacity group-hover:opacity-100" />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="text-white font-mono text-[10px] border border-white/30 px-2 py-1 bg-black/50 rounded inline-flex items-center gap-1"><RotateCcw size={11} /> 재촬영</span>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 bg-[#151c24] py-1 text-center border-t border-gray-700">
                            <span className="text-[9px] font-bold text-emerald-500 tracking-widest flex items-center justify-center gap-1">
                                <CheckCircle2 size={8} /> 등록됨
                            </span>
                        </div>
                    </>
                ) : (
                    <>
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 bg-[#1a202c] border ${isMissing ? (accent === 'cyan' ? 'border-cyan-500/20 text-cyan-600' : 'border-amber-500/20 text-amber-600') : 'border-gray-700 text-gray-500'}`}>
                            <Camera size={18} />
                        </div>
                        <span className="text-[9px] text-gray-600 group-hover:text-gray-400 transition-colors">터치하여 등록</span>
                    </>
                )}
                {stage ? (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-950/85 text-center">
                    <ScanLine size={28} className="animate-pulse text-cyan-300" />
                    <span className="text-[11px] font-bold text-cyan-100">{stageLabel[stage]}</span>
                    <span className="h-px w-4/5 animate-[pulse_1s_ease-in-out_infinite] bg-cyan-300/70" />
                  </div>
                ) : null}
            </div>
            {isDocument && documentNotice ? (
              <div className="w-full rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-1.5 text-[9px] leading-relaxed text-emerald-100">
                <span className="inline-flex items-center gap-1 font-bold">
                  <Sparkles size={10} />
                  {documentNotice}
                </span>
              </div>
            ) : null}
            {!isNa && (
                <input 
                    type="file" 
                    ref={(el) => { fileInputRefs.current[key] = el; }}
                    className="hidden" 
                    accept="image/*"
                    capture={isDocument ? 'environment' : undefined}
                    disabled={Boolean(stage)}
                    onChange={(e) => handleFileChange(key, e)} 
                />
            )}
        </div>
    );
  };

  return (
    <SpaceLayout className="flex min-h-0 h-full flex-1 flex-col p-0 !bg-[#0b0f14]">
      <div className="mil-signup-page absolute inset-0 flex min-h-0 w-full max-w-none flex-col overflow-hidden bg-[#0b0f14] font-sans text-gray-300">
        
        {/* 모바일 WebView(특히 키보드 오픈 시)에서 fixed+opacity 배경이 검은 블록처럼 보이는 현상 방지 */}
        <div className="absolute inset-0 pointer-events-none z-0 opacity-20">
             <div className="absolute inset-0 bg-[radial-gradient(#1f2937_1px,transparent_1px)] [background-size:16px_16px]" />
        </div>

        <div className="w-full flex items-center justify-between px-5 pt-12 pb-4 z-30 shrink-0 bg-[#0b0f14]/95 backdrop-blur-md border-b border-[#2d3748] shadow-md">
            <div className="flex items-center gap-3">
                <MobilePremiumBackButton onClick={() => setCurrentView(AppView.MOBILE_ROLE_SELECT)} className="shrink-0" />
                <div className="flex flex-col">
                    <span className={`text-[9px] ${theme.textMuted} font-bold tracking-[0.1em] uppercase font-mono`}>SECURE REGISTRATION</span>
                    <span className="text-lg font-bold text-gray-100 tracking-tight">{isWorker ? '개인회원 등록' : '기업회원 등록'}</span>
                </div>
            </div>
            <div className="flex items-center gap-2 px-3 py-1 bg-[#151c24] border border-[#2d3748] rounded-lg">
                <Shield size={12} className="text-emerald-500" />
                <span className="text-[9px] font-mono text-gray-400">ENCRYPTED</span>
            </div>
        </div>
        
        <div className="mil-signup-scroll relative z-10 flex-1 min-h-0 w-full min-w-0 max-w-none overflow-x-hidden overflow-y-auto overscroll-y-contain px-2.5 pt-3 pb-[max(5rem,calc(env(safe-area-inset-bottom,0px)+4.5rem))] [touch-action:pan-y] sm:px-3 sm:pt-4">
          <form
            className="w-full min-w-0 max-w-none space-y-6"
            method="post"
            action="#"
            autoComplete="off"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
          >
            {/* 1. 서류 첨부 */}
            <MilSection title={isWorker ? "신원 확인 서류" : "기업회원 서류"} icon={FileBadge} step="01" accent={accent}>
                <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-4 justify-items-center items-start">
                    {isWorker ? (
                        <>
                            {renderFileSlot('profile', '증명사진 (정면)', true, false)}
                            {renderFileSlot('alien', '외국인등록증', isForeigner, !isForeigner)}
                            {renderFileSlot('license', '운전면허증', formData.jobCategory === 'delivery', formData.jobCategory !== 'delivery')}
                            {renderFileSlot('healthCert', '보건증', formData.jobCategory === 'food', formData.jobCategory !== 'food')}
                        </>
                    ) : (
                        <>
                            {renderFileSlot('businessReg', '사업자등록증', true)}
                            {renderFileSlot('storePhoto', '매장 사진', true)}
                        </>
                    )}
                </div>
                {isWorker && (
                    <div className="border-t border-[#2d3748] pt-4 mt-2">
                        <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wide mb-2 flex items-center gap-1">
                            <Globe size={10} /> 국적 구분
                        </label>
                        <div className="flex gap-1 p-1 bg-[#0e1217] border border-[#2d3748] rounded-lg">
                            <button type="button" onClick={() => setIsForeigner(false)} className={`flex-1 py-2 text-[11px] font-bold transition-all rounded-md ${!isForeigner ? 'bg-[#2d3748] text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}>내국인</button>
                            <button type="button" onClick={() => setIsForeigner(true)} className={`flex-1 py-2 text-[11px] font-bold transition-all rounded-md ${isForeigner ? `${accent === 'cyan' ? 'bg-cyan-900/30 text-cyan-400 border border-cyan-500/20' : 'bg-amber-900/30 text-amber-400 border border-amber-500/20'}` : 'text-gray-500 hover:text-gray-300'}`}>외국인</button>
                        </div>
                    </div>
                )}
            </MilSection>

            {/* 2. 사업자 정보 (기업회원 전용) */}
            {!isWorker && (
              <MilSection title="사업자 정보" icon={Building2} step="02" accent={accent}>
                <div className="space-y-3">
                  <MilInput
                    label="사업자등록번호"
                    required={true}
                    type="text"
                    value={formData.businessNumber}
                    onChange={(e: any) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                      const formatted = digits
                        .replace(/^(\d{3})(\d)/, '$1-$2')
                        .replace(/^(\d{3}-\d{2})(\d+)/, '$1-$2')
                        .slice(0, 12);
                      setFormData({ ...formData, businessNumber: formatted });
                    }}
                    placeholder="000-00-00000"
                    accent={accent}
                  />
                  <MilInput
                    label="상호명"
                    required={true}
                    type="text"
                    value={formData.businessName}
                    onChange={(e: any) => setFormData({ ...formData, businessName: e.target.value })}
                    placeholder="상호명을 입력하세요"
                    accent={accent}
                  />
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-400 flex items-center gap-2">
                      사업장 주소 <span className="text-red-400 font-bold" title="필수">*</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={formData.businessAddress}
                        placeholder="검색으로 도로명·지번 선택"
                        title="주소 검색 버튼으로만 입력됩니다"
                        className={`flex-1 min-w-0 h-12 cursor-not-allowed bg-[#0e1217] border rounded-lg px-4 text-sm font-mono outline-none transition-colors ${formData.businessAddress ? 'border-[#2d3748] text-emerald-400' : 'border-[#2d3748] text-gray-400'}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowBusinessAddressSearch(true)}
                        className={`w-20 h-12 bg-[#151c24] border flex items-center justify-center gap-1 active:bg-[#1f2937] transition-all rounded-lg shrink-0 px-2 ${accent === 'cyan' ? 'border-cyan-500/40 hover:border-cyan-500' : 'border-amber-600/40 hover:border-amber-500'}`}
                      >
                        <Search size={14} className={accent === 'cyan' ? 'text-cyan-400' : 'text-amber-500'} />
                        <span className={`text-[10px] font-bold uppercase font-mono ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-500'}`}>검색</span>
                      </button>
                    </div>
                    <MilInput
                      label="사업장 상세 주소"
                      type="text"
                      value={formData.businessDetailAddress}
                      onChange={(e: any) => setFormData({ ...formData, businessDetailAddress: e.target.value })}
                      placeholder="층/호수 등 상세 주소를 입력하세요"
                      accent={accent}
                      className="ilk-signup-addr-detail"
                    />
                  </div>
                  <MilInput
                    label="사업장 전화"
                    required={true}
                    type="tel"
                    value={formData.businessPhone}
                    onChange={(e: any) => setFormData({ ...formData, businessPhone: formatPhoneNumber(e.target.value) })}
                    placeholder="02-000-0000 / 010-0000-0000"
                    accent={accent}
                  />
                </div>
              </MilSection>
            )}

            {/* 2. 전문 분야 */}
            {isWorker && (
                <MilSection title="전문 분야 선택" icon={Briefcase} step="02" accent={accent}>
                    <div className="grid grid-cols-4 gap-2">
                        {JOB_CATEGORIES.map((job) => (
                            <button 
                                type="button"
                                key={job.value} 
                                onClick={() => setFormData({...formData, jobCategory: job.value})} 
                                className={`
                                    aspect-square flex flex-col items-center justify-center gap-1 p-1 border transition-all relative overflow-hidden group rounded-lg
                                    ${formData.jobCategory === job.value 
                                        ? `bg-[#1f2937] border-gray-400 text-white shadow-[0_0_10px_rgba(255,255,255,0.05)] ${accent === 'cyan' ? 'border-cyan-400/50' : 'border-amber-400/50'}` 
                                        : 'bg-[#0e1217] border-[#2d3748] text-gray-500 hover:border-gray-600 hover:text-gray-300'
                                    }
                                `}
                            >
                                <job.icon size={18} className={formData.jobCategory === job.value ? (accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400') : ''} />
                                <span className="text-[9px] font-bold tracking-tight mt-1">{job.label}</span>
                                {formData.jobCategory === job.value && <div className={`absolute top-0 right-0 w-2 h-2 ${accent === 'cyan' ? 'bg-cyan-500' : 'bg-amber-500'}`} style={{ clipPath: 'polygon(100% 0, 0 0, 100% 100%)' }}></div>}
                            </button>
                        ))}
                    </div>
                </MilSection>
            )}

            {/* 3. 계정 정보 */}
            <MilSection title="시스템 접속 계정" icon={Lock} step="03" accent={accent}>
                <div className="space-y-1">
                    {idStatus.message && <div className={`text-[10px] font-mono pl-1 flex items-center gap-1 mb-3 ${idStatus.status === 'available' ? 'text-emerald-500' : theme.textMuted}`}><Terminal size={10}/> {idStatus.message}</div>}
                    
                    <MilInput
                      label="아이디 (ID)"
                      required={true}
                      type="text"
                      name="signup_user_id"
                      value={formData.id}
                      onChange={(e: any) => setFormData({...formData, id: e.target.value.replace(/[^a-zA-Z0-9]/g, '')})}
                      placeholder="영문/숫자 8자 이상"
                      accent={accent}
                      autoComplete="off"
                      deferReadOnlyUntilFocus
                    />
                    <MilInput
                      label="비밀번호"
                      required={true}
                      type="password"
                      name="signup_user_password"
                      value={formData.password}
                      onChange={(e: any) => setFormData({...formData, password: e.target.value})}
                      placeholder="특수문자 포함"
                      accent={accent}
                      autoComplete="new-password"
                      deferReadOnlyUntilFocus
                    />
                    <MilInput
                      required={true}
                      type="password"
                      name="signup_user_password_confirm"
                      value={passwordConfirm}
                      onChange={(e: any) => setPasswordConfirm(e.target.value)}
                      placeholder="비밀번호 재확인"
                      className="mt-1"
                      accent={accent}
                      autoComplete="new-password"
                      deferReadOnlyUntilFocus
                    />
                    {pwStatus.message && <div className={`text-[10px] font-mono pl-1 flex items-center gap-1 mb-3 ${pwStatus.match && pwStatus.valid ? 'text-emerald-500' : theme.textMuted}`}><Terminal size={10}/> {pwStatus.message}</div>}

                    {/* 회원번호 표시: 개인(cyan) / 기업(amber) 자동 발급 */}
                    <div className="pt-3 mt-2 border-t border-dashed border-[#2d3748]">
                        <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wide mb-2 flex items-center gap-1">
                            <Hash size={10} /> {isWorker ? '개인회원번호' : '기업회원번호'} (자동발급)
                        </label>
                        <div className="w-full h-10 bg-[#0e1217] border border-gray-700 flex items-center justify-between px-3 shadow-inner rounded-lg relative overflow-hidden">
                            {/* Scanline Effect */}
                            <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.05),transparent)] animate-[scan_2s_linear_infinite] pointer-events-none"></div>
                            
                            <span className={`font-mono font-bold tracking-widest text-xs z-10 ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'}`}>
                                {formData.memberNo || 'GENERATING...'}
                            </span>
                            <div className="px-1.5 py-0.5 border border-gray-600 bg-gray-800 text-[8px] text-gray-400 font-mono">
                                {isWorker ? 'IL_CODE' : 'UN_CODE'}
                            </div>
                        </div>
                    </div>
                </div>
            </MilSection>

            {/* 4. 인적사항 */}
            <MilSection title="인적 사항 입력" icon={User} step="04" accent={accent}>
                <div className="space-y-4">
                    <p className="rounded-lg border border-[#2d3748]/80 bg-[#0e1217] p-3 text-[10px] leading-relaxed text-gray-500">
                      아이디·비밀번호는 입력 중 실시간으로 확인됩니다.{' '}
                      <span className="font-bold text-emerald-400/90">성명·주민등록번호·휴대폰·생년월일(주민 앞자리 기준)</span>은 가입 신청 버튼을 누를 때 서버에서 중복 여부를 검사하며, 중복이면 팝업으로 안내합니다.
                    </p>

                    <MilInput label={isWorker ? "성명 (실명)" : "대표자 성명"} required={true} type="text" value={formData.name} onChange={(e: any) => setFormData({...formData, name: e.target.value})} placeholder="실명을 입력하세요" accent={accent} />
                    
                    <div className="mb-1">
                        <label className="text-[11px] font-bold tracking-wide flex items-center gap-1.5 text-gray-400 mb-1.5 px-1">
                            <span className="text-red-400 font-bold" title="필수">*</span>
                            <span className={theme.textMuted}><AlertTriangle size={10} className="inline mb-0.5" /></span>
                            주민등록번호
                        </label>
                        <div className="flex items-center gap-2">
                            <div className="relative flex-1 min-w-0">
                                <input 
                                    type="tel" 
                                    inputMode="numeric"
                                    autoComplete="off"
                                    value={formData.registrationNumberFront} 
                                    onChange={(e) => setFormData({...formData, registrationNumberFront: e.target.value.replace(/[^0-9]/g, '').slice(0, 6)})} 
                                    className={`w-full h-12 bg-[#0e1217] border text-gray-200 text-sm px-4 text-center tracking-[0.2em] font-mono outline-none focus:border-gray-400 transition-colors rounded-lg ${!formData.registrationNumberFront ? theme.inputMissing : 'border-[#2d3748]'}`} 
                                    placeholder="생년월일"
                                />
                            </div>
                            <span className="text-gray-600 shrink-0">-</span>
                            <div className="flex min-w-0 flex-1 items-center h-12 bg-[#0e1217] border border-[#2d3748] px-4 relative rounded-lg group focus-within:border-gray-400">
                                <input 
                                    type="tel" 
                                    inputMode="numeric"
                                    autoComplete="off"
                                    value={formData.registrationNumberBack} 
                                    onChange={(e) =>
                                      setFormData({
                                        ...formData,
                                        registrationNumberBack: e.target.value.replace(/[^0-9]/g, '').slice(0, isForeigner ? 13 : 1),
                                      })
                                    } 
                                    className={`min-w-0 flex-1 bg-transparent text-gray-200 text-sm outline-none text-center font-mono border-b ${!formData.registrationNumberBack ? (accent === 'cyan' ? 'border-cyan-600/50' : 'border-amber-600/50') : 'border-gray-600'} pb-1 focus:border-gray-400`} 
                                    placeholder={isForeigner ? '뒤 13자리' : ' '}
                                />
                                {!isForeigner ? (
                                  <span className="shrink-0 pl-2 font-mono text-[13px] tracking-[0.42em] text-gray-500/90 select-none" aria-hidden>
                                    {'      '}
                                  </span>
                                ) : null}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center bg-[#151c24] border border-[#2d3748] h-9 px-3 rounded-lg">
                        <span className="text-[10px] text-gray-500 uppercase tracking-wider mr-2">계산된 나이:</span>
                        <input type="text" value={formData.age ? `${formData.age}` : '-'} readOnly className={`bg-transparent text-xs font-mono font-bold outline-none pointer-events-none w-10 text-center ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'}`} />
                        <span className="text-[10px] text-gray-500">세</span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <label className={`text-[11px] font-bold tracking-wide ${!formData.carrier ? theme.textMuted : 'text-gray-400'}`}>
                          <span className="text-red-400 font-bold">*</span> 통신사
                        </label>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${theme.badge}`}>본인인증</span>
                      </div>
                      <div className="relative">
                        <select
                          value={formData.carrier}
                          onChange={(e) => setFormData({ ...formData, carrier: e.target.value })}
                          className={`h-12 w-full appearance-none rounded-lg border bg-[#0e1217] px-4 text-sm text-gray-200 outline-none transition-colors ${!formData.carrier ? theme.inputMissing : 'border-[#2d3748] focus:border-gray-400'}`}
                        >
                          <option value="">통신사 선택</option>
                          {CARRIERS.map((c) => (
                            <option key={c.value} value={c.value} className="bg-[#1a202c]">
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-gray-400 px-1">
                        <span className="text-red-400 font-bold">*</span> 휴대폰 번호
                      </label>
                      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-[minmax(0,1fr)_92px]">
                        <input
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 11) })}
                          placeholder="01012345678"
                          className="h-12 min-w-0 rounded-lg border border-[#2d3748] bg-[#0e1217] px-4 text-sm text-gray-200 outline-none focus:border-gray-400"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSendPhoneOtp()}
                          disabled={phoneSending}
                          className={`h-12 rounded-lg border text-[11px] font-black transition-all disabled:opacity-40 ${accent === 'cyan' ? 'border-cyan-500/40 bg-cyan-600/80 text-white hover:bg-cyan-500' : 'border-amber-500/40 bg-amber-600/80 text-white hover:bg-amber-500'}`}
                        >
                          {phoneSending ? '발송 중' : '인증발송'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-gray-400 px-1">인증번호</label>
                      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-[minmax(0,1fr)_92px]">
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="6자리 입력"
                          className="h-12 min-w-0 rounded-lg border border-emerald-500/25 bg-[#0e1217] px-4 text-sm tracking-widest text-gray-200 outline-none focus:border-emerald-400/50"
                        />
                        <button
                          type="button"
                          onClick={() => void handleVerifyPhoneOtp()}
                          disabled={phoneVerifying}
                          className="h-12 rounded-lg bg-emerald-600 text-[11px] font-black text-white transition-all hover:bg-emerald-500 disabled:opacity-40"
                        >
                          {phoneVerifying ? '확인 중' : '인증확인'}
                        </button>
                      </div>
                      {phoneSmsLine ? (
                        <p
                          className={`px-1 text-[11px] font-semibold leading-snug ${
                            phoneSmsLine.includes('실패') ||
                            phoneSmsLine.includes('확인해') ||
                            phoneSmsLine.includes('초과') ||
                            phoneSmsLine.includes('오류')
                              ? 'text-amber-300'
                              : 'text-slate-300'
                          }`}
                          role="status"
                        >
                          {phoneSmsLine}
                        </p>
                      ) : null}
                      {phoneVerified ? (
                        <p className="flex items-center gap-1 px-1 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 size={12} /> 휴대폰 본인 인증이 완료되었습니다.
                        </p>
                      ) : (
                        <p className="px-1 text-[9px] text-gray-600">알리고 본인인증 문자 수신 후 인증번호를 입력해 주세요.</p>
                      )}
                    </div>
                    
                    <div className="mb-1">
                        <div className="flex justify-between items-center gap-2 mb-1.5 px-1">
                            <label className={`text-[11px] font-bold tracking-wide flex items-center gap-1.5 ${!formData.emailLocal ? theme.textMuted : 'text-gray-400'}`}>
                                <span className="text-red-400 font-bold" title="필수">*</span>
                                {!formData.emailLocal && <AlertTriangle size={10} className="animate-pulse" />}
                                이메일
                            </label>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${theme.badge}`}>필수</span>
                        </div>
                        <div className={`flex flex-col gap-2 rounded-lg border bg-[#0e1217] p-2 sm:flex-row sm:items-stretch ${!formData.emailLocal ? theme.inputMissing : 'border-[#2d3748]'}`}>
                            <input
                              type="text"
                              value={formData.emailLocal}
                              onChange={(e) => setFormData({ ...formData, emailLocal: e.target.value })}
                              className="min-h-12 min-w-0 flex-[1.4] rounded-md border border-[#2d3748] bg-[#0a0f14] px-3 text-sm text-gray-200 outline-none focus:border-gray-400 sm:border-0 sm:bg-transparent"
                              placeholder="이메일 아이디"
                            />
                            <div className="flex min-h-12 min-w-0 flex-1 items-stretch rounded-md border border-[#2d3748] bg-[#151c24] sm:border-0 sm:bg-transparent">
                              <span className="flex w-9 shrink-0 items-center justify-center border-r border-[#2d3748] text-gray-500">@</span>
                              <select
                                value={formData.emailDomain}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    emailDomain: e.target.value,
                                    emailDomainManual: e.target.value === EMAIL_DOMAIN_CUSTOM ? formData.emailDomainManual : '',
                                  })
                                }
                                className="min-w-0 flex-1 cursor-pointer bg-transparent px-2 text-sm text-gray-200 outline-none"
                              >
                                {EMAIL_DOMAINS.map((d) => (
                                  <option key={d.value} value={d.value} className="bg-[#1a202c]">
                                    {d.label}
                                  </option>
                                ))}
                                <option value={EMAIL_DOMAIN_CUSTOM} className="bg-[#1a202c]">
                                  직접 입력
                                </option>
                              </select>
                            </div>
                        </div>
                        {formData.emailDomain === EMAIL_DOMAIN_CUSTOM ? (
                          <input
                            type="text"
                            value={formData.emailDomainManual}
                            onChange={(e) => setFormData({ ...formData, emailDomainManual: e.target.value.trim() })}
                            placeholder="도메인 직접 입력 (예: company.co.kr)"
                            className="mt-2 h-11 w-full rounded-lg border border-[#2d3748] bg-[#0e1217] px-3 text-sm text-gray-200 outline-none focus:border-gray-400"
                          />
                        ) : null}
                    </div>

                    {isWorker && (
                      <div className="border-t border-[#2d3748] pt-4 mt-2 space-y-3">
                        <label className="text-[11px] font-bold text-gray-400 flex items-center gap-2 px-1">
                          <span className="text-red-400 font-bold" title="필수">
                            *
                          </span>
                          자택 주소 (우편번호 검색)
                        </label>
                        <p className="text-[9px] text-gray-500 px-1 -mt-1 leading-relaxed">
                          기본 주소는 <span className="font-semibold text-gray-400">주소 검색</span>으로만 등록됩니다. 이어서 동·호수만 직접 입력하세요.
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            value={formData.address}
                            placeholder="검색으로 선택한 주소가 표시됩니다"
                            title="주소 검색 버튼을 눌러 주세요"
                            className={`ilk-signup-addr-road flex-1 min-w-0 max-w-none h-12 cursor-not-allowed bg-[#0e1217] border rounded-lg px-4 text-sm font-mono outline-none transition-colors box-border ${formData.address ? 'border-[#2d3748] text-emerald-400' : theme.inputMissing}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowAddressSearch(true)}
                            className={`w-20 h-12 bg-[#151c24] border flex items-center justify-center gap-1 active:bg-[#1f2937] transition-all rounded-lg shrink-0 px-2 ${accent === 'cyan' ? 'border-cyan-500/40 hover:border-cyan-500' : 'border-amber-600/40 hover:border-amber-500'}`}
                          >
                            <Search size={14} className={accent === 'cyan' ? 'text-cyan-400' : 'text-amber-500'} />
                            <span
                              className={`text-[10px] font-bold font-mono ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-500'}`}
                            >
                              검색
                            </span>
                          </button>
                        </div>
                        <MilInput
                          label="상세 주소"
                          type="text"
                          value={formData.detailAddress}
                          onChange={(e: any) => setFormData({ ...formData, detailAddress: e.target.value })}
                          placeholder="동·호수, 건물명 등"
                          accent={accent}
                          className="ilk-signup-addr-detail"
                        />
                      </div>
                    )}
                </div>
            </MilSection>

            {/* 5. 자격증 (Worker Only) */}
            {isWorker && (
                <MilSection title="보유 자격 / 면허" icon={Award} step="05" accent={accent}>
                    <div className="space-y-1">
                        <MilInput label="자격증 01" type="text" value={formData.certificate1} onChange={(e: any) => setFormData({...formData, certificate1: e.target.value})} placeholder="자격증 명칭" accent={accent} />
                        <MilInput label="자격증 02" type="text" value={formData.certificate2} onChange={(e: any) => setFormData({...formData, certificate2: e.target.value})} placeholder="자격증 명칭" accent={accent} />
                    </div>
                </MilSection>
            )}

            {/* 필수 약관 동의 - MilSection과 동일한 박스 디자인 */}
            <div className={`relative mb-6 rounded-lg bg-[#151c24] border ${theme.border} shadow-lg overflow-hidden group`}>
              <div className={`absolute top-0 left-0 w-1 ${theme.bar} h-full z-10`}></div>
              <div className="flex items-center gap-3 px-5 py-3 bg-[#1a202c] border-b border-[#2d3748]">
                <div className="flex items-center justify-center w-6 h-6 bg-[#2d3748] rounded-md text-gray-400">
                  <span className="font-mono text-[10px] font-bold">07</span>
                </div>
                <h3 className="text-sm font-bold text-gray-300 tracking-wider uppercase font-mono flex items-center gap-2 whitespace-nowrap">
                  약관동의(필수)
                </h3>
                <div className="ml-auto flex gap-1 opacity-50">
                  <div className="w-1 h-1 bg-gray-500 rounded-full"></div>
                  <div className="w-1 h-1 bg-gray-500 rounded-full"></div>
                  <div className={`w-1 h-1 ${theme.dot} rounded-full animate-pulse`}></div>
                </div>
              </div>
              <div className="p-5 space-y-3">
                {/* 전체동의 */}
                <label className={`flex items-center gap-3 py-2.5 px-3 rounded-lg bg-[#1a202c] border border-[#2d3748] cursor-pointer transition-colors ${accent === 'cyan' ? 'hover:border-cyan-500/30' : 'hover:border-amber-500/30'}`}>
                  <div className={`w-5 h-5 border-2 flex items-center justify-center rounded transition-colors ${agreeAll ? (accent === 'cyan' ? 'bg-cyan-500 border-cyan-500' : 'bg-amber-500 border-amber-500') : 'border-gray-500 bg-transparent'}`}>
                    {agreeAll && <Check size={14} className="text-white" strokeWidth={3} />}
                  </div>
                  <input type="checkbox" checked={agreeAll} onChange={(e) => handleAgreeAllChange(e.target.checked)} className="hidden" />
                  <span className="text-sm font-bold text-white">전체 동의</span>
                </label>
                {SIGNUP_AGREEMENT_ITEMS.map(({ key, badge, label }) => {
                  const checked = agreementChecked[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 py-2 px-3 rounded-lg bg-[#0e1217] border border-[#2d3748]"
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                        <div
                          className={`w-4 h-4 border flex items-center justify-center rounded shrink-0 transition-colors ${checked ? (accent === 'cyan' ? 'bg-cyan-500 border-cyan-500' : 'bg-amber-500 border-amber-500') : 'border-gray-600 bg-transparent'}`}
                        >
                          {checked ? <Check size={10} className="text-white" strokeWidth={3} /> : null}
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => agreementSetters[key](e.target.checked)}
                          className="hidden"
                        />
                        <span className="text-[11px] font-bold text-gray-300 leading-snug">
                          <span className={accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'}>{badge}</span>{' '}
                          {label}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => openAgreement(key)}
                        className={`shrink-0 px-3 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${accent === 'cyan' ? 'border-cyan-500/50 text-cyan-400 hover:bg-cyan-500/10' : 'border-amber-500/50 text-amber-400 hover:bg-amber-500/10'}`}
                      >
                        <Eye size={12} /> 보기
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 가입 신청 — 고급 단색 CTA (개인·기업 동일 톤, 액센트만 포인트) */}
            <div className="flex w-full min-w-0 max-w-none flex-col items-stretch gap-2.5 pb-8 pt-4">
                {apiError ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-center text-[12px] font-medium leading-snug text-red-200">
                    {apiError}
                  </div>
                ) : null}
                <button 
                    type="submit"
                    disabled={!canSubmit || isSubmitting}
                    className={`
                        relative w-full min-w-0 max-w-none min-h-[3.5rem] rounded-xl border font-bold text-[15px] tracking-wide transition-all duration-300 touch-manipulation
                        ${canSubmit && !isSubmitting
                            ? accent === 'cyan'
                                ? 'border-white/18 bg-gradient-to-br from-slate-700/95 via-slate-600/90 to-slate-800/95 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_28px_rgba(0,0,0,0.42)] hover:from-slate-600/95 hover:via-slate-600/90 hover:to-slate-700/95 active:scale-[0.99]'
                                : 'border-amber-400/22 bg-gradient-to-br from-slate-800/95 via-amber-950/35 to-slate-800/95 text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_10px_28px_rgba(0,0,0,0.42)] hover:via-amber-950/45 active:scale-[0.99]'
                            : 'cursor-not-allowed border-slate-600/80 bg-slate-800/70 text-slate-500 opacity-70'
                        }
                    `}
                >
                    <span className="flex items-center justify-center gap-2.5">
                      {canSubmit && !isSubmitting ? (
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg border ${accent === 'cyan' ? 'border-cyan-400/35 bg-cyan-500/15' : 'border-amber-400/35 bg-amber-500/15'}`}
                        >
                          <Check size={16} className={accent === 'cyan' ? 'text-cyan-200' : 'text-amber-200'} strokeWidth={2.5} />
                        </span>
                      ) : null}
                      <span>{isSubmitting ? '전송 중…' : '가입 신청'}</span>
                    </span>
                </button>
            </div>
          </form>
        </div>

        {/* Modals */}
            <AddressSearchModal
                isOpen={showAddressSearch}
                onClose={() => setShowAddressSearch(false)}
                onComplete={(data) => {
                    const line = [data.address, data.addressDetailExtra].filter(Boolean).join(' ').trim();
                    setFormData((prev) => ({
                        ...prev,
                        addressInfo: {
                          sido: data.sido || '',
                          sigungu: data.sigungu || '',
                          dong: '',
                        },
                        address: data.address,
                        detailAddress: (() => {
                            const e = String(data.addressDetailExtra || '').trim();
                            if (!e) return prev.detailAddress;
                            const t = prev.detailAddress.trim();
                            if (t.includes(e)) return prev.detailAddress;
                            return t ? `${t} ${e}` : e;
                        })(),
                        geo: undefined,
                    }));
                    void (async () => {
                        try {
                            await ensureNaverMapsReady();
                            const { coords, verified } = await getCoordsFromAddressOrFallback(line || data.address);
                            setFormData((prev) => ({
                                ...prev,
                                geo: { lat: coords.lat, lng: coords.lng, source: verified ? 'naver' : 'manual' },
                            }));
                        } catch (e) {
                            console.warn('[SignUp] address / maps init failed:', e);
                        }
                    })();
                    window.setTimeout(() => setShowAddressSearch(false), 0);
                }}
            />
        {showBusinessAddressSearch && (
            <AddressSearchModal
                isOpen={showBusinessAddressSearch}
                onClose={() => setShowBusinessAddressSearch(false)}
                onComplete={(data) => {
                    const line = [data.address, data.addressDetailExtra].filter(Boolean).join(' ').trim();
                    setFormData((prev) => ({
                        ...prev,
                        businessSido: data.sido || '',
                        businessSigungu: data.sigungu || '',
                        businessAddress: data.address,
                        businessDetailAddress: (() => {
                            const e = String(data.addressDetailExtra || '').trim();
                            if (!e) return prev.businessDetailAddress;
                            const t = prev.businessDetailAddress.trim();
                            if (t.includes(e)) return prev.businessDetailAddress;
                            return t ? `${t} ${e}` : e;
                        })(),
                    }));
                    setShowBusinessAddressSearch(false);
                    void syncBusinessGeoFromRoadAddress(line || data.address);
                }}
            />
        )}
        {showErrorModal && <ValidationErrorModal onClose={() => setShowErrorModal(false)} />}
        {showSuccessModal && <SignupSuccessModal onConfirm={() => { setShowSuccessModal(false); setCurrentView(AppView.MOBILE_LOGIN); }} />}

        {showAgreementModal && agreementModalContent.title ? (
          <div className="fixed inset-0 z-[200] flex flex-col bg-[#0b0f14]">
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#2d3748] bg-[#151c24]">
              <h3 className="text-sm font-bold text-white pr-3">{agreementModalContent.title}</h3>
              <button
                type="button"
                onClick={() => setShowAgreementModal(false)}
                className="p-2 rounded-lg hover:bg-white/10 text-gray-400"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 text-[11px] text-gray-300 whitespace-pre-line leading-relaxed">
              {agreementModalContent.body}
            </div>
            <div className="shrink-0 p-4 border-t border-[#2d3748]">
              <button
                type="button"
                onClick={() => setShowAgreementModal(false)}
                className={`w-full py-3 rounded-xl text-white font-bold text-sm ${accent === 'cyan' ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-amber-600 hover:bg-amber-500'}`}
              >
                확인
              </button>
            </div>
          </div>
        ) : null}

        <style dangerouslySetInnerHTML={{ __html: `
            .mil-signup-page .mil-signup-scroll::-webkit-scrollbar,
            .mil-signup-page ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
            .mil-signup-page .mil-signup-scroll,
            .mil-signup-page { -ms-overflow-style: none; scrollbar-width: none; }
        `}} />
      </div>
    </SpaceLayout>
  );
};

export default SignUpView;
