/**
 * 구직 전용 등록 모달 — DailyJobRegisterModal에서 분리(구인 pageTitle 고정).
 */

import {
  resolveListingChargeForNewPost,
  shouldKeepRegisterModalOpen,
  loadMemberProfile,
  readCurrentLoginId,
  loadPointBalance,
  savePointBalance,
} from './../../services/gujik/gujikPlatform';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { X, Briefcase, User, Clock, Calendar, Globe, DollarSign, Check, ChevronDown, MessageSquare, Users as UsersIcon, ShieldCheck, Award, Sun, MapPin, Building2, FileText, Zap, Megaphone, Store, Camera, Palmtree, Loader2 } from 'lucide-react';
import { compressImage } from '../mobile/utils/imageCompressor';
import { UserRole, isSuperAdmin } from '../../types';
import { JOB_CATEGORIES } from '../mobile/data/jobData';
import { getItemId } from '../mobile/utils/itemHelpers';
import { gujikApi } from '../../services/gujik/gujikApi';
import { usersRepo } from '../../services/gujik/gujikRepoAccess';
import { inferProductNameFromImage } from '../../services/productNameVisionService';
import {
  getListingRuleForPageTitle,
  pageTitleToListingCategoryKey,
  subscribeListingDuration,
  getMaxAdEndIsoForStart,
  autoListingPeriodForStart,
} from './../../services/gujik/gujikPlatform';
import { isGujikMenuPageTitle as isRecruitMenuPageTitle } from '../../services/gujik/gujikMenuRules';
import {
  isClosureAuctionSubPageTitle,
  defaultAuctionEndSameDayAsStart,
  type AuctionProductKind,
} from '../../utils/closureAuctionPage';
import { showAppAlert } from '../../services/ui/appAlertStore';
import { getApiBaseUrl } from '../../services/api/apiConfig';
import { resolveBackendMediaUrl } from '../../services/api/mediaUrl';
import { getStoredAccessToken } from '../../services/api/authToken';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../constants/mapUi';
import JobLocationMap from '../common/map/JobLocationMap';
import AddressSearchModal, {
  type AddressSearchResult,
  parseAddressSearchForRegister,
  mergeAddressDetailExtra,
  normalizeRegisterAddressPayload,
} from '../mobile/modals/AddressSearchModal';
import { tryGeocodeAddress } from '../../services/map/leafletFallbackService';
import { getCoordsFromAddress } from '../../services/map/naverMapService';
import { PAGE_REGISTER_ROLE } from '../mobile/config/mobileMenu';
import { useRegisterMemberRatingLive } from '../../hooks/useRegisterMemberRatingLive';
import RegisterMemberPhotoRating from '../mobile/common/RegisterMemberPhotoRating';
import {
  RECRUIT_REGISTER_MEMBER_PHOTO_BOX,
  RECRUIT_REGISTER_MEMBER_PHOTO_COL,
  RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_BOX,
  RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_COL,
} from '../mobile/constants/recruitMemberPhotoLayout';

import {
  REG_CHK_ON,
  REG_DATE_FIELD,
  REG_DATE_ROW,
  REG_INSET,
  REG_INPUT,
  REG_INPUT_FOCUS,
  REG_LABEL,
  REG_SECTION_PANEL,
  REG_SECTION_TITLE,
  REG_FORM_BODY,
  RegisterAddressBlock,
  RegisterFormFooter,
} from './GujikRegisterFormUi';

/**
 * 도로명+상세 주소를 다시 지오코딩해 번지 단위로 정확한 좌표를 받아오는 헬퍼.
 * 카카오(다음) 우편번호 API가 주는 좌표는 도로명 대표 좌표라 번지와 200~500m 차이가
 * 날 수 있어, 심부름 등록 직전에 한 번 더 보정해 PC 관리자 실시간관제 지도 정확도를 높입니다.
 *
 * - 1순위 네이버 지오코더(NCP), 실패 시 OSM Nominatim 폴백
 * - 둘 다 실패하면 null → 호출부가 기존 좌표를 유지
 */
async function refineCoordsByAddress(query: string): Promise<{ lat: number; lng: number } | null> {
  const q = String(query || '').trim();
  if (!q) return null;
  try {
    const c = await getCoordsFromAddress(q);
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
      return { lat: c.lat, lng: c.lng };
    }
  } catch {
    /* 네이버 지오코더 미로드/오류 → 폴백 */
  }
  try {
    const c = await tryGeocodeAddress(q);
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
      return { lat: c.lat, lng: c.lng };
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** ISO 날짜에 일수 더하기 */
function addCalendarDaysToIso(iso: string, deltaDays: number): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/** 출근 일자(년·월·일) — ISO YYYY-MM-DD 와 동기화 */
const COMMUTE_YEAR_SPAN = 12;

function commuteDaysInMonth(year: number, month1to12: number): number {
  return new Date(year, month1to12, 0).getDate();
}

function commuteParseIso(iso: string): { y: string; m: string; d: string } {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { y: '', m: '', d: '' };
  const [ys, ms, ds] = iso.split('-');
  return { y: ys, m: String(Number(ms)), d: String(Number(ds)) };
}

function commuteBuildIso(y: string, m: string, d: string): string {
  const yi = parseInt(y, 10);
  const mi = parseInt(m, 10);
  const di = parseInt(d, 10);
  if (!yi || !mi || !di) return '';
  const dim = commuteDaysInMonth(yi, mi);
  const dc = Math.min(Math.max(1, di), dim);
  return `${yi}-${String(mi).padStart(2, '0')}-${String(dc).padStart(2, '0')}`;
}



interface GujikRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole | null;
  userName: string;
  onRegister: (data: any) => void | Promise<void>;
    onRegisterSuccess?: () => void;
    onRegisterError?: (error: unknown) => void;
  onDelete?: (id: string | number) => void;
  initialData?: any; 
  mode?: 'job' | 'seeker';
  pageTitle?: string; 
}

/** 기업회원: API 필드가 비었을 때만 로컬 가입 프로필로 보강 */
function applyEmployerSignupFromLocalProfile(
  api: Record<string, any> | null | undefined,
  userRole: UserRole | null,
): Record<string, any> {
  const loginId = String(readCurrentLoginId() || api?.id || '').trim();
  if (!loginId || userRole !== UserRole.EMPLOYER) return { ...(api ?? {}) };
  const p = loadMemberProfile(loginId);
  if (!p) return { ...(api ?? {}) };
  const out = { ...(api ?? {}) };
  const trade = String(p.business?.name || p.tradeName || '').trim();
  const bizAddrMain = String(p.businessAddressMain || '').trim();
  const bizAddrDetail = String(p.businessDetailAddress || '').trim();
  const addrCombined = [bizAddrMain, bizAddrDetail].filter(Boolean).join(' ').trim();
  const addrFallback = String(p.business?.address || '').trim();
  const signupBizAddr = addrCombined || addrFallback;
  const storePhoto = p.images?.storePhoto;
  if (trade && !String(out.storeName || '').trim() && !String(out.businessName || '').trim()) {
    out.storeName = trade;
    out.businessName = trade;
  }
  if (signupBizAddr && !String(out.address || '').trim()) out.address = signupBizAddr;
  if (storePhoto && !(typeof out.images === 'object' && out.images && (out.images as any).storePhoto)) {
    out.images = {
      ...(typeof out.images === 'object' && out.images ? out.images : {}),
      storePhoto,
    };
  }
  const bizPhone = String(p.business?.phone || '').trim();
  if (bizPhone) {
    if (!String(out.storePhone || '').trim()) out.storePhone = bizPhone;
    if (!String(out.phone || '').trim()) out.phone = bizPhone;
  }
  if (p.memberNo && !String(out.memberNo || '').trim()) out.memberNo = p.memberNo;
  const repName = String(p.name || '').trim();
  if (repName && !String(out.name || '').trim()) out.name = repName;
  if (!String(out.id || '').trim() && p.id) out.id = p.id;
  return out;
}

/** 개인회원: API 필드가 비었을 때만 로컬 가입 프로필로 보강 */
function applyWorkerSignupFromLocalProfile(
  api: Record<string, any> | null | undefined,
  userRole: UserRole | null,
): Record<string, any> {
  const loginId = String(readCurrentLoginId() || api?.id || '').trim();
  if (!loginId || userRole !== UserRole.WORKER) return { ...(api ?? {}) };
  const p = loadMemberProfile(loginId);
  if (!p) return { ...(api ?? {}) };
  const out = { ...(api ?? {}) };
  const profileImg = p.images?.profile;
  if (profileImg && !(typeof out.images === 'object' && out.images && (out.images as any).profile) && !out.image) {
    out.images = {
      ...(typeof out.images === 'object' && out.images ? out.images : {}),
      profile: profileImg,
    };
    out.image = profileImg;
  }
  const addrMain = String(p.addressMain || '').trim();
  const addrDetail = String(p.detailAddress || '').trim();
  const addrCombined = [addrMain, addrDetail].filter(Boolean).join(' ').trim();
  const addrFallback = String(p.address || '').trim();
  const signupAddr = addrCombined || addrFallback;
  if (signupAddr && !String(out.address || '').trim()) out.address = signupAddr;
  const nm = String(p.name || '').trim();
  if (nm && !String(out.name || '').trim()) out.name = nm;
  if (p.memberNo && !String(out.memberNo || '').trim()) out.memberNo = p.memberNo;
  const ph = String(p.phone || '').trim();
  if (ph && !String(out.phone || '').trim()) out.phone = ph;
  if ((out.age == null || String(out.age).trim() === '') && p.age != null && String(p.age).trim() !== '') {
    const n = typeof p.age === 'number' ? p.age : Number.parseInt(String(p.age), 10);
    if (Number.isFinite(n)) out.age = n;
  }
  const intro = String(p.introduction || '').trim();
  if (intro && !String(out.introduction || '').trim()) out.introduction = intro;
  if (!String(out.id || '').trim() && p.id) out.id = p.id;
  return out;
}

/** 등록 모달 상단 카드 — 서버·로컬 실데이터만 사용(샘플 주소·이미지 강제 제거) */
function resolveMyInfoForRegisterModal(info: Record<string, any> | null | undefined, userName: string) {
  const i = { ...(info ?? {}) };
  const nameResolved = String(i.name || userName).trim() || userName;
  const addrResolved = String(i.address || '').trim();
  const phoneResolved = String(i.phone || '').trim();
  const imgObj =
    i.images && typeof i.images === 'object' && Object.keys(i.images).length > 0
      ? { ...(i.images as Record<string, unknown>) }
      : {};
  const hasAnyImage = !!(imgObj.profile || imgObj.storePhoto || i.image);
  let ageNum: number | undefined;
  if (i.age != null && String(i.age).trim() !== '') {
    const n = typeof i.age === 'number' ? i.age : Number.parseInt(String(i.age), 10);
    ageNum = Number.isFinite(n) ? n : undefined;
  }
  const parseRatingLoose = (v: unknown): number | undefined => {
    if (v == null || v === '') return undefined;
    const n = typeof v === 'number' ? v : Number.parseFloat(String(v).trim());
    if (!Number.isFinite(n) || n < 0 || n > 5.01) return undefined;
    return Math.round(n * 10) / 10;
  };
  const ratingNum = parseRatingLoose(i.rating) ?? parseRatingLoose((i as any).averageRating);
  return {
    ...i,
    name: nameResolved,
    age: ageNum,
    address: addrResolved,
    phone: phoneResolved,
    id: String(i.id || '').trim(),
    introduction: String(i.introduction || '').trim(),
    image: i.image || (typeof imgObj.profile === 'string' ? imgObj.profile : '') || '',
    images: hasAnyImage ? imgObj : {},
    storeName: String(i.storeName || i.businessName || i.tradeName || '').trim(),
    memberNo: String(i.memberNo || '').trim(),
    storePhone: String(i.storePhone || '').trim(),
    rating: ratingNum,
  };
}

function normalizeRegisterModalMediaUrls(row: Record<string, any>): Record<string, any> {
  const out = { ...row };
  if (typeof out.image === 'string' && out.image.trim()) out.image = resolveBackendMediaUrl(out.image);
  if (out.images && typeof out.images === 'object') {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(out.images)) {
      next[k] = typeof v === 'string' && v.trim() ? resolveBackendMediaUrl(v) : String(v ?? '');
    }
    out.images = next;
  }
  return out;
}

/** 도착지 저장 문자열 — 도로명 + 상세 (우편번호는 별도 필드에만 저장) */
function formatClosureAuctionAddressForPayload(zonecode: string, road: string, detail: string): string {
  void zonecode;
  const r = road.trim();
  const d = detail.trim();
  return d ? `${r} ${d}`.replace(/\s+/g, ' ').trim() : r;
}

/** 도로명 뒤 상세(호·층 등) 분리 — 레거시 단일 address 복원용 */
function splitRecruitRoadAndDetail(roadLine: string): { road: string; detail: string } {
  const t = String(roadLine || '').trim();
  if (!t) return { road: '', detail: '' };
  const detailTail =
    /(?:\d+호|\d+층|지하\s*\d+층|B\d+F?|[0-9]+동\s*\d*호?|상세\s*.+)$/i;
  const m = t.match(/^(.+?)\s+((?:\d+호|\d+층).+)$/i);
  if (m) return { road: m[1].trim(), detail: m[2].trim() };
  const parts = t.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (detailTail.test(last)) {
      return { road: parts.slice(0, -1).join(' '), detail: last };
    }
  }
  return { road: t, detail: '' };
}

/** Helper: 날짜 차이 계산 (일수, 시작일 포함) */
function calcDays(start: string, end: string): number {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  const diffTime = Math.abs(e.getTime() - s.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
}

/** 날짜를 한국어 표기로 (예: 2026년 2월 6일) */
function formatDateKorean(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  if (isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 구직 출근가능일자 — 선택일 이후 표기 (예: 2026년01월01일 이후) */
function formatDateKoreanAfter(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}년${m}월${day}일 이후`;
}

function formatMemberNo(value: string | number | undefined, type: 'company' | 'personal'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return type === 'company' ? 'UN-0000000000' : 'IL-11212122';
  if (raw.startsWith('UN-') || raw.startsWith('IL-')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (type === 'company') return `UN-${digits.padStart(10, '0').slice(-10)}`;
  return `IL-${digits.padStart(8, '0').slice(-8)}`;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatNumberWithComma(value: string): string {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('ko-KR');
}

/** 12시간제(h12)+오전/오후 → 24시간제(h24) 변환 */
function toH24(h12: number, ampm: '오전' | '오후'): number {
  if (ampm === '오전') return h12 === 12 ? 0 : h12;
  return h12 === 12 ? 12 : h12 + 12;
}

const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTE_OPTIONS = ['00', '10', '20', '30', '40', '50'] as const;

/** 수정 시 기존 address에서 우편번호·본문 분리 (레거시는 본문만 road로) */
function parseClosureAuctionAddressFromStored(raw: string): { zonecode: string; road: string; detail: string } {
  const line = String(raw || '')
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  const m = line.match(/^\[(\d{4,5})\]\s*(.+)$/);
  if (m) {
    const split = splitRecruitRoadAndDetail(m[2].trim());
    return { zonecode: m[1], road: split.road, detail: split.detail };
  }
  const split = splitRecruitRoadAndDetail(line);
  return { zonecode: '', road: split.road, detail: split.detail };
}

function recruitWorkFieldsFromRow(row: Record<string, unknown>): {
  zonecode: string;
  road: string;
  detail: string;
} {
  const rwZ = String(row.recruitWorkZonecode || '').trim();
  const rwR = String(row.recruitWorkRoad || '').trim();
  const rwD = String(row.recruitWorkDetail || '').trim();
  if (rwZ || rwR || rwD) {
    return { zonecode: rwZ, road: rwR, detail: rwD };
  }
  return parseClosureAuctionAddressFromStored(String(row.address || ''));
}

const GujikRegisterModal: React.FC<GujikRegisterModalProps> = ({ 
    isOpen,
    onClose,
    userRole,
    userName,
    onRegister,
    onRegisterSuccess,
    onRegisterError,
    onDelete,
    initialData,
    mode = 'job',
    pageTitle = '구직',
}) => {
  /*
  if (isRecruitMenuPageTitle(String(pageTitle || ''))) {
    if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
      console.error(
        '[GujikRegisterModal] 구인·구직·일당·아르바이트는 메뉴별 RegisterModal 을 사용하세요.',
        pageTitle,
      );
    }
    return null;
  }
  */
  // --- Common State ---
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // --- Employer (Job) State ---
  const [nationality, setNationality] = useState<'내국인' | '외국인' | '국적무'>('내국인');
  const [hasInsurance, setHasInsurance] = useState(false);
  const [hasSeverance, setHasSeverance] = useState(false);
  const [isNoneBenefit, setIsNoneBenefit] = useState(true);
  const [recruitTotal, setRecruitTotal] = useState(1);
  
  // [New] Ad Period — 최대 일수는 PC 관리자(관리모드) 카테고리별 설정
  const [adStartDate, setAdStartDate] = useState('');
  const [adEndDate, setAdEndDate] = useState('');

  // Employer: Work Period (근무 기간) — 출근 일자와 별도
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  /** 출근 일자 (구인·구직·일당·아르바이트) — 근무 기간과 독립 */
  const [commuteStartDate, setCommuteStartDate] = useState('');
  const [commuteEndDate, setCommuteEndDate] = useState('');
  const [interviewStartDate, setInterviewStartDate] = useState('');
  const [interviewEndDate, setInterviewEndDate] = useState('');
  const [interviewStartAmPm, setInterviewStartAmPm] = useState<'오전' | '오후'>('오전');
  const [interviewStartHour, setInterviewStartHour] = useState('09');
  const [interviewStartMinute, setInterviewStartMinute] = useState('00');
  const [interviewEndAmPm, setInterviewEndAmPm] = useState<'오전' | '오후'>('오후');
  const [interviewEndHour, setInterviewEndHour] = useState('01');
  const [interviewEndMinute, setInterviewEndMinute] = useState('00');
  const [isInterviewHireAfter, setIsInterviewHireAfter] = useState(false);
  
  // [수정] 근무 기간 옵션 상태 분리
  const [isPeriodAlways, setIsPeriodAlways] = useState(false);      // 상시모집 (중복가능)
  const [isPeriodNegotiable, setIsPeriodNegotiable] = useState(false); // 협의 (중복가능)
  const [periodDuration, setPeriodDuration] = useState<'none' | '3months' | '6months'>('none'); // 3개월/6개월 (택1)

  const [isLongTerm, setIsLongTerm] = useState(false); // 장기일당 (기존 유지)
  /** 출근 종료일 미정 시 협의 — 시작일과 독립, 종료일 또는 협의 중 하나 필수 */
  const [isCommuteEndNegotiable, setIsCommuteEndNegotiable] = useState(false);
  /** 출근 일자 전체 협의 — 날짜 입력과 배타적, 체크 시 출근일자 없이 등록 가능 */
  const [isCommuteFullyNegotiable, setIsCommuteFullyNegotiable] = useState(false);
  /** 구직·일당구직 — 출근일자 즉시가능(당일 출근 가능) */
  const [isCommuteImmediate, setIsCommuteImmediate] = useState(false);

  const [workPlace, setWorkPlace] = useState('');
    const [recruitWorkZonecode, setRecruitWorkZonecode] = useState('');
  const [recruitWorkRoad, setRecruitWorkRoad] = useState('');
  const [recruitWorkDetail, setRecruitWorkDetail] = useState('');
  
  const [closureDestinationZonecode, setClosureDestinationZonecode] = useState('');
  const [closureDestinationRoad, setClosureDestinationRoad] = useState('');
  const [closureDestinationDetail, setClosureDestinationDetail] = useState('');
  const isStoreTransferPage = false;
  const isClosureProductPage = false;
  const storeLikeRegisterLabel = '';
  const storeLikeLabel = '';
  const storeMainPhotoRef = useRef<HTMLInputElement | null>(null);
  const storeExtraPhotoRefs = useRef<(HTMLInputElement | null)[]>([]);
  const handleStoreAreaM2Change = () => {};
  const [closureProductTitle, setClosureProductTitle] = useState('');
  const [closureProductPrice, setClosureProductPrice] = useState('');
  const [closureProductDesc, setClosureProductDesc] = useState('');
  const [closureInstantPrice, setClosureInstantPrice] = useState('');
  const [closureAuctionProductKind, setClosureAuctionProductKind] = useState('');
  const [closureAddressSearchOpen, setClosureAddressSearchOpen] = useState(false);
  const [isInferringProductTitle, setIsInferringProductTitle] = useState(false);
  const [productTitleInferNote, setProductTitleInferNote] = useState('');
  const [storeMainPhoto, setStoreMainPhoto] = useState('');
  const [storeExtraPhotos, setStoreExtraPhotos] = useState<string[]>([]);
  const [storeExtraPhotoNotes, setStoreExtraPhotoNotes] = useState<string[]>([]);
  const [storeContractType, setStoreContractType] = useState('');
  const [storeAreaM2, setStoreAreaM2] = useState('');
  const [storeAreaPyeong, setStoreAreaPyeong] = useState('');
  const [storeGasType, setStoreGasType] = useState('');
  const [storeKeyMoney, setStoreKeyMoney] = useState('');
  const [storeKeyMoneyNegotiable, setStoreKeyMoneyNegotiable] = useState(false);
  const [storeSaleAmount, setStoreSaleAmount] = useState('');
  const [storeManagementFee, setStoreManagementFee] = useState('');
  const [storeJeonseDeposit, setStoreJeonseDeposit] = useState('');
  const [storeDeposit, setStoreDeposit] = useState('');
  const [storeMonthlyRent, setStoreMonthlyRent] = useState('');
  const [storeDeliveryNote, setStoreDeliveryNote] = useState('');
  const [recruitWorkAddressSearchOpen, setRecruitWorkAddressSearchOpen] = useState(false);

  const [employerCategory, setEmployerCategory] = useState('건설·현장');
  const [employerEmpType, setEmployerEmpType] = useState('정규직');
  const [employerHoliday, setEmployerHoliday] = useState<string[]>(['협의']); 
  const [isUrgent, setIsUrgent] = useState(false); 

  // Time Logic
  const [startAmPm, setStartAmPm] = useState('오전');
  const [startHour, setStartHour] = useState('09');
  const [startMinute, setStartMinute] = useState('00');
  const [endAmPm, setEndAmPm] = useState('오후');
  const [endHour, setEndHour] = useState('06');
  const [endMinute, setEndMinute] = useState('00');
  const [isTimeNegotiable, setIsTimeNegotiable] = useState(false); 

  const [amount, setAmount] = useState('');

  // --- Worker (Seeker) State (Updated) ---
  const [skillLevel, setSkillLevel] = useState<'초보' | '경력자'>('초보');
  const [careerYear, setCareerYear] = useState('');
  const [careerMonth, setCareerMonth] = useState('');
  
  const [workerPeriod, setWorkerPeriod] = useState<string>('협의'); // 6개월 이상, 1년 이상, 협의
  const [workerTime, setWorkerTime] = useState<string>('협의'); // 회사규정, 협의
  /** 구직 등록 전용: 휴무형태 */
  const [workerHoliday, setWorkerHoliday] = useState<string>('협의'); // 회사규정, 협의
  const [workerEmpType, setWorkerEmpType] = useState<string>('정규직');

  const [isPayNegotiable, setIsPayNegotiable] = useState(false);
  const [payMethod, setPayMethod] = useState<'시급' | '주급' | '월급' | '협의'>('시급');
  const [recruitPayType, setRecruitPayType] = useState<'월급' | '연봉' | '협의'>('월급');
  const [selectedCategory, setSelectedCategory] = useState('건설·현장');
  
  // [New] Fetched My Info
  const [myInfo, setMyInfo] = useState<any>(null);
  const [registerShellReady, setRegisterShellReady] = useState(false);
  const registerFormInitKeyRef = useRef('');
  const fetchMyInfoForRating = useCallback(() => usersRepo.getMyInfo(), []);
  useRegisterMemberRatingLive(isOpen, fetchMyInfoForRating, setMyInfo);

  /** 닫힘 직후·열림 직전 — 이전 등록 폼·회원정보가 한 프레임 노출되는 것 방지 */
  useLayoutEffect(() => {
    if (!isOpen) {
      registerFormInitKeyRef.current = '';
      setRegisterShellReady(false);
      setMyInfo(null);
      return;
    }
    const editIdForInit = initialData ? String(getItemId(initialData) || '').trim() : '';
    const formInitKey = `${mode}|${pageTitle}|${editIdForInit || 'new'}`;
    if (registerFormInitKeyRef.current === formInitKey) return;
    setRegisterShellReady(false);
    const merged =
      userRole === UserRole.EMPLOYER
        ? applyEmployerSignupFromLocalProfile(null, userRole)
        : userRole === UserRole.WORKER
          ? applyWorkerSignupFromLocalProfile(null, userRole)
          : null;
    setMyInfo(
      normalizeRegisterModalMediaUrls(
        resolveMyInfoForRegisterModal(merged, userName),
      ),
    );
  }, [isOpen, initialData, mode, pageTitle, userRole, userName]);

  /** 등록 모달 본문 스크롤 — 년·월·일·달력 변경 시 뷰가 튀지 않도록 유지 */
  const modalBodyScrollRef = useRef<HTMLDivElement | null>(null);

    type CalendarField =
    | 'adStart'
    | 'adEnd'
    | 'workStart'
    | 'workEnd'
    | 'commuteStart'
    | 'commuteEnd'
    | 'interviewStart'
    | 'interviewEnd';
  const [activeCalendar, setActiveCalendar] = useState<null | CalendarField>(null);
  /** 달력 적용 시점에 state 클로저가 어긋나지 않도록 마지막으로 연 타입 보관 */
  const activeCalendarRef = useRef<null | CalendarField>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());


  const [listingRulesTick, setListingRulesTick] = useState(0);
  useEffect(() => subscribeListingDuration(() => setListingRulesTick((t) => t + 1)), []);

  useEffect(() => {
    if (!isOpen) setIsSubmitting(false);
  }, [isOpen]);

    useEffect(() => {
      if (!isOpen) return;
      const pt = String(pageTitle || '').trim();
      const rr = PAGE_REGISTER_ROLE[pt] ?? 'none';
      if (rr === 'none') return;
      if (isSuperAdmin(userRole, userName)) return;
      const ok =
          rr === 'both' ||
          (rr === 'employer' && userRole === UserRole.EMPLOYER) ||
          (rr === 'worker' && userRole === UserRole.WORKER);
      if (ok) return;
      if (rr === 'employer') showAppAlert(`[${pt}] 등록은 기업회원만 가능합니다.`);
      else if (rr === 'worker') showAppAlert(`[${pt}] 등록은 개인회원만 가능합니다.`);
      else showAppAlert(`현재 회원 유형으로는 [${pt}] 등록을 할 수 없습니다.`);
      onClose();
  }, [isOpen, pageTitle, userRole, userName, onClose]);

  const listingRule = useMemo(
    () => getListingRuleForPageTitle(pageTitle),
    [pageTitle, listingRulesTick],
  );
  const maxListingDays = listingRule.maxDays;
  const adPeriodMaxDays = maxListingDays;

  const setAdStartDateValue = (value: string) => {
      setAdStartDate(value);
      if (!adEndDate) return;
      const maxIso = getMaxAdEndIsoForStart(value, adPeriodMaxDays);
      let nextEnd = adEndDate;
      if (nextEnd < value) nextEnd = value;
      if (maxIso && nextEnd > maxIso) nextEnd = maxIso;
      if (nextEnd !== adEndDate) setAdEndDate(nextEnd);
  };

  const setWorkStartDateValue = (value: string) => {
      const t = toISODate(new Date());
      const v = value && value < t ? t : value;
      setStartDate(v);
      if (!endDate) return;
      if (endDate < v) setEndDate('');
  };

  const clearRecruitInterviewSchedule = () => {
    setInterviewStartDate('');
    setInterviewEndDate('');
  };

  const clearRecruitCommuteSchedule = () => {
    setCommuteStartDate('');
    setCommuteEndDate('');
    setIsCommuteFullyNegotiable(false);
    setIsCommuteEndNegotiable(false);
  };

  const setCommuteStartDateValue = (value: string) => {
    const t = toISODate(new Date());
    const v = value && value < t ? t : value;
    setCommuteStartDate(v);
    setIsCommuteFullyNegotiable(false);
    if (isRecruitRegisterPage) {
      clearRecruitInterviewSchedule();
      setCommuteEndDate('');
      return;
    }
    if (!commuteEndDate) return;
    if (commuteEndDate < v) setCommuteEndDate('');
  };

  const setCommuteEndDateValue = (iso: string) => {
    const t = toISODate(new Date());
    const minEnd = commuteStartDate && commuteStartDate > t ? commuteStartDate : t;
    setCommuteEndDate(iso < minEnd ? minEnd : iso);
    setIsCommuteEndNegotiable(false);
    setIsCommuteFullyNegotiable(false);
  };

  const setInterviewStartDateValue = (value: string) => {
    const t = toISODate(new Date());
    const v = value && value < t ? t : value;
    setInterviewStartDate(v);
    if (isRecruitRegisterPage) {
      clearRecruitCommuteSchedule();
      return;
    }
    if (!interviewEndDate) return;
    if (interviewEndDate < v) setInterviewEndDate('');
  };

  const setInterviewEndDateValue = (iso: string) => {
    const t = toISODate(new Date());
    const minEnd = interviewStartDate && interviewStartDate > t ? interviewStartDate : t;
    setInterviewEndDate(iso < minEnd ? minEnd : iso);
    if (isRecruitRegisterPage) clearRecruitCommuteSchedule();
  };

  const getCalendarValue = (type: CalendarField) => {
      switch (type) {
          case 'adStart': return adStartDate;
          case 'adEnd': return adEndDate;
          case 'workStart': return startDate;
          case 'workEnd': return endDate;
          case 'commuteStart': return commuteStartDate;
          case 'commuteEnd': return commuteEndDate;
          case 'interviewStart': return interviewStartDate;
          case 'interviewEnd': return interviewEndDate;
      }
  };

  const openCalendar = (type: CalendarField) => {
      activeCalendarRef.current = type;
      setActiveCalendar(type);
      const current = getCalendarValue(type);
      setCalendarMonth(current ? fromISODate(current) : new Date());
  };

  const closeCalendar = () => {
      activeCalendarRef.current = null;
      setActiveCalendar(null);
  };

  const applyCalendarDate = (iso: string) => {
      const cal = activeCalendarRef.current ?? activeCalendar;
      if (!cal) return;
      const scrollEl = modalBodyScrollRef.current;
      const savedTop = scrollEl?.scrollTop ?? 0;
      flushSync(() => {
        if (cal === 'adStart') setAdStartDateValue(iso);
        if (cal === 'adEnd') {
            let v = iso;
            if (adStartDate) {
                if (v < adStartDate) v = adStartDate;
                const maxIso = getMaxAdEndIsoForStart(adStartDate, adPeriodMaxDays);
                if (maxIso && v > maxIso) v = maxIso;
            }
            setAdEndDate(v);
        }
        if (cal === 'workStart') {
            const t = toISODate(new Date());
            setWorkStartDateValue(iso < t ? t : iso);
        }
        if (cal === 'workEnd') {
            const t = toISODate(new Date());
            const minEnd = startDate && startDate > t ? startDate : t;
            setEndDate(iso < minEnd ? minEnd : iso);
        }
        if (cal === 'commuteStart') {
            const t = toISODate(new Date());
            setCommuteStartDateValue(iso < t ? t : iso);
            if (isRecruitRegisterPage) clearRecruitInterviewSchedule();
        }
        if (cal === 'commuteEnd') {
            setCommuteEndDateValue(iso);
        }
        if (cal === 'interviewStart') {
            const t = toISODate(new Date());
            setInterviewStartDateValue(iso < t ? t : iso);
            if (isRecruitRegisterPage) clearRecruitCommuteSchedule();
        }
        if (cal === 'interviewEnd') {
            setInterviewEndDateValue(iso);
            if (isRecruitRegisterPage) clearRecruitCommuteSchedule();
        }

        activeCalendarRef.current = null;
        setActiveCalendar(null);
      });
      if (scrollEl) scrollEl.scrollTop = savedTop;
  };

  const clearCalendarValue = () => {
      const cal = activeCalendarRef.current ?? activeCalendar;
      if (!cal) return;
      const scrollEl = modalBodyScrollRef.current;
      const savedTop = scrollEl?.scrollTop ?? 0;
      flushSync(() => {
        if (cal === 'adStart') {
            setAdStartDate('');
            setAdEndDate('');
        }
        if (cal === 'adEnd') setAdEndDate('');
        if (cal === 'workStart') {
            setStartDate('');
            setEndDate('');
        }
        if (cal === 'workEnd') setEndDate('');
        if (cal === 'commuteStart') {
            setCommuteStartDate('');
            setCommuteEndDate('');
            setIsCommuteEndNegotiable(false);
            setIsCommuteFullyNegotiable(false);
        }
        if (cal === 'commuteEnd') setCommuteEndDate('');
        if (cal === 'interviewStart') {
            setInterviewStartDate('');
            setInterviewEndDate('');
        }
        if (cal === 'interviewEnd') setInterviewEndDate('');

        activeCalendarRef.current = null;
        setActiveCalendar(null);
      });
      if (scrollEl) scrollEl.scrollTop = savedTop;
  };

  const todayIso = useMemo(() => toISODate(new Date()), []);

  const calendarConstraints = useMemo(() => {
      if (!activeCalendar) return { min: '', max: '', requiresStart: false };
    if (activeCalendar === 'adStart') {
        return {
            min: todayIso,
            max: '',
            requiresStart: false,
        };
    }
      if (activeCalendar === 'adEnd') {
          return {
              min: adStartDate || '',
              max: adStartDate ? (getMaxAdEndIsoForStart(adStartDate, adPeriodMaxDays) || '') : '',
              requiresStart: !adStartDate,
          };
      }
      if (activeCalendar === 'workStart') {
          return { min: todayIso, max: '', requiresStart: false };
      }
      if (activeCalendar === 'workEnd') {
          const minEnd = !startDate || startDate < todayIso ? todayIso : startDate;
          return { min: minEnd, max: '', requiresStart: false };
      }
      if (activeCalendar === 'commuteStart') {
          return { min: todayIso, max: '', requiresStart: false };
      }
      if (activeCalendar === 'commuteEnd') {
          const minEnd = !commuteStartDate || commuteStartDate < todayIso ? todayIso : commuteStartDate;
          return { min: minEnd, max: '', requiresStart: false };
      }
      if (activeCalendar === 'interviewStart') {
          return { min: todayIso, max: '', requiresStart: false };
      }
      if (activeCalendar === 'interviewEnd') {
          const minEnd = !interviewStartDate || interviewStartDate < todayIso ? todayIso : interviewStartDate;
          return { min: minEnd, max: '', requiresStart: false };
      }
      return { min: '', max: '', requiresStart: false };
  }, [activeCalendar, adStartDate, startDate, commuteStartDate, interviewStartDate, maxListingDays, adPeriodMaxDays, todayIso]);

  const { calendarYear, calendarMonthIndex, firstWeekday, daysInMonth } = useMemo(() => {
    const y = calendarMonth.getFullYear();
    const mi = calendarMonth.getMonth();
    return {
      calendarYear: y,
      calendarMonthIndex: mi,
      firstWeekday: new Date(y, mi, 1).getDay(),
      daysInMonth: new Date(y, mi + 1, 0).getDate(),
    };
  }, [calendarMonth]);
  const selectedCalendarValue = activeCalendar ? getCalendarValue(activeCalendar) : '';
  const weekdayLabels = useMemo(() => ['일', '월', '화', '수', '목', '금', '토'] as const, []);

  const isSelectable = (iso: string) => {
      if (calendarConstraints.requiresStart) return false;
      if (calendarConstraints.min && iso < calendarConstraints.min) return false;
      if (calendarConstraints.max && iso > calendarConstraints.max) return false;
      return true;
  };

  const isWorker = userRole === UserRole.WORKER;
  const isDailyPage = pageTitle === '일당';
  const isAlbaPage = pageTitle === '아르바이트';
  const isRecruitRegisterPage = false;
  const isRecruitPage = false;

  
  const applyRecruitWorkAddressResult = useCallback((result: AddressSearchResult) => {
    const parsed = parseAddressSearchForRegister(result);
    setRecruitWorkZonecode(parsed.zonecode);
    setRecruitWorkRoad(parsed.road);
    setRecruitWorkDetail((prev) => mergeAddressDetailExtra(prev, result.addressDetailExtra));
  }, []);

  const closeRecruitWorkAddressSearchLater = useCallback(() => {
    window.setTimeout(() => setRecruitWorkAddressSearchOpen(false), 0);
  }, []);

  const handleRecruitWorkAddressComplete = useCallback(
    (result: AddressSearchResult) => {
      applyRecruitWorkAddressResult(result);
      closeRecruitWorkAddressSearchLater();
    },
    [applyRecruitWorkAddressResult, closeRecruitWorkAddressSearchLater],
  );

  const applyClosureDestinationAddressResult = useCallback((result: AddressSearchResult) => {
    const parsed = parseAddressSearchForRegister(result);
    setClosureDestinationZonecode(parsed.zonecode);
    setClosureDestinationRoad(parsed.road);
    setClosureDestinationDetail((prev) => mergeAddressDetailExtra(prev, result.addressDetailExtra));
  }, []);

  const regSectionCls = REG_SECTION_PANEL;
  const regInputCls = `${REG_INPUT} ${REG_INPUT_FOCUS}`;
  const regInsetCls = REG_INSET;
  const regSubheadCls = 'px-4 py-3 border-b border-white/40 flex items-center gap-3 flex-wrap min-w-0';
  const regNumCls =
    'flex items-center justify-center w-7 h-7 rounded-lg bg-slate-700/75 text-white/80 text-xs font-black shrink-0';
  const superAdmin = isSuperAdmin(userRole, userName);

  const closureDestinationGeocodeLine = useMemo(
    () =>
      [closureDestinationRoad.trim(), closureDestinationDetail.trim()].filter(Boolean).join(' ').trim(),
    [closureDestinationRoad, closureDestinationDetail],
  );

  const closureMapMyAddrLine = useMemo(
    () =>
      String(myInfo?.address || '')
        .replace(/\s*\(내\s*위치\)\s*/gi, '')
        .trim(),
    [myInfo?.address],
  );

  /** 지도 인포·라벨용(도로명+상세 또는 가입 주소) */
  const closureMapAddressLine = useMemo(() => {
    if (closureDestinationGeocodeLine) return closureDestinationGeocodeLine;
    if (closureMapMyAddrLine) return closureMapMyAddrLine;
    return '서울 강남구 역삼동 123-45';
  }, [closureDestinationGeocodeLine, closureMapMyAddrLine]);

  /** 지오코딩 전용: 도로명만(상세 입력 시 매 키스트로크 지오코딩 방지) */
  const closureMapGeocodeLine = useMemo(() => {
    const road = closureDestinationRoad.trim();
    if (road) return road;
    if (closureMapMyAddrLine) return closureMapMyAddrLine;
    return '서울 강남구 역삼동 123-45';
  }, [closureDestinationRoad, closureMapMyAddrLine]);

  // Initialize form — 모달 오픈·편집 대상 변경 시에만 초기화
  useEffect(() => {
    if (!isOpen) {
      registerFormInitKeyRef.current = '';
      return;
    }
    const editIdForInit = initialData ? String(getItemId(initialData) || '').trim() : '';
    const formInitKey = `${mode}|${pageTitle}|${editIdForInit || 'new'}`;
    if (registerFormInitKeyRef.current === formInitKey) return;
    registerFormInitKeyRef.current = formInitKey;

    if (isOpen) {
        const today = new Date().toISOString().split('T')[0];
        
        // Fetch My Info for Seeker View (Read-Only Info)
        const fetchMyInfo = async () => {
            try {
                const info = await usersRepo.getMyInfo();
                const merged =
                  userRole === UserRole.EMPLOYER
                    ? applyEmployerSignupFromLocalProfile(info as Record<string, any>, userRole)
                    : userRole === UserRole.WORKER
                      ? applyWorkerSignupFromLocalProfile(info as Record<string, any>, userRole)
                      : (info as Record<string, any>);
                const resolved = normalizeRegisterModalMediaUrls(
                  resolveMyInfoForRegisterModal(merged, userName),
                );
                setMyInfo(resolved);
            } catch (e) {
                console.error(e);
                const merged =
                  userRole === UserRole.EMPLOYER
                    ? applyEmployerSignupFromLocalProfile(null, userRole)
                    : userRole === UserRole.WORKER
                      ? applyWorkerSignupFromLocalProfile(null, userRole)
                      : null;
                const resolved = normalizeRegisterModalMediaUrls(
                  resolveMyInfoForRegisterModal(merged, userName),
                );
                setMyInfo(resolved);
            }
        };
        fetchMyInfo();

        // [수정] 일당·아르바이트 — 개인회원(seeker) 등록 시 기본값
        if ((isDailyPage || isAlbaPage) && isWorker && !initialData) {
            setIsNoneBenefit(true);
            setHasInsurance(false);
            setHasSeverance(false);
            setRecruitTotal(1);
            if (isDailyPage) {
              setEmployerEmpType('일당');
              setWorkerEmpType('일당');
            } else {
              setEmployerEmpType('아르바이트');
              setWorkerEmpType('아르바이트');
            }
        }

        // 기본값 설정 (신규 등록 시) — 상품경매는 당일 마감(24시간 이내), 그 외·심부름은 PC 관리자 광고 일수
        if (!initialData) {

              setAdStartDate(today);
              if (isClosureAuctionSubPageTitle(String(pageTitle || ''))) {
                const md = Math.max(1, getListingRuleForPageTitle(pageTitle).maxDays);
                if (md <= 1) setAdEndDate(defaultAuctionEndSameDayAsStart(today));
                else setAdEndDate(addCalendarDaysToIso(today, md - 1));
              } else {
                const maxD = getListingRuleForPageTitle(pageTitle).maxDays;
                const nextEnd = new Date();
                nextEnd.setDate(nextEnd.getDate() + maxD - 1);
                setAdEndDate(nextEnd.toISOString().split('T')[0]);
              }
        }

        // 일당·아르바이트 페이지 초기값 설정 (공통)
        if ((isDailyPage || isAlbaPage) && !initialData) {
            setIsPayNegotiable(false);
            if (isDailyPage) setEmployerEmpType('일당');
            if (isAlbaPage) setEmployerEmpType('아르바이트');
        }

        if (initialData) {
            // ... (기존 데이터 로드 로직)
            {
              const nat = String(initialData.nationality || '').trim();
              setNationality(nat === '외국인' ? '외국인' : '내국인');
            }
            setHasInsurance(initialData.insurance || false);
            setHasSeverance(initialData.severance || false);
            setIsNoneBenefit(!initialData.insurance && !initialData.severance);
            setRecruitTotal(1);
            
            if (initialData.payType === '협의') {
                setIsPayNegotiable(true);
                setAmount('');
            } else {
                setIsPayNegotiable(false);
                const rawAmount = String(initialData.payAmount || '').replace(/,/g, '').replace('원', '').trim();
                setAmount(rawAmount ? Number(rawAmount).toLocaleString() : '');
            }
            if (pageTitle === '아르바이트') setIsPayNegotiable(false);
            if (initialData.payType === '시급' || initialData.payType === '주급' || initialData.payType === '월급' || initialData.payType === '협의') {
                setPayMethod(initialData.payType);
            }
            
            setMessage(initialData.comment || '');
            if (initialData.address) {
              setWorkPlace(initialData.address);
            }
            if (initialData.category) {
                setEmployerCategory(initialData.category);
                setSelectedCategory(initialData.category);
            }
            if (initialData.employmentType) {
                if (pageTitle === '아르바이트') {
                    setEmployerEmpType('아르바이트');
                    setWorkerEmpType('아르바이트');
                } else {
                    // [수정] 데이터 로드 시 '아르바이트'를 '임시직'으로 매핑
                    const type = initialData.employmentType === '아르바이트' ? '임시직' : initialData.employmentType;
                    setEmployerEmpType(type);
                    setWorkerEmpType(type);
                }
            }

            // 광고 기간 로드
              if (initialData.adStartDate) setAdStartDate(initialData.adStartDate);
              else setAdStartDate(today);
              if (initialData.adEndDate) setAdEndDate(initialData.adEndDate);
              else {
                const maxD = getListingRuleForPageTitle(pageTitle).maxDays;
                const nextEnd = new Date();
                nextEnd.setDate(nextEnd.getDate() + maxD - 1);
                setAdEndDate(nextEnd.toISOString().split('T')[0]);
              }

            // [Worker] Load Skill & Career
            const skillStr = initialData.skill || initialData.period || '';
            if (skillStr.includes('년') || skillStr.includes('개월')) {
                setSkillLevel('경력자');
                const y = skillStr.match(/(\d+)년/);
                const m = skillStr.match(/(\d+)개월/);
                if (y) setCareerYear(y[1]);
                if (m) setCareerMonth(m[1]);
            } else {
                setSkillLevel('초보');
            }

            // [부동산/폐업제품] 필드 로드
            if ((isStoreTransferPage || isClosureProductPage) && initialData) {
                const d = initialData;
                if (isClosureProductPage) {
                    setClosureProductTitle(String((d as any).productName || d.name || '').trim());
                    setClosureProductPrice(String(d.payAmount || '').replace(/\D/g, ''));
                    setClosureProductDesc(String(d.message || d.comment || '').slice(0, 200));
                    if (d.storeMainPhoto) setStoreMainPhoto(d.storeMainPhoto);
                    else if (d.image) setStoreMainPhoto(d.image);
                    if (Array.isArray((d as any).storeExtraPhotos)) {
                      const ex = (d as any).storeExtraPhotos as string[];
                      const base = ['', '', '', '', ''];
                      for (let i = 0; i < 4 && i < ex.length; i++) {
                        if (ex[i]) base[i] = ex[i];
                      }
                      setStoreExtraPhotos(base);
                    }
                    if (Array.isArray((d as any).storeExtraPhotoNotes)) {
                      const notes = ((d as any).storeExtraPhotoNotes as any[]).slice(0, 4).map((v) => String(v || '').slice(0, 100));
                      const padded = [...notes];
                      while (padded.length < 5) padded.push('');
                      setStoreExtraPhotoNotes(padded);
                    }
                    if (d.isUrgent !== undefined) setIsUrgent(!!d.isUrgent);
                    setClosureInstantPrice(String((d as any).auctionInstantPrice || '').replace(/\D/g, ''));
                    {
                      const k = String((d as any).auctionProductKind || 'new').trim();
                      if (k === 'used' || k === 'share') setClosureAuctionProductKind(k);
                      else setClosureAuctionProductKind('new');
                    }
                    {
                      const parsed = parseClosureAuctionAddressFromStored(String(d.address || ''));
                      setClosureDestinationZonecode(parsed.zonecode);
                      setClosureDestinationRoad(parsed.road);
                      setClosureDestinationDetail(parsed.detail);
                    }
                } else {
                    if (d.storeContractType === '매매' || d.storeLeaseType === '매매') setStoreContractType('매매');
                    else if (d.storeContractType === '월세' || d.storeLeaseType === '월세') setStoreContractType('월세');
                    else setStoreContractType('전세');
                    if (d.storeAreaM2 != null) {
                        setStoreAreaM2(String(d.storeAreaM2));
                        const m2 = parseFloat(String(d.storeAreaM2));
                        if (!isNaN(m2)) setStoreAreaPyeong((m2 / 3.3058).toFixed(1));
                    }
                    if (d.storeGasType === 'LPG') setStoreGasType('LPG');
                    else if (d.storeGasType === '없음') setStoreGasType('없음');
                    if (d.storeKeyMoney != null) setStoreKeyMoney(String(d.storeKeyMoney));
                    if (d.storeKeyMoneyNegotiable) setStoreKeyMoneyNegotiable(true);
                    if (d.storeSaleAmount != null) setStoreSaleAmount(String(d.storeSaleAmount));
                    if (d.storeManagementFee != null) setStoreManagementFee(String(d.storeManagementFee));
                    if (d.storeJeonseDeposit != null) setStoreJeonseDeposit(String(d.storeJeonseDeposit));
                    if (d.storeDeposit != null) setStoreDeposit(String(d.storeDeposit));
                    if (d.storeMonthlyRent != null) setStoreMonthlyRent(String(d.storeMonthlyRent));
                    if (d.storeMainPhoto) setStoreMainPhoto(d.storeMainPhoto);
                    if (d.image && !d.storeMainPhoto) setStoreMainPhoto(d.image);
                    if (Array.isArray(d.storeExtraPhotos)) setStoreExtraPhotos(d.storeExtraPhotos.slice(0, 5));
                    if (d.storeDeliveryNote != null) setStoreDeliveryNote(String(d.storeDeliveryNote).slice(0, 100));
                    if (Array.isArray((d as any).storeExtraPhotoNotes)) {
                        const notes = ((d as any).storeExtraPhotoNotes as any[]).slice(0, 5).map(v => String(v || '').slice(0, 100));
                        while (notes.length < 5) notes.push('');
                        setStoreExtraPhotoNotes(notes);
                    }
                    if (d.isUrgent !== undefined) setIsUrgent(!!d.isUrgent);
                }
            }

            // [Worker] Load Period
            if (initialData.period) {
                if (initialData.period.includes('6개월')) setWorkerPeriod('6개월 이상');
                else if (initialData.period.includes('1년')) setWorkerPeriod('1년 이상');
                else setWorkerPeriod('협의');
            }

            const periodStr = initialData.period || '';

            if (mode === 'seeker') {
                const wImmediate =
                    !!(initialData as any).commuteImmediate ||
                    String((initialData as any).commuteImmediate ?? '').trim().toLowerCase() === 'true';
                const wCommuteNeg =
                    !!(initialData as any).commuteNegotiable ||
                    (typeof initialData.period === 'string' && /출근\s*협의/.test(initialData.period));
                if (isJobSearchPage) {
                    setIsCommuteImmediate(wImmediate);
                    setIsCommuteFullyNegotiable(wCommuteNeg);
                    setIsCommuteEndNegotiable(false);
                    setCommuteStartDate('');
                    setCommuteEndDate('');
                } else {
                const cs = (initialData as any).commuteStartDate;
                const ce = (initialData as any).commuteEndDate;
                const csOk = typeof cs === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cs);
                const ceOk = typeof ce === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ce);
                if (wCommuteNeg && !csOk && !ceOk) {
                    setIsCommuteFullyNegotiable(true);
                    setIsCommuteEndNegotiable(false);
                    setCommuteStartDate('');
                    setCommuteEndDate('');
                } else if (wCommuteNeg && csOk && !ceOk) {
                    setIsCommuteFullyNegotiable(false);
                    setIsCommuteEndNegotiable(true);
                    setCommuteStartDate(cs);
                    setCommuteEndDate('');
                } else if (!wCommuteNeg) {
                    if (csOk && ceOk) {
                        setCommuteStartDate(cs);
                        setCommuteEndDate(ce);
                        setIsCommuteFullyNegotiable(false);
                        setIsCommuteEndNegotiable(false);
                    } else if (initialData.period && typeof initialData.period === 'string') {
                        const p = initialData.period;
                        const m1 =
                            p.match(/출근\s*(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/) ||
                            p.match(/출근\s*(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})/);
                        if (m1) {
                            setCommuteStartDate(m1[1]);
                            setCommuteEndDate(m1[2]);
                        } else {
                            const m2 = p.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
                            if (m2) {
                                setCommuteStartDate(m2[1]);
                                setCommuteEndDate(m2[2]);
                            }
                        }
                        setIsCommuteFullyNegotiable(false);
                        setIsCommuteEndNegotiable(false);
                    }
                } else {
                    setCommuteStartDate('');
                    setCommuteEndDate('');
                    setIsCommuteFullyNegotiable(false);
                    setIsCommuteEndNegotiable(false);
                }
                }
            }

            // [Worker] Load Time
            if (initialData.workTime) {
                if (initialData.workTime.includes('규정')) setWorkerTime('회사규정');
                else setWorkerTime('협의');
            }

            if (mode === 'job') {
                setIsPeriodAlways(periodStr.includes('상시모집'));
                const commuteNeg =
                    !!(initialData as any).commuteNegotiable || /출근\s*협의/.test(periodStr);
                if (commuteNeg) {
                    setIsCommuteFullyNegotiable(true);
                    setIsCommuteEndNegotiable(false);
                } else {
                    setIsCommuteFullyNegotiable(false);
                    setIsCommuteEndNegotiable(false);
                }
                setIsPeriodNegotiable(periodStr.includes('협의') && !/출근\s*협의/.test(periodStr));

                if (periodStr.includes('3개월이상')) setPeriodDuration('3months');
                else if (periodStr.includes('6개월이상')) setPeriodDuration('6months');
                else setPeriodDuration('none');

                if (initialData.isLongTerm) setIsLongTerm(true);
                else setIsLongTerm(false);

                let ws = '';
                let we = '';
                const segments = periodStr.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
                for (const seg of segments) {
                    const m = seg.match(/^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/);
                    if (m && !seg.includes('출근')) {
                        ws = m[1];
                        we = m[2];
                        break;
                    }
                }
                if (!ws) {
                    const head = periodStr.match(/^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})(?:\s*[,，]|$)/);
                    if (head && !periodStr.trimStart().startsWith('출근')) {
                        ws = head[1];
                        we = head[2];
                    }
                }
                if (!ws && periodStr.includes('~') && (periodStr.match(/~/g) || []).length === 1) {
                    const parts = periodStr.split('~');
                    if (parts.length === 2) {
                        const a = parts[0].trim();
                        const b = parts[1].trim();
                        if (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) {
                            ws = a;
                            we = b;
                        }
                    }
                }
                setStartDate(ws);
                setEndDate(we);

                if (!commuteNeg) {
                    const apiCs = (initialData as any).commuteStartDate;
                    const apiCe = (initialData as any).commuteEndDate;
                    let cs = '';
                    let ce = '';
                    if (
                        typeof apiCs === 'string' &&
                        typeof apiCe === 'string' &&
                        /^\d{4}-\d{2}-\d{2}$/.test(apiCs) &&
                        /^\d{4}-\d{2}-\d{2}$/.test(apiCe)
                    ) {
                        cs = apiCs;
                        ce = apiCe;
                    } else {
                        const cm =
                            periodStr.match(/출근\s*(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/) ||
                            periodStr.match(/출근\s*(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})/);
                        if (cm) {
                            cs = cm[1];
                            ce = cm[2];
                        } else if (ws && we) {
                            cs = ws;
                            ce = we;
                        }
                    }
                } else {
                    setCommuteStartDate('');
                    setCommuteEndDate('');
                }
                const iStart = (initialData as any).interviewStartDate;
                const iEnd = (initialData as any).interviewEndDate;
                const iStartOk = typeof iStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iStart);
                const iEndOk = typeof iEnd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iEnd);
                setInterviewStartDate(iStartOk ? iStart : '');
                setInterviewEndDate(iEndOk ? iEnd : '');
                const iTime = String((initialData as any).interviewTime || '').trim();
                const tMatch = iTime.match(/(오전|오후)\s*(\d{2}):(\d{2})\s*~\s*(오전|오후)\s*(\d{2}):(\d{2})/);
                if (tMatch) {
                    setInterviewStartAmPm(tMatch[1] as '오전' | '오후');
                    setInterviewStartHour(tMatch[2]);
                    setInterviewStartMinute(tMatch[3]);
                    setInterviewEndAmPm(tMatch[4] as '오전' | '오후');
                    setInterviewEndHour(tMatch[5]);
                    setInterviewEndMinute(tMatch[6]);
                } else {
                    setInterviewStartAmPm('오전');
                    setInterviewStartHour('09');
                    setInterviewStartMinute('00');
                    setInterviewEndAmPm('오후');
                    setInterviewEndHour('01');
                    setInterviewEndMinute('00');
                }
                setIsInterviewHireAfter(!!(initialData as any).interviewHireAfter);
            } 

            const timeStr = initialData.workTime || '';
            if (timeStr.includes('협의')) setIsTimeNegotiable(true);

            if (initialData.holiday) {
                const h = initialData.holiday;
                setEmployerHoliday(h.includes(',') ? h.split(',').map((s:string) => s.trim()) : [h]);
            }
            if (pageTitle === '구직') {
                const hw = String(initialData.holiday ?? '협의').trim();
                setWorkerHoliday(hw === '회사규정' || hw.startsWith('회사규정') ? '회사규정' : '협의');
            }

            if (initialData.isUrgent !== undefined) setIsUrgent(initialData.isUrgent);

        } else {
            // Reset logic
            setNationality('내국인');
            setHasInsurance(false);
            setHasSeverance(false);
            setIsNoneBenefit(true);
            
            // [수정] 개인 구직자 모드일 경우 recruitTotal은 1로 고정, 사업주는 1
            setRecruitTotal(1);
            
            setStartDate('');
            setEndDate('');
            setCommuteStartDate('');
            setCommuteEndDate('');
            setInterviewStartDate('');
            setInterviewEndDate('');
            setInterviewStartAmPm('오전');
            setInterviewStartHour('09');
            setInterviewStartMinute('00');
            setInterviewEndAmPm('오후');
            setInterviewEndHour('01');
            setInterviewEndMinute('00');
            setIsInterviewHireAfter(false);
            setIsCommuteEndNegotiable(false);
            setIsCommuteFullyNegotiable(false);

            // [수정] 옵션 초기화
            setIsPeriodAlways(false);
            setIsPeriodNegotiable(false);
            setPeriodDuration('none');
            
            setIsLongTerm(false);
            setWorkPlace(mode === 'job' && '');
            setRecruitWorkZonecode('');
            setRecruitWorkRoad('');
            setRecruitWorkDetail('');
            setEmployerCategory('건설·현장');
            if (pageTitle === '아르바이트') setEmployerEmpType('아르바이트');
            else setEmployerEmpType(pageTitle === '일당' ? '일당' : '정규직');
            setEmployerHoliday(['협의']);
            setIsUrgent(false);
            setPayMethod('시급');
            setRecruitPayType('월급');
            setStartAmPm('오전');
            setStartHour('09');
            setStartMinute('00');
            setEndAmPm('오후');
            setEndHour('06');
            setEndMinute('00');
            setIsTimeNegotiable(false);
            setAmount('');
            if (pageTitle !== '일당') setIsPayNegotiable(false);
            setMessage('');
            setSkillLevel('초보');
            setCareerYear('');
            setCareerMonth('');
            setWorkerPeriod('협의');
            setWorkerTime('협의');
            setWorkerHoliday('협의');
            if (pageTitle === '아르바이트') setWorkerEmpType('아르바이트');
            else if (pageTitle === '일당') setWorkerEmpType('일당');
            else setWorkerEmpType('정규직');
            setSelectedCategory('건설·현장');
            if (isStoreTransferPage || isClosureProductPage) {
                setStoreContractType('전세');
                setStoreAreaM2('');
                setStoreAreaPyeong('');
                setStoreGasType('도시가스');
                setStoreKeyMoney('');
                setStoreKeyMoneyNegotiable(false);
                setStoreSaleAmount('');
                setStoreManagementFee('');
                setStoreJeonseDeposit('');
                setStoreDeposit('');
                setStoreMonthlyRent('');
                setStoreMainPhoto('');
                setStoreExtraPhotos([]);
                setStoreDeliveryNote('');
                setStoreExtraPhotoNotes(['', '', '', '', '']);
                setClosureProductTitle('');
                setClosureProductPrice('');
                setClosureProductDesc('');
                setClosureInstantPrice('');
                setClosureAuctionProductKind('new');
                setClosureDestinationZonecode('');
                setClosureDestinationRoad('');
                setClosureDestinationDetail('');
                setClosureAddressSearchOpen(false);
                setIsInferringProductTitle(false);
                setProductTitleInferNote('');
            }
        }
    }
    setRegisterShellReady(true);
  }, [isOpen, initialData, mode, pageTitle, isWorker, isDailyPage, userRole, userName]);

    useEffect(() => {
    if (!isOpen || pageTitle !== '구직' || !initialData) return;
    const id = String(getItemId(initialData)).trim();
    if (!id) return;
    let cancelled = false;
    void (async () => {
      try {
        const full = await gujikApi.fetchGujikPostingDetail(id);
        if (cancelled || !full) return;
        const fields = recruitWorkFieldsFromRow(full as Record<string, unknown>);
        if (!fields.zonecode && !fields.road && !fields.detail) return;
        setRecruitWorkZonecode(fields.zonecode);
        setRecruitWorkRoad(fields.road);
        setRecruitWorkDetail(fields.detail);
      } catch {
        /* 목록·로컬 파싱 값 유지 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, pageTitle, initialData]);



  useEffect(() => {
    if (!isOpen || !adStartDate) return;
    const maxIso = getMaxAdEndIsoForStart(adStartDate, adPeriodMaxDays);
    if (maxIso && adEndDate && adEndDate > maxIso) setAdEndDate(maxIso);
  }, [adPeriodMaxDays, isOpen, adStartDate, adEndDate]);

  /** 등록기간은 PC 관리자(등록비관리) 고정 — 신규 등록은 등록일부터 N일 자동, 수정은 저장값 유지 */
  useEffect(() => {
    if (!isOpen || initialData) return;
    const auto = autoListingPeriodForStart('', adPeriodMaxDays);
    const nextEnd =
      isClosureAuctionSubPageTitle(String(pageTitle || '')) && adPeriodMaxDays <= 1
        ? defaultAuctionEndSameDayAsStart(auto.startIso)
        : auto.endIso;
    if (adStartDate !== auto.startIso) setAdStartDate(auto.startIso);
    if (adEndDate !== nextEnd) setAdEndDate(nextEnd);
  }, [isOpen, initialData, pageTitle, adPeriodMaxDays, adStartDate, adEndDate]);

  useEffect(() => {
    if (!isOpen) {
      activeCalendarRef.current = null;
      setActiveCalendar(null);
    }
  }, [isOpen]);



  const isEmployerMode = mode === 'job';
  const borderFocusColor = REG_INPUT_FOCUS;
  const isEditing = !!initialData;

  // 페이지별 고용형태 옵션 고정
    const isJobSearchPage = pageTitle === '구직';

  const employerEmpOptions = isAlbaPage
    ? ['아르바이트']
    : isDailyPage 
      ? ['일당']
      : isRecruitPage
        ? ['정규직', '계약직', '임시직']
        : ['정규직', '계약직'];

  const workerEmpOptions = isAlbaPage
    ? ['아르바이트']
    : isDailyPage
      ? ['일당']
      : isJobSearchPage
        ? ['정규직', '임시직', '계약직', '협의']
        : ['정규직', '계약직'];

  // [수정] 날짜 비활성화 조건: 상시모집, 협의, 3개월이상, 6개월이상 중 하나라도 체크되면 true
  const isDateDisabled = isPeriodAlways || isPeriodNegotiable || periodDuration !== 'none';

    const showCommuteYmdEmployer =
    isEmployerMode &&
    (isRecruitPage || isDailyPage || isAlbaPage) &&
    !isStoreTransferPage &&
    !isClosureProductPage;
  const showCommuteYmdWorker = !isEmployerMode && (isDailyPage || isAlbaPage || isJobSearchPage);
  const hasCommuteInput = isRecruitRegisterPage
    ? isCommuteFullyNegotiable || !!commuteStartDate
    : isJobSearchPage
      ? isCommuteFullyNegotiable || isCommuteImmediate
      : isCommuteFullyNegotiable || isCommuteEndNegotiable || !!commuteStartDate || !!commuteEndDate;
  const hasInterviewInput = !!interviewStartDate || !!interviewEndDate;
  const commuteLockedByInterview = hasInterviewInput;
  const interviewLockedByCommute = hasCommuteInput;

  const commuteYearOptions = useMemo(() => {
    const y0 = new Date().getFullYear();
    return Array.from({ length: COMMUTE_YEAR_SPAN }, (_, i) => String(y0 - 1 + i));
  }, []);

  const handleCommuteYmdChange = (which: 'start' | 'end', part: 'y' | 'm' | 'd', value: string) => {
    if (isCommuteFullyNegotiable) return;
    if (which === 'end' && isCommuteEndNegotiable) return;
    const scrollEl = modalBodyScrollRef.current;
    const savedTop = scrollEl?.scrollTop ?? 0;
    const curIso = which === 'start' ? commuteStartDate : commuteEndDate;
    let { y, m, d } = commuteParseIso(curIso);
    if (part === 'y') y = value;
    if (part === 'm') m = value;
    if (part === 'd') d = value;
    if (!y) {
      flushSync(() => {
        if (which === 'start') {
          setCommuteStartDate('');
          setCommuteEndDate('');
          setIsCommuteEndNegotiable(false);
          setIsCommuteFullyNegotiable(false);
        } else {
          setCommuteEndDate('');
          setIsCommuteEndNegotiable(false);
          setIsCommuteFullyNegotiable(false);
        }
      });
      if (scrollEl) scrollEl.scrollTop = savedTop;
      return;
    }
    const mUse = m || '1';
    const dUse = d || '1';
    const next = commuteBuildIso(y, mUse, dUse);
    if (!next) {
      if (scrollEl) scrollEl.scrollTop = savedTop;
      return;
    }
    const todayC = toISODate(new Date());
    if (next < todayC) {
      const commuteDateLabel = !isEmployerMode && isJobSearchPage ? '출근가능일자' : '출근 일자';
      showAppAlert(`${commuteDateLabel}는 오늘(당일) 이전으로 선택할 수 없습니다.`);
      if (scrollEl) scrollEl.scrollTop = savedTop;
      return;
    }
    flushSync(() => {
      if (which === 'start') {
        setCommuteStartDateValue(next);
        if (isRecruitRegisterPage) clearRecruitInterviewSchedule();
      } else if (commuteStartDate && next < commuteStartDate) {
        setCommuteEndDate(commuteStartDate);
        setIsCommuteEndNegotiable(false);
        setIsCommuteFullyNegotiable(false);
      } else {
        setCommuteEndDate(next);
        setIsCommuteEndNegotiable(false);
        setIsCommuteFullyNegotiable(false);
      }
    });
    if (scrollEl) scrollEl.scrollTop = savedTop;
  };

  /** text-sm: 숫자 한 단계 작게. 협의 해제 시에만 변경 반영 */
  const commuteYmdSelectCls = `h-10 min-w-[3.75rem] flex-1 max-w-none bg-black/45 border border-white/45 rounded-lg px-1 text-white text-sm leading-tight outline-none appearance-none ${borderFocusColor}`;

  /** 일당구직과 동일 — 출근일자 즉시가능/협의 체크 (중복 선택 가능) */
  const renderDailyCommuteCheckRow = (accent: 'cyan' | 'purple' = 'cyan') => {
    const chkAccent = REG_CHK_ON;
    const activeBorder =
      accent === 'purple' ? 'border-purple-400/70 bg-purple-500/15' : 'border-cyan-400/70 bg-cyan-500/15';
    return (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={isCommuteFullyNegotiable}
          onClick={() => setIsCommuteFullyNegotiable((v) => !v)}
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-left touch-manipulation transition-colors ${
            isCommuteFullyNegotiable ? activeBorder : 'border-white/45 bg-black/30'
          }`}
        >
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${isCommuteFullyNegotiable ? chkAccent : 'border-white/50'}`}
            aria-hidden
          >
            {isCommuteFullyNegotiable ? <Check size={10} className="text-white" /> : null}
          </span>
          <span className="text-xs font-bold text-white/85">협의</span>
        </button>
        <button
          type="button"
          role="checkbox"
          aria-checked={isCommuteImmediate}
          onClick={() => setIsCommuteImmediate((v) => !v)}
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-left touch-manipulation transition-colors ${
            isCommuteImmediate ? activeBorder : 'border-white/45 bg-black/30'
          }`}
        >
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${isCommuteImmediate ? chkAccent : 'border-white/50'}`}
            aria-hidden
          >
            {isCommuteImmediate ? <Check size={10} className="text-white" /> : null}
          </span>
          <span className="text-xs font-bold text-white/85">즉시가능</span>
        </button>
      </div>
    );
  };

  /** 구직등록 — 일당구직과 동일 출근일자 UI */
  const renderJobSeekerCommuteSection = () => (
    <div className={`${regSectionCls} space-y-3`}>
      <div className="flex items-center gap-2 border-b border-white/40 pb-3">
        <Calendar size={16} className="text-cyan-400 shrink-0" />
        <span className={REG_SECTION_TITLE}>출근일자</span>
      </div>
      {renderDailyCommuteCheckRow('cyan')}
      <p className="text-[10px] text-white/45">즉시가능·협의를 각각 선택할 수 있으며, 둘 다 선택할 수 있습니다.</p>
    </div>
  );

  /** 출근 일자 전용 — 근무 기간과 분리된 박스(시작/종료 각각). 종료는 날짜 또는 협의(체크) 중 하나 필수 */
  const renderCommuteYmdSection = () => {
    const accentRing = 'border-white/45 bg-black/30';
    const accentText = 'text-white/75';
    const chkAccent = REG_CHK_ON;
    const isJobSeekerCommuteLabels = !isEmployerMode && isJobSearchPage;
    const sectionCommuteTitle = isJobSeekerCommuteLabels ? '출근가능일자' : '출근 일자';
    const commuteStartRowLabel = isJobSeekerCommuteLabels ? '출근가능일자' : '출근 시작일';
    const commuteFullNegotiateText = isJobSeekerCommuteLabels
      ? '출근가능일자 전체 협의 (체크 시 날짜 입력 없이 등록, 날짜 입력과 동시에 사용할 수 없습니다)'
      : '출근 일자 전체 협의 (체크 시 날짜 입력 없이 등록, 날짜 입력과 동시에 사용할 수 없습니다)';
    const commuteFooterHint = isJobSeekerCommuteLabels
      ? '근무 기간과 별도로 입력합니다. 각 행의 달력은 출근가능일자에만 적용됩니다.'
      : '근무 기간과 별도로 입력합니다. 각 행의 달력은 출근 일자에만 적용됩니다.';
    const startAriaBase = isJobSeekerCommuteLabels ? '출근가능일자' : '출근 시작';

    const mkStartTriplet = () => {
      const startLocked = isCommuteFullyNegotiable;
      const iso = commuteStartDate;
      const { y, m, d } = commuteParseIso(iso);
      const yNum = parseInt(y, 10) || new Date().getFullYear();
      const mNum = parseInt(m, 10) || 1;
      const dim = y ? commuteDaysInMonth(yNum, mNum) : 31;
      const dayOpts = Array.from({ length: dim }, (_, i) => String(i + 1));
      const selStartCls = `${commuteYmdSelectCls} ${startLocked ? 'opacity-60 cursor-not-allowed' : ''}`;
      return (
        <div className="flex flex-wrap items-end gap-2 min-w-0 flex-1">
          <div className="relative rounded-lg min-w-0 flex-1">
            {startLocked ? (
              <div
                className="absolute inset-0 z-[2] rounded-lg pointer-events-auto cursor-not-allowed border border-white/40 bg-gradient-to-b from-slate-950/40 via-slate-900/70 to-slate-950/55"
                aria-hidden
              />
            ) : null}
            <div className={`relative z-[1] flex flex-wrap items-center gap-1 min-w-0 ${startLocked ? 'pointer-events-none' : ''}`}>
              <select
                value={y}
                disabled={startLocked}
                onChange={(e) => handleCommuteYmdChange('start', 'y', e.target.value)}
                className={selStartCls}
                aria-label={`${startAriaBase} 연`}
              >
                <option value="">년</option>
                {commuteYearOptions.map((yy) => (
                  <option key={yy} value={yy} className="bg-slate-900">
                    {yy}년
                  </option>
                ))}
              </select>
              <select
                value={m}
                disabled={startLocked}
                onChange={(e) => handleCommuteYmdChange('start', 'm', e.target.value)}
                className={selStartCls}
                aria-label={`${startAriaBase} 월`}
              >
                <option value="">월</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((mm) => (
                  <option key={mm} value={mm} className="bg-slate-900">
                    {mm}월
                  </option>
                ))}
              </select>
              <select
                value={d}
                disabled={startLocked}
                onChange={(e) => handleCommuteYmdChange('start', 'd', e.target.value)}
                className={selStartCls}
                aria-label={`${startAriaBase} 일`}
              >
                <option value="">일</option>
                {dayOpts.map((dd) => (
                  <option key={dd} value={dd} className="bg-slate-900">
                    {dd}일
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={startLocked}
            onClick={() => {
              if (startLocked) return;
              openCalendar('commuteStart');
            }}
            className={`shrink-0 flex h-9 w-10 items-center justify-center rounded-lg border border-white/50 bg-black/40 text-white/90 transition-colors ${
              startLocked ? 'cursor-not-allowed opacity-40' : 'hover:bg-white/10 active:scale-[0.98]'
            }`}
            aria-label={isJobSeekerCommuteLabels ? '출근가능일자 달력' : '출근 시작일 달력'}
          >
            <Calendar size={18} className={isEmployerMode ? 'text-purple-300' : 'text-cyan-300'} />
          </button>
        </div>
      );
    };

    const mkEndTriplet = () => {
      const endLocked = isCommuteEndNegotiable || isCommuteFullyNegotiable;
      const iso = commuteEndDate;
      const { y, m, d } = commuteParseIso(iso);
      const yNum = parseInt(y, 10) || new Date().getFullYear();
      const mNum = parseInt(m, 10) || 1;
      const dim = y ? commuteDaysInMonth(yNum, mNum) : 31;
      const dayOpts = Array.from({ length: dim }, (_, i) => String(i + 1));
      const selCls = `${commuteYmdSelectCls} ${endLocked ? 'opacity-60 cursor-not-allowed' : ''}`;
      return (
        <div className="flex flex-wrap items-end gap-2 min-w-0 flex-1">
          <div className="relative rounded-lg min-w-0 flex-1">
            {endLocked ? (
              <div
                className="absolute inset-0 z-[2] rounded-lg pointer-events-auto cursor-not-allowed border border-white/40 bg-gradient-to-b from-slate-950/40 via-slate-900/70 to-slate-950/55"
                aria-hidden
              />
            ) : null}
            <div className={`relative z-[1] flex flex-wrap items-center gap-1 min-w-0 ${endLocked ? 'pointer-events-none' : ''}`}>
              <select
                value={y}
                disabled={endLocked}
                onChange={(e) => handleCommuteYmdChange('end', 'y', e.target.value)}
                className={selCls}
                aria-label="출근 종료 연"
              >
                <option value="">년</option>
                {commuteYearOptions.map((yy) => (
                  <option key={yy} value={yy} className="bg-slate-900">
                    {yy}년
                  </option>
                ))}
              </select>
              <select
                value={m}
                disabled={endLocked}
                onChange={(e) => handleCommuteYmdChange('end', 'm', e.target.value)}
                className={selCls}
                aria-label="출근 종료 월"
              >
                <option value="">월</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((mm) => (
                  <option key={mm} value={mm} className="bg-slate-900">
                    {mm}월
                  </option>
                ))}
              </select>
              <select
                value={d}
                disabled={endLocked}
                onChange={(e) => handleCommuteYmdChange('end', 'd', e.target.value)}
                className={selCls}
                aria-label="출근 종료 일"
              >
                <option value="">일</option>
                {dayOpts.map((dd) => (
                  <option key={dd} value={dd} className="bg-slate-900">
                    {dd}일
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              type="button"
              role="checkbox"
              aria-checked={isCommuteEndNegotiable}
              onClick={() => {
                setIsCommuteEndNegotiable((v) => {
                  const next = !v;
                  if (next) {
                    setCommuteEndDate('');
                    setIsCommuteFullyNegotiable(false);
                  }
                  return next;
                });
              }}
              className="flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none bg-transparent border-0 p-0 m-0 appearance-none touch-manipulation min-w-[2.5rem]"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-all ${isCommuteEndNegotiable ? chkAccent : 'border-white/45'}`}
                aria-hidden
              >
                {isCommuteEndNegotiable ? <Check size={10} className="text-white" /> : null}
              </span>
              <span className="text-[9px] font-bold text-white/75 leading-none">협의</span>
            </button>
            <button
              type="button"
              disabled={endLocked}
              onClick={() => {
                if (endLocked) return;
                openCalendar('commuteEnd');
              }}
              className={`shrink-0 flex h-9 w-10 items-center justify-center rounded-lg border border-white/50 bg-black/40 text-white/90 transition-colors ${
                endLocked ? 'cursor-not-allowed opacity-40' : 'hover:bg-white/10 active:scale-[0.98]'
              }`}
              aria-label="출근 종료일 달력"
            >
              <Calendar size={18} className={isEmployerMode ? 'text-purple-300' : 'text-cyan-300'} />
            </button>
          </div>
        </div>
      );
    };

    const showCommuteDaysSummary =
      commuteStartDate && commuteEndDate && !isCommuteEndNegotiable && !isCommuteFullyNegotiable;

    if (isJobSeekerCommuteLabels) {
      return (
        <div className="space-y-3 w-full min-w-0">
          <label
            className={`text-xs font-bold flex items-center gap-2 ${isEmployerMode ? 'text-white/70' : 'text-white/70'}`}
          >
            <Calendar size={14} className={isEmployerMode ? 'text-purple-400' : 'text-cyan-400'} />
            {sectionCommuteTitle}
          </label>
          <div className={`rounded-xl border p-3 space-y-2 min-w-0 ${accentRing}`}>
            <p className="text-[10px] font-bold text-white/55">{commuteStartRowLabel}</p>
            {mkStartTriplet()}
            {commuteStartDate ? (
              <p className="text-xs font-bold tabular-nums text-cyan-200/95">
                {formatDateKoreanAfter(commuteStartDate)}
              </p>
            ) : null}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3 w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            className={`text-xs font-bold flex items-center gap-2 ${isEmployerMode ? 'text-white/70' : 'text-white/70'}`}
          >
            <Calendar size={14} className={isEmployerMode ? 'text-purple-400' : 'text-cyan-400'} />
            {sectionCommuteTitle}
          </label>
        </div>
        <button
          type="button"
          role="checkbox"
          aria-checked={isCommuteFullyNegotiable}
          onClick={() => {
            setIsCommuteFullyNegotiable((v) => {
              const next = !v;
              if (next) {
                setCommuteStartDate('');
                setCommuteEndDate('');
                setIsCommuteEndNegotiable(false);
              }
              return next;
            });
          }}
          className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-white/45 bg-white/[0.04] px-3 py-2 text-left touch-manipulation"
        >
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${isCommuteFullyNegotiable ? chkAccent : 'border-white/45'}`}
            aria-hidden
          >
            {isCommuteFullyNegotiable ? <Check size={10} className="text-white" /> : null}
          </span>
          <span className="text-[11px] font-bold leading-snug text-white/85">
            {commuteFullNegotiateText}
          </span>
        </button>
        <div className={`rounded-xl border p-3 space-y-2 min-w-0 ${accentRing}`}>
          <p className="text-[10px] font-bold text-white/55">{commuteStartRowLabel}</p>
          {mkStartTriplet()}
        </div>
        <div className={`rounded-xl border p-3 space-y-2 min-w-0 ${accentRing}`}>
          <p className="text-[10px] font-bold text-white/55">출근 종료일</p>
          <p className="text-[9px] text-white/40 -mt-0.5">종료일(또는 달력) 또는 아래 협의 중 하나를 선택하세요.</p>
          {mkEndTriplet()}
        </div>
        <p className="text-[9px] text-white/35">{commuteFooterHint}</p>
        {showCommuteDaysSummary ? (
          <div
            className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-md border px-2 py-1.5 ${accentRing}`}
          >
            <span className={`text-[10px] font-black tabular-nums ${isEmployerMode ? 'text-purple-200' : 'text-cyan-200'}`}>
              출근 기간 <span className={accentText}>{calcDays(commuteStartDate, commuteEndDate)}</span>일
            </span>
            <span className="text-[8px] text-white/40">(시작·종료일 포함)</span>
          </div>
        ) : null}
      </div>
    );
  };

    const renderRecruitEmployerSchedule = () => {
    const chkAccent = REG_CHK_ON;
    const startLocked = isCommuteFullyNegotiable;
    const iso = commuteStartDate;
    const { y, m, d } = commuteParseIso(iso);
    const yNum = parseInt(y, 10) || new Date().getFullYear();
    const mNum = parseInt(m, 10) || 1;
    const dim = y ? commuteDaysInMonth(yNum, mNum) : 31;
    const dayOpts = Array.from({ length: dim }, (_, i) => String(i + 1));
    const selStartCls = `${commuteYmdSelectCls} ${startLocked ? 'opacity-50 cursor-not-allowed' : ''}`;

    const mkStartTriplet = () => (
      <div className="flex flex-wrap items-end gap-2 min-w-0 w-full">
        <div className="relative rounded-lg min-w-0 flex-1">
          {startLocked ? (
            <div
              className="absolute inset-0 z-[2] rounded-lg pointer-events-auto cursor-not-allowed border border-white/40 bg-slate-950/55"
              aria-hidden
            />
          ) : null}
          <div className={`relative z-[1] flex flex-wrap items-center gap-1.5 min-w-0 ${startLocked ? 'pointer-events-none' : ''}`}>
            <select
              value={y}
              disabled={startLocked}
              onChange={(e) => handleCommuteYmdChange('start', 'y', e.target.value)}
              className={selStartCls}
              aria-label="출근가능일자 연"
            >
              <option value="">년</option>
              {commuteYearOptions.map((yy) => (
                <option key={yy} value={yy} className="bg-slate-900">
                  {yy}년
                </option>
              ))}
            </select>
            <select
              value={m}
              disabled={startLocked}
              onChange={(e) => handleCommuteYmdChange('start', 'm', e.target.value)}
              className={selStartCls}
              aria-label="출근가능일자 월"
            >
              <option value="">월</option>
              {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((mm) => (
                <option key={mm} value={mm} className="bg-slate-900">
                  {mm}월
                </option>
              ))}
            </select>
            <select
              value={d}
              disabled={startLocked}
              onChange={(e) => handleCommuteYmdChange('start', 'd', e.target.value)}
              className={selStartCls}
              aria-label="출근가능일자 일"
            >
              <option value="">일</option>
              {dayOpts.map((dd) => (
                <option key={dd} value={dd} className="bg-slate-900">
                  {dd}일
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="button"
          disabled={startLocked}
          onClick={() => {
            if (startLocked) return;
            openCalendar('commuteStart');
          }}
          className={`shrink-0 flex h-10 w-11 items-center justify-center rounded-lg border border-white/50 bg-black/45 text-white/90 transition-colors ${
            startLocked ? 'cursor-not-allowed opacity-40' : 'hover:bg-white/10 active:scale-[0.98]'
          }`}
          aria-label="출근가능일자 달력"
        >
          <Calendar size={18} />
        </button>
      </div>
    );

    return (
      <>
        <div className={`${regSectionCls} space-y-3 ${interviewLockedByCommute ? 'opacity-45 pointer-events-none' : ''}`}>
          <div className="flex items-center gap-2 border-b border-white/40 pb-3">
            <Calendar size={16} className="text-white/55 shrink-0" />
            <span className={REG_SECTION_TITLE}>면접일자</span>
            {interviewLockedByCommute ? (
              <span className="ml-auto text-[10px] font-medium text-white/45">출근 협의·일자 입력 중</span>
            ) : null}
          </div>
          <div className={`${regInsetCls} min-w-0`}>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className={REG_LABEL}>채용형태</p>
              <button
                type="button"
                role="checkbox"
                aria-checked={isInterviewHireAfter}
                onClick={() => setIsInterviewHireAfter((v) => !v)}
                className="flex items-center gap-1.5 select-none"
              >
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isInterviewHireAfter ? chkAccent : 'border-white/45'}`}
                >
                  {isInterviewHireAfter ? <Check size={10} className="text-white" /> : null}
                </span>
                <span className="text-xs font-bold text-white/80">면접후채용</span>
              </button>
            </div>
          </div>
          <div className={REG_DATE_ROW}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => openCalendar('interviewStart')}
              onKeyDown={(e) => e.key === 'Enter' && openCalendar('interviewStart')}
              className={REG_DATE_FIELD}
            >
              <Calendar size={16} className="text-white/50 shrink-0 relative z-[1]" />
              <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>
                {formatDateKorean(interviewStartDate) || '시작일'}
              </span>
            </div>
            <span className="text-white/40 text-xs font-medium shrink-0">~</span>
            <div
              role="button"
              tabIndex={0}
              onClick={() => openCalendar('interviewEnd')}
              onKeyDown={(e) => e.key === 'Enter' && openCalendar('interviewEnd')}
              className={REG_DATE_FIELD}
            >
              <Calendar size={16} className="text-white/50 shrink-0 relative z-[1]" />
              <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>
                {formatDateKorean(interviewEndDate) || '종료일'}
              </span>
            </div>
          </div>
          <div className={`${regInsetCls} min-w-0`}>
            <p className={REG_LABEL}>면접시간</p>
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/25 p-1.5 rounded-xl border border-white/40">
                <button
                  type="button"
                  onClick={() => setInterviewStartAmPm((prev) => (prev === '오전' ? '오후' : '오전'))}
                  className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5"
                >
                  {interviewStartAmPm}
                </button>
                <select
                  value={interviewStartHour}
                  onChange={(e) => setInterviewStartHour(e.target.value)}
                  className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none"
                >
                  {hours.map((h) => (
                    <option key={`ri-sh-${h}`} value={h} className="bg-slate-900">
                      {h}시
                    </option>
                  ))}
                </select>
                <select
                  value={interviewStartMinute}
                  onChange={(e) => setInterviewStartMinute(e.target.value)}
                  className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none"
                >
                  {minutes.map((m) => (
                    <option key={`ri-sm-${m}`} value={m} className="bg-slate-900">
                      {m}분
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-white/40 text-xs font-medium shrink-0">~</span>
              <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/25 p-1.5 rounded-xl border border-white/40">
                <button
                  type="button"
                  onClick={() => setInterviewEndAmPm((prev) => (prev === '오전' ? '오후' : '오전'))}
                  className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5"
                >
                  {interviewEndAmPm}
                </button>
                <select
                  value={interviewEndHour}
                  onChange={(e) => setInterviewEndHour(e.target.value)}
                  className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none"
                >
                  {hours.map((h) => (
                    <option key={`ri-eh-${h}`} value={h} className="bg-slate-900">
                      {h}시
                    </option>
                  ))}
                </select>
                <select
                  value={interviewEndMinute}
                  onChange={(e) => setInterviewEndMinute(e.target.value)}
                  className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none"
                >
                  {minutes.map((m) => (
                    <option key={`ri-em-${m}`} value={m} className="bg-slate-900">
                      {m}분
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          {interviewStartDate && interviewEndDate ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-white/45 bg-black/30 px-2 py-1.5 w-full min-w-0">
              <span className="text-[10px] font-bold tabular-nums text-white/70">
                면접 기간 <span className="text-white/90">{calcDays(interviewStartDate, interviewEndDate)}</span>일
              </span>
            </div>
          ) : null}
        </div>

        <div className={`${regSectionCls} space-y-4`}>
          <div className="flex items-center gap-2 border-b border-white/40 pb-3">
            <Calendar size={16} className="text-white/55 shrink-0" />
            <span className={REG_SECTION_TITLE}>출근일자</span>
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={isCommuteFullyNegotiable}
            onClick={() => {
              setIsCommuteFullyNegotiable((v) => {
                const next = !v;
                if (next) {
                  setCommuteStartDate('');
                  setCommuteEndDate('');
                  setIsCommuteEndNegotiable(false);
                  clearRecruitInterviewSchedule();
                }
                return next;
              });
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg border border-white/45 bg-black/30 px-3.5 py-2.5 text-left touch-manipulation`}
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${isCommuteFullyNegotiable ? chkAccent : 'border-white/50'}`}
              aria-hidden
            >
              {isCommuteFullyNegotiable ? <Check size={10} className="text-white" /> : null}
            </span>
            <span className="text-xs font-bold text-white/80">협의</span>
            <span className="text-[10px] text-white/45 ml-auto">체크 시 면접일자 입력 불가</span>
          </button>

          <div className={`${regInsetCls} ${commuteLockedByInterview ? 'opacity-40 pointer-events-none' : ''}`}>
            <p className={REG_LABEL}>출근가능일자</p>
            {mkStartTriplet()}
          </div>

          <div className={regInsetCls}>
            <RegisterAddressBlock
              sectionTitle="면접·주소"
              zonecode={recruitWorkZonecode}
              road={recruitWorkRoad}
              detail={recruitWorkDetail}
              onDetailChange={setRecruitWorkDetail}
              onSearch={() => setRecruitWorkAddressSearchOpen(true)}
              layout="recruit"
              compactSearch
              required
              roadPlaceholder="주소 검색으로 도로명 주소 선택"
              detailPlaceholder="상세 주소 (동·호수·건물명 등)"
            />
          </div>
        </div>
      </>
    );
  };

  // [New] 유효성 검사 로직 (실시간)
  const isFormValid = useMemo(() => {
      if (isEmployerMode) {
          // [부동산] 부동산 전용 유효성: 사업자명·주소는 myInfo, 나머지는 선택
          if (isClosureProductPage) {
              const hasBusinessName = !!(myInfo && ((myInfo as any).storeName || (myInfo as any).businessName || myInfo.name));
              const listingPayload = formatClosureAuctionAddressForPayload(
                  closureDestinationZonecode,
                  closureDestinationRoad,
                  closureDestinationDetail,
              );
              const myAddr = String(myInfo?.address || '')
                  .replace(/\s*\(내\s*위치\)\s*/gi, '')
                  .trim();
              const cleanedListing =
                  listingPayload.trim() ||
                  closureDestinationGeocodeLine ||
                  myAddr;
              const hasAddress = cleanedListing.length > 0;
              const hasMainPhoto = !!(storeMainPhoto || (myInfo?.images as any)?.storePhoto || myInfo?.image);
              const hasTitle = closureProductTitle.trim().length > 0;
              const hasPrice = Number(String(closureProductPrice || '').replace(/\D/g, '')) > 0;
              const hasDescription = closureProductDesc.trim().length > 0;
              const isAdOk =
                  !!(adStartDate && adEndDate) &&
                  calcDays(adStartDate, adEndDate) <= maxListingDays;
              return hasBusinessName && hasAddress && hasMainPhoto && hasTitle && hasPrice && hasDescription && isAdOk;
          }
          if (isStoreTransferPage) {
              const hasBusinessName = !!(myInfo && ((myInfo as any).storeName || (myInfo as any).businessName || myInfo.name));
              const hasAddress = !!(myInfo?.address?.trim());
              const hasMainPhoto = !!(storeMainPhoto || (myInfo?.images as any)?.storePhoto || myInfo?.image);
              const hasGasType = !!storeGasType;
              const hasArea = Number(String(storeAreaM2 || '').replace(/[^\d.]/g, '')) > 0 && Number(String(storeAreaPyeong || '').replace(/[^\d.]/g, '')) > 0;
              const hasContractType = !!storeContractType;
              const hasContractAmounts =
                  storeContractType === '매매'
                      ? Number(String(storeSaleAmount || '').replace(/\D/g, '')) > 0
                      : storeContractType === '전세'
                          ? Number(String(storeJeonseDeposit || '').replace(/\D/g, '')) > 0
                          : (
                              Number(String(storeDeposit || '').replace(/\D/g, '')) > 0 &&
                              Number(String(storeMonthlyRent || '').replace(/\D/g, '')) > 0
                            );
              const hasDescription = storeDeliveryNote.trim().length > 0;
              const isAdOk =
                  !!(adStartDate && adEndDate) &&
                  calcDays(adStartDate, adEndDate) <= maxListingDays;
              return hasBusinessName && hasAddress && hasMainPhoto && hasGasType && hasArea && hasContractType && hasContractAmounts && hasDescription && isAdOk;
          }

                    const isPeriodValid =
              isPeriodAlways ||
              isPeriodNegotiable ||
              periodDuration !== 'none' ||
              isLongTerm ||
              (!!startDate && !!endDate && startDate >= todayIso && endDate >= todayIso);
          const isAdPeriodValid =
              !!(adStartDate && adEndDate) && calcDays(adStartDate, adEndDate) <= adPeriodMaxDays;
          const isPayValid = isAlbaPage
            ? (payMethod === '협의' || (amount && amount.length > 0))
            : (pageTitle === '구인'
                ? (recruitPayType === '협의' || (amount && amount.length > 0))
                : (isPayNegotiable || (amount && amount.length > 0)));
          const isMessageValid = message.trim().length > 0;
          const recruitAddressLine = formatClosureAuctionAddressForPayload(
            recruitWorkZonecode,
            recruitWorkRoad,
            recruitWorkDetail,
          ).trim();
          const isWorkPlaceValid = isRecruitRegisterPage
            ? recruitWorkRoad.trim().length > 0 || recruitAddressLine.length > 0
            : workPlace.trim().length > 0;
          const commuteEndOk =
              (!!commuteEndDate && commuteEndDate >= todayIso) || isCommuteEndNegotiable;
          const commuteEmployerOk = isRecruitRegisterPage
            ? !showCommuteYmdEmployer ||
              hasInterviewInput ||
              isCommuteFullyNegotiable ||
              (!!commuteStartDate && commuteStartDate >= todayIso)
            : !showCommuteYmdEmployer ||
              hasInterviewInput ||
              isCommuteFullyNegotiable ||
              (!!commuteStartDate && commuteStartDate >= todayIso && commuteEndOk);
          const interviewRangeFilled = !!interviewStartDate && !!interviewEndDate;
          const interviewEmployerOk =
              !showCommuteYmdEmployer ||
              !hasInterviewInput ||
              (interviewRangeFilled &&
                  interviewStartDate >= todayIso &&
                  interviewEndDate >= todayIso &&
                  interviewEndDate >= interviewStartDate);
          const isCommuteInterviewExclusive = !showCommuteYmdEmployer || !(hasCommuteInput && hasInterviewInput);

          return (
              isPeriodValid &&
              isAdPeriodValid &&
              isPayValid &&
              isMessageValid &&
              isWorkPlaceValid &&
              commuteEmployerOk &&
              interviewEmployerOk &&
              isCommuteInterviewExclusive
          );
      } else {
          // 구직(Worker) 유효성 검사
          const isPayValid = isPayNegotiable || (amount && amount.length > 0);
          const isMessageValid = message.trim().length > 0;
          
          let isSkillValid = true;
          if (!isDailyPage && !isAlbaPage && skillLevel === '경력자') {
              isSkillValid = (!!careerYear || !!careerMonth);
          }
          const isAdPeriodValid =
              !!(adStartDate && adEndDate) && calcDays(adStartDate, adEndDate) <= adPeriodMaxDays;
          const commuteEndOkWorker =
              (!!commuteEndDate && commuteEndDate >= todayIso) || isCommuteEndNegotiable;
          const commuteWorkerOk =
              !showCommuteYmdWorker ||
              (isJobSearchPage
                ? isCommuteImmediate || isCommuteFullyNegotiable
                : isCommuteFullyNegotiable ||
                  (!!commuteStartDate && commuteStartDate >= todayIso && commuteEndOkWorker));

          return isPayValid && isMessageValid && isSkillValid && isAdPeriodValid && commuteWorkerOk;
      }
  }, [
      isEmployerMode,
      isStoreTransferPage, isClosureProductPage,
      myInfo, storeMainPhoto, storeDeliveryNote, storeGasType, storeAreaM2, storeAreaPyeong, storeContractType, storeSaleAmount, storeManagementFee, storeJeonseDeposit, storeKeyMoney, storeDeposit, storeMonthlyRent,
      closureProductTitle,
      closureProductPrice,
      closureProductDesc,
      closureDestinationZonecode,
      closureDestinationRoad,
      closureDestinationDetail,
      closureDestinationGeocodeLine,
      isPeriodAlways, isPeriodNegotiable, periodDuration, isLongTerm, startDate, endDate,
      adStartDate, adEndDate, maxListingDays, adPeriodMaxDays,
      isPayNegotiable, amount, recruitPayType, pageTitle,
      message, workPlace, recruitWorkZonecode, recruitWorkRoad, recruitWorkDetail, isRecruitRegisterPage,
      isDailyPage,
      isAlbaPage,
      skillLevel, careerYear, careerMonth,
      showCommuteYmdWorker,
      showCommuteYmdEmployer,
      hasCommuteInput,
      hasInterviewInput,
      isCommuteEndNegotiable,
      isCommuteFullyNegotiable,
      isCommuteImmediate,
      commuteStartDate,
      commuteEndDate,
      interviewStartDate,
      interviewEndDate,
      todayIso,
  ]);

  if (!isOpen) return null;

  const handleBenefitChange = (type: 'insurance' | 'severance' | 'none') => {
      // [수정] 일당 페이지에서 개인회원(Worker)은 변경 불가 (최고관리자 제외)
      if (isDailyPage && isWorker && !superAdmin) return;

      if (type === 'none') {
          setIsNoneBenefit(true);
          setHasInsurance(false);
          setHasSeverance(false);
      } else {
          setIsNoneBenefit(false);
          if (type === 'insurance') setHasInsurance(!hasInsurance);
          if (type === 'severance') setHasSeverance(!hasSeverance);
      }
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const maxDigits =
        isRecruitPage && recruitPayType === '연봉'
          ? 11
          : isRecruitPage && recruitPayType === '월급'
            ? 9
            : 7;
      const rawValue = e.target.value.replace(/[^0-9]/g, '').slice(0, maxDigits);
      if (!rawValue) {
          setAmount('');
          return;
      }
      const formattedValue = Number(rawValue).toLocaleString();
      setAmount(formattedValue);
  };

  const handleHolidayClick = (opt: string) => {
      if (opt === '협의') {
          setEmployerHoliday(['협의']);
      } else {
          setEmployerHoliday(prev => {
              const withoutNegotiable = prev.filter(p => p !== '협의');
              if (withoutNegotiable.includes(opt)) {
                  return withoutNegotiable.filter(p => p !== opt);
              } else {
                  return [...withoutNegotiable, opt];
              }
          });
      }
  };

  // [수정] 3개월/6개월 토글 함수 (서로 배타적)
  const togglePeriodDuration = (option: '3months' | '6months') => {
      if (periodDuration === option) {
          setPeriodDuration('none');
      } else {
          setPeriodDuration(option);
      }
  };

  const chargeListingFeeIfNewPost = async (): Promise<boolean> => {
    if (getItemId(initialData)) return true;
        if (isRecruitMenuPageTitle(pageTitle)) return true;
    const resolved = await resolveListingChargeForNewPost(pageTitle);
    const fee = resolved.chargeFeeWon;
    if (!fee || fee <= 0) return true;
    const token = getStoredAccessToken();
    if (token?.startsWith('ilkkun-')) {
      try {
        const base = getApiBaseUrl().replace(/\/$/, '');
        const catLabel = resolved.categoryKey || pageTitleToListingCategoryKey(pageTitle) || pageTitle || '';
        const memoDetail = resolved.monthlyPassActive
          ? '월정액(등록·부가세 면제)'
          : `공급가 ${resolved.feeExVatWon.toLocaleString('ko-KR')}원+부가세(10%) ${resolved.chargeVatWon.toLocaleString('ko-KR')}원`;
        const r = await fetch(`${base}/users/me/wallet-spend`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            amountWon: fee,
            memo: `글 등록: ${catLabel} · ${memoDetail} · 합계 ${fee.toLocaleString('ko-KR')}원`,
          }),
        });
        const j = (await r.json().catch(() => ({}))) as { message?: string; pointBalanceWon?: number };
        if (!r.ok) {
          const msg =
            r.status === 401
              ? '로그인 세션이 만료되었습니다. 로그아웃 후 다시 로그인해 주세요.'
              : String(j.message || '포인트 차감에 실패했습니다.');
          showAppAlert(msg);
          return false;
        }
        if (typeof j.pointBalanceWon === 'number' && Number.isFinite(j.pointBalanceWon)) {
          savePointBalance(Math.max(0, Math.floor(j.pointBalanceWon)));
        }
        return true;
      } catch {
        showAppAlert('포인트 차감 중 오류가 발생했습니다. 네트워크를 확인해 주세요.');
        return false;
      }
    }
    const cur = loadPointBalance();
    if (cur < fee) {
      const detail = resolved.monthlyPassActive
        ? ''
        : ` (공급가 ${resolved.feeExVatWon.toLocaleString('ko-KR')}원 + 부가세 ${resolved.chargeVatWon.toLocaleString('ko-KR')}원)`;
      showAppAlert(
        `등록에 합계 ${fee.toLocaleString('ko-KR')}원${detail}이 필요합니다. (현재 ${cur.toLocaleString('ko-KR')}원)`,
      );
      return false;
    }
    savePointBalance(cur - fee);
    return true;
  };

  /** 등록 API 완료까지 모달 유지 — 성공 시에만 닫기(더블 제출·조기 실패 팝업 방지) */
  const finalizeRegister = async (payload: Record<string, unknown>) => {
    if (isSubmitting) {
      console.warn('[GujikRegisterModal] finalizeRegister skipped — already submitting');
      return;
    }
    setIsSubmitting(true);
    try {
      console.log('[GujikRegisterModal] register start', {
        pageTitle,
        id: getItemId(payload),
      });
      await Promise.resolve(onRegister(payload));
      console.log('[GujikRegisterModal] register completed');
      onRegisterSuccess?.();
      onClose();
    } catch (e) {
      if (shouldKeepRegisterModalOpen(e)) {
        /** REGISTER_PAYMENT_PENDING / validation abort 는 정상 제어 흐름 */
        return;
      }
      console.error('[GujikRegisterModal] register failed', e);
      onRegisterError?.(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!isFormValid || isSubmitting) return;




    const todayCommute = toISODate(new Date());
    if (isEmployerMode) {
      if (startDate && startDate < todayCommute) {
        showAppAlert('근무 기간은 오늘(당일) 이전으로 등록할 수 없습니다.');
        return;
      }
      if (endDate && endDate < todayCommute) {
        showAppAlert('근무 기간은 오늘(당일) 이전으로 등록할 수 없습니다.');
        return;
      }
    }
    if (!isCommuteFullyNegotiable && showCommuteYmdEmployer) {
      const commuteDateSubmitLabel = '출근 일자';
      if (commuteStartDate && commuteStartDate < todayCommute) {
        showAppAlert(`${commuteDateSubmitLabel}는 오늘(당일) 이전으로 등록할 수 없습니다.`);
        return;
      }
      if (!isCommuteEndNegotiable && commuteEndDate && commuteEndDate < todayCommute) {
        showAppAlert(`${commuteDateSubmitLabel}는 오늘(당일) 이전으로 등록할 수 없습니다.`);
        return;
      }
    }
    if (!isCommuteFullyNegotiable && showCommuteYmdWorker && !isJobSearchPage) {
      const commuteDateSubmitLabel = !isEmployerMode && isJobSearchPage ? '출근가능일자' : '출근 일자';
      if (commuteStartDate && commuteStartDate < todayCommute) {
        showAppAlert(`${commuteDateSubmitLabel}는 오늘(당일) 이전으로 등록할 수 없습니다.`);
        return;
      }
      if (!isCommuteEndNegotiable && commuteEndDate && commuteEndDate < todayCommute) {
        showAppAlert(`${commuteDateSubmitLabel}는 오늘(당일) 이전으로 등록할 수 없습니다.`);
        return;
      }
    }
    if (showCommuteYmdEmployer && hasCommuteInput && hasInterviewInput) {
      showAppAlert('출근 일자와 면접 일자는 동시에 입력할 수 없습니다.');
      return;
    }

    if (isEmployerMode && isRecruitRegisterPage) {
      const recruitAddrLine = formatClosureAuctionAddressForPayload(
        recruitWorkZonecode,
        recruitWorkRoad,
        recruitWorkDetail,
      ).trim();
      if (!recruitWorkRoad.trim() && !recruitAddrLine) {
        showAppAlert('주소를 다시 선택해주세요.');
        return;
      }
    }

    let jobData: any = {
        id: getItemId(initialData),
        message,
        address: isEmployerMode
          ? isRecruitRegisterPage
            ? formatClosureAuctionAddressForPayload(
                recruitWorkZonecode,
                recruitWorkRoad,
                recruitWorkDetail,
              ).trim() || [recruitWorkRoad.trim(), recruitWorkDetail.trim()].filter(Boolean).join(' ')
            : workPlace
          : (myInfo?.address?.split('(')[0].trim() || '서울 강남구 역삼동 123-45'), // 개인은 가입주소 사용
        isLongTerm: isLongTerm,
        age: myInfo?.age || 30 // [추가] 나이 정보 전달
    };

    if (isEmployerMode) {
        // [부동산] 부동산 전용 데이터
        if (isClosureProductPage) {
            const todayStr = new Date().toISOString().split('T')[0];
            const endStr = (() => {
              const d = new Date();
              d.setDate(d.getDate() + maxListingDays - 1);
              return d.toISOString().split('T')[0];
            })();
            const mainImg = storeMainPhoto || (myInfo?.images as any)?.storePhoto || myInfo?.image;
            const listingAddr =
              formatClosureAuctionAddressForPayload(
                  closureDestinationZonecode,
                  closureDestinationRoad,
                  closureDestinationDetail,
              ).trim() ||
              closureDestinationGeocodeLine ||
              String(myInfo?.address || '').replace(/\s*\(내\s*위치\)\s*/gi, '').trim();
            const closureEditId = getItemId(initialData);
            const preserveCreated = closureEditId && (initialData as any)?.createdAt
                ? (initialData as any).createdAt
                : new Date().toISOString();
            const startDigits = String(closureProductPrice || '').replace(/\D/g, '');
            const prevCur = String((initialData as any)?.auctionCurrentPrice ?? '').replace(/\D/g, '');
            const auctionCurrentPrice =
              closureEditId && prevCur
                ? String(Math.max(Number(prevCur) || 0, Number(startDigits) || 0))
                : startDigits;
            jobData = {
                ...jobData,
                id: closureEditId || jobData.id,
                name: closureProductTitle.trim(),
                productName: closureProductTitle.trim(),
                sellerStoreName: String((myInfo as any)?.storeName || (myInfo as any)?.businessName || myInfo?.name || userName),
                sellerMemberNo: (myInfo as any)?.memberNo ?? myInfo?.id,
                sellerStorePhoto: (myInfo as any)?.images?.storePhoto || myInfo?.image || undefined,
                image: mainImg || jobData.image,
                address: listingAddr || jobData.address,
                category: '폐업제품',
                payType: '경매시작가',
                payAmount: startDigits,
                auctionInstantPrice: String(closureInstantPrice || '').replace(/\D/g, '') || undefined,
                message: closureProductDesc.trim().slice(0, 200),
                mainPhotoNote: '',
                createdAt: preserveCreated,
                recruitTotal: 1,
                recruitCurrent: 0,
                period: '협의',
                adStartDate: adStartDate || todayStr,
                adEndDate: adEndDate || endStr,
                storeMainPhoto: storeMainPhoto || undefined,
                ...(() => {
                  const pairs = [0, 1, 2, 3]
                    .map((i) => ({ p: storeExtraPhotos[i], n: storeExtraPhotoNotes[i] || '' }))
                    .filter((x) => Boolean(x.p));
                  return {
                    storeExtraPhotos: pairs.map((x) => x.p),
                    storeExtraPhotoNotes: pairs.map((x) => String(x.n).trim().slice(0, 100)),
                  };
                })(),
                isUrgent: isUrgent,
                auctionProductKind: closureAuctionProductKind,
                auctionCurrentPrice,
                auctionParticipantCount:
                  typeof (initialData as any)?.auctionParticipantCount === 'number'
                    ? (initialData as any).auctionParticipantCount
                    : 0,
            };
            {
              const aS = adStartDate || todayStr;
              const aE = adEndDate || endStr;
              if (calcDays(aS, aE) > maxListingDays) {
                showAppAlert(
                  maxListingDays <= 1
                    ? '상품경매는 시작일 포함 노출 일수 설정(관리모드)에 맞춰 등록 기간을 조정해 주세요. (기본: 당일 마감)'
                    : `상품경매 등록 기간은 시작일 포함 최대 ${maxListingDays}일까지 설정할 수 있습니다.`,
                );
                return;
              }
            }
            if (!(await chargeListingFeeIfNewPost())) return;
            await finalizeRegister(jobData);
            return;
        }
        if (isStoreTransferPage) {
            const todayStr = new Date().toISOString().split('T')[0];
            const endStr = (() => {
              const d = new Date();
              d.setDate(d.getDate() + maxListingDays - 1);
              return d.toISOString().split('T')[0];
            })();
            const mainImg = storeMainPhoto || (myInfo?.images as any)?.storePhoto || myInfo?.image;
            jobData = {
                ...jobData,
                name: String((myInfo as any)?.storeName || (myInfo as any)?.businessName || myInfo?.name || userName),
                image: mainImg || jobData.image,
                address: String(myInfo?.address || '').replace(/\s*\(내\s*위치\)\s*/gi, '').trim() || jobData.address,
                category:
                  isClosureAuctionSubPageTitle(String(pageTitle || ''))
                    ? '폐업제품'
                    : String(pageTitle) === '상점임대'
                      ? '상점임대'
                      : String(pageTitle) === '상가임대' || String(pageTitle) === '점포임대'
                        ? '상가임대'
                      : '부동산',
                recruitTotal: 1,
                recruitCurrent: 0,
                period: '협의',
                adStartDate: adStartDate || todayStr,
                adEndDate: adEndDate || endStr,
                storeMainPhoto: storeMainPhoto || undefined,
                storeContractType,
                storeLeaseType: storeContractType, // 하위 호환
                storeAreaM2,
                storeAreaPyeong,
                storeGasType,
                storeKeyMoney: storeKeyMoneyNegotiable ? '협의' : storeKeyMoney,
                storeKeyMoneyNegotiable,
                storeSaleAmount,
                storeManagementFee,
                storeJeonseDeposit,
                storeDeposit,
                storeMonthlyRent,
                storeExtraPhotos: storeExtraPhotos.filter(Boolean).slice(0, 5),
                storeDeliveryNote: storeDeliveryNote.trim().slice(0, 100) || undefined,
                storeExtraPhotoNotes: storeExtraPhotoNotes.map(v => String(v || '').trim().slice(0, 100)),
                isUrgent: isUrgent,
            };
            {
              const aS = adStartDate || todayStr;
              const aE = adEndDate || endStr;
              if (calcDays(aS, aE) > maxListingDays) {
                showAppAlert(`등록 기간은 시작일 포함 최대 ${maxListingDays}일까지 설정할 수 있습니다.`);
                return;
              }
            }
            if (!(await chargeListingFeeIfNewPost())) return;
            await finalizeRegister(jobData);
            return;
        }

        // [수정] 유효성 검사는 isFormValid가 처리하므로 여기서는 상세 데이터 조합만 수행
        if (calcDays(adStartDate, adEndDate) > maxListingDays) {
            showAppAlert(`등록 기간은 시작일 포함 최대 ${maxListingDays}일까지 설정할 수 있습니다.`);
            return;
        }
        
        // [수정] 기간 문자열 조합 로직
        const periodParts: string[] = [];
        
        // 날짜가 있으면 가장 먼저 추가 (활성화 상태일 때만)
        if (!isDateDisabled && startDate && endDate) {
            periodParts.push(`${startDate} ~ ${endDate}`);
        }
        
        if (isPeriodAlways) periodParts.push('상시모집');
        if (isPeriodNegotiable) periodParts.push('협의');
        
        if (periodDuration === '3months') periodParts.push('3개월이상');
        else if (periodDuration === '6months') periodParts.push('6개월이상');

        const periodResult = periodParts.join(', ');

        const fixedEmployerEmpType = isAlbaPage
          ? '아르바이트'
          : isDailyPage
            ? '일당'
            : isRecruitPage
              ? (employerEmpType === '계약직' ? '계약직' : employerEmpType === '임시직' ? '임시직' : '정규직')
              : (employerEmpType === '계약직' ? '계약직' : '정규직');
        const finalPayType = isDailyPage
          ? '일당'
          : isAlbaPage
            ? payMethod
            : (isRecruitPage ? recruitPayType : (isPayNegotiable ? '협의' : '월급'));

        const interviewTimeText = `${interviewStartAmPm} ${interviewStartHour}:${interviewStartMinute} ~ ${interviewEndAmPm} ${interviewEndHour}:${interviewEndMinute}`;
        const hasInterviewRange = showCommuteYmdEmployer && !!interviewStartDate && !!interviewEndDate;
        jobData = {
            ...jobData,
            category: employerCategory,
            nationality,
            insurance: hasInsurance,
            severance: hasSeverance,
            recruitTotal,
            recruitCurrent: 0,
            period: periodResult,
            adStartDate, 
            adEndDate,   
            workTime: isTimeNegotiable ? '시간 협의' : `${startAmPm} ${startHour}:${startMinute} ~ ${endAmPm} ${endHour}:${endMinute}`,
            holiday: employerHoliday.length > 0 ? employerHoliday.join(', ') : '협의',
            isUrgent,
            employmentType: fixedEmployerEmpType,
            payType: finalPayType,
            payAmount: isDailyPage
              ? amount
              : isAlbaPage
                ? (payMethod === '협의' ? '협의' : amount)
                : (isRecruitPage ? (recruitPayType === '협의' ? '협의' : amount) : (isPayNegotiable ? '협의' : amount)),
            commuteNegotiable: showCommuteYmdEmployer
                ? isCommuteFullyNegotiable || isCommuteEndNegotiable
                : undefined,
            commuteStartDate:
                showCommuteYmdEmployer && !isCommuteFullyNegotiable && commuteStartDate
                    ? commuteStartDate
                    : undefined,
            commuteEndDate:
                showCommuteYmdEmployer &&
                !isCommuteFullyNegotiable &&
                !isCommuteEndNegotiable &&
                commuteEndDate
                    ? commuteEndDate
                    : undefined,
            interviewStartDate:
                showCommuteYmdEmployer && interviewStartDate && interviewEndDate
                    ? interviewStartDate
                    : undefined,
            interviewEndDate:
                showCommuteYmdEmployer && interviewStartDate && interviewEndDate
                    ? interviewEndDate
                    : undefined,
            interviewTime:
                showCommuteYmdEmployer && hasInterviewRange
                    ? interviewTimeText
                    : undefined,
            interviewHireAfter:
                showCommuteYmdEmployer
                    ? isInterviewHireAfter
                    : undefined,
            postingScheduleType:
                showCommuteYmdEmployer
                    ? (hasInterviewRange ? 'interview' : 'commute')
                    : undefined,
            ...(isRecruitRegisterPage
                ? {
                      recruitWorkZonecode: recruitWorkZonecode.trim() || undefined,
                      recruitWorkRoad: normalizeRegisterAddressPayload({
                        zonecode: recruitWorkZonecode,
                        road: recruitWorkRoad,
                      }).road || undefined,
                      recruitWorkDetail: recruitWorkDetail.trim() || undefined,
                  }
                : {}),
        };
        const employerMainImg = String(
            storeMainPhoto || (myInfo?.images as any)?.storePhoto || '',
        ).trim();
        if (employerMainImg) {
            const resolved = resolveBackendMediaUrl(employerMainImg) || employerMainImg;
            jobData = {
                ...jobData,
                image: resolved,
                storeMainPhoto: storeMainPhoto || (myInfo?.images as any)?.storePhoto || undefined,
            };
        }
    } else {
        // --- Worker Data ---
        let skillStr = skillLevel as string;
        if (skillLevel === '경력자') {
             skillStr = `경력 ${careerYear ? careerYear + '년 ' : ''}${careerMonth ? careerMonth + '개월' : ''}`;
        }

        const fixedWorkerEmpType = isAlbaPage
          ? '아르바이트'
          : isDailyPage
            ? '일당'
            : workerEmpType === '계약직'
              ? '계약직'
              : '정규직';

        const todayStrW = new Date().toISOString().split('T')[0];
        const defaultEndW = (() => {
          const d = new Date();
          d.setDate(d.getDate() + maxListingDays - 1);
          return d.toISOString().split('T')[0];
        })();
        const wAdStart = adStartDate || todayStrW;
        const wAdEnd = adEndDate || defaultEndW;
        if (calcDays(wAdStart, wAdEnd) > maxListingDays) {
          showAppAlert(`등록 기간은 시작일 포함 최대 ${maxListingDays}일까지 설정할 수 있습니다.`);
          return;
        }

        const workerProofImg = String(
          (myInfo?.images as any)?.profile || myInfo?.image || '',
        ).trim();
        jobData = {
            ...jobData,
            category: selectedCategory,
            employmentType: isJobSearchPage ? null : fixedWorkerEmpType,
            commuteImmediate:
              showCommuteYmdWorker && isJobSearchPage && isCommuteImmediate ? true : undefined,
            commuteNegotiable: showCommuteYmdWorker
              ? isJobSearchPage
                ? isCommuteFullyNegotiable
                : isCommuteFullyNegotiable || isCommuteEndNegotiable
              : undefined,
            commuteStartDate:
              showCommuteYmdWorker && isJobSearchPage && isCommuteImmediate
                ? todayStrW
                : showCommuteYmdWorker && !isJobSearchPage && !isCommuteFullyNegotiable && commuteStartDate
                  ? commuteStartDate
                  : undefined,
            commuteEndDate:
              showCommuteYmdWorker && isJobSearchPage && isCommuteImmediate
                ? todayStrW
                : showCommuteYmdWorker &&
                    !isJobSearchPage &&
                    !isCommuteFullyNegotiable &&
                    !isCommuteEndNegotiable &&
                    commuteEndDate
                  ? commuteEndDate
                  : undefined,
            period: workerPeriod,
            skill: isDailyPage || isAlbaPage ? undefined : skillStr,
            workTime: workerTime, // 선택한 근무시간 (회사규정, 협의)
            holiday: isJobSearchPage ? workerHoliday : '협의',
            payType: isDailyPage ? '희망일당' : (isAlbaPage ? '희망시급' : (isPayNegotiable ? '협의' : '희망월급')),
            payAmount:
              isDailyPage || isAlbaPage
                ? isPayNegotiable
                  ? '협의'
                  : amount
                : isPayNegotiable
                  ? (amount && String(amount).replace(/,/g, '').trim() ? amount : '협의')
                  : amount,
            nationality: nationality === '외국인' ? '외국인' : '내국인',
            insurance: hasInsurance,
            severance: hasSeverance,
            recruitCurrent: 0,
            /** 구직 등록: 모집인원 1명만 */
            recruitTotal: 1,
            adStartDate: wAdStart,
            adEndDate: wAdEnd,
            ...(workerProofImg
              ? { image: resolveBackendMediaUrl(workerProofImg) }
              : {}),
            ...(() => {
              const mid = String((myInfo as any)?.memberNo || myInfo?.id || '').trim();
              return mid ? { memberNo: mid, authorMemberNo: mid } : {};
            })(),
            ...(() => {
              const r =
                typeof myInfo?.rating === 'number' && Number.isFinite(myInfo.rating)
                  ? myInfo.rating
                  : (() => {
                      const a = (myInfo as any)?.averageRating;
                      if (typeof a === 'number' && Number.isFinite(a)) return a;
                      if (a != null && String(a).trim()) {
                        const n = Number.parseFloat(String(a).trim());
                        return Number.isFinite(n) ? Math.round(n * 10) / 10 : undefined;
                      }
                      return undefined;
                    })();
              return r != null && Number.isFinite(r) ? { rating: r } : {};
            })(),
            ...(() => {
              const a =
                typeof myInfo?.age === 'number' && Number.isFinite(myInfo.age)
                  ? Math.floor(myInfo.age)
                  : undefined;
              if (a != null) return { age: a };
              const lid = String(readCurrentLoginId() || '').trim();
              if (!lid || userRole !== UserRole.WORKER) return {};
              const p = loadMemberProfile(lid);
              if (!p) return {};
              if (p.age != null && String(p.age).trim() !== '') {
                const n = typeof p.age === 'number' ? p.age : Number.parseInt(String(p.age), 10);
                if (Number.isFinite(n)) return { age: n };
              }
              return {};
            })(),
        };
    }

    if (!(await chargeListingFeeIfNewPost())) return;
    await finalizeRegister(jobData);
  };

  const handleDeleteWrapper = () => {
    if (!initialData) return;
    const idToDelete = getItemId(initialData);
    if (idToDelete === undefined || idToDelete === null) {
        showAppAlert("삭제할 항목 정보를 찾을 수 없습니다.");
        return;
    }
    if (onDelete) onDelete(idToDelete);
  };

  const hours = HOUR_OPTIONS;
  const minutes = MINUTE_OPTIONS;

  /**
   * 포털 대상은 #ilkkun-portal-root (앱 셸 높이 = visualViewport / 시뮬레이터 본 화면).
   * document.body + fixed + 100dvh 는 브라우저 전체 기준이라 폰 프레임보다 과대·하단 잘림·가짜 하단바 유발.
   */
  const modalUi = (
    <div
      /**
       * Android WebView 에서 backdrop-blur 는 매우 무거워(폼 입력마다 전체 블러 재계산) 등록 폼 랙 주범.
       * 풀 화면 모달에서는 시각적 효과가 거의 안 보이므로 *제거*. fadeIn 도 가벼운 opacity 로 대체.
       */
      className="absolute inset-0 z-[100] flex min-h-0 max-h-full overscroll-none bg-black/95 register-modal-overlay-enter"
      style={{ colorScheme: 'dark', height: '100%', minHeight: '100%' }}
      role="dialog"
      aria-modal="true"
    >
        <div
          className="relative flex h-full min-h-0 w-full min-w-0 max-h-full max-w-full flex-col overflow-hidden bg-slate-900"
          style={{ height: '100%', minHeight: 0 }}
        >
        
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.12] bg-gradient-to-b from-[#0f172a] via-slate-900 to-slate-900/98 px-4 pb-3 pt-10 shadow-[0_6px_28px_rgba(0,0,0,0.45)] sm:px-6">
          <div className="flex flex-col min-w-0">
            <h2 className="ilkkun-brand-gugi text-base font-bold text-white flex items-center gap-2 tracking-tight">
              {isEmployerMode ? <Briefcase size={16} className="text-purple-400" /> : <User size={16} className="text-cyan-400" />}
              {isEmployerMode 
                ? (isEditing 
                    ? ((isStoreTransferPage || isClosureProductPage) ? `${storeLikeRegisterLabel} 수정` : (isDailyPage ? '일당구인 수정' : (isAlbaPage ? '아르바이트구인 수정' : '구인 등록 수정'))) 
                    : ((isStoreTransferPage || isClosureProductPage) ? `${storeLikeRegisterLabel} 등록` : (isDailyPage ? '일당구인' : (isAlbaPage ? '아르바이트구인' : '구인 등록')))) 
                : (isEditing
                    ? (isDailyPage ? '일당구직 수정' : isAlbaPage ? '아르바이트구직 수정' : '구직수정')
                    : (isDailyPage ? '일당구직' : isAlbaPage ? '아르바이트구직' : '구직등록'))}
            </h2>
            <p className="text-[10px] text-white/40 mt-0.5 uppercase tracking-widest">
              {isEmployerMode 
                ? ((isStoreTransferPage || isClosureProductPage) ? (isClosureProductPage ? 'Product Auction Registration' : (pageTitle === '상점임대' || pageTitle === '상가임대' || pageTitle === '점포임대') ? 'Store Lease Registration' : 'Store Transfer Registration') : (isAlbaPage ? 'Alba Job Posting' : 'Employer Job Posting')) 
                : 'Gujik Registration'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="group relative rounded-2xl border border-white/15 bg-gradient-to-b from-white/10 to-white/[0.03] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_16px_rgba(0,0,0,0.25)] transition-all hover:border-white/30 active:scale-95"
            aria-label="닫기"
          >
            <X size={16} className="text-white/55 transition-colors group-hover:text-white/90" />
          </button>
        </div>

        {/* flex-1 + min-h-0: 부모 높이 안에서만 스크롤되도록(내용이 늘어도 하단이 뷰포트 밖으로 밀리지 않음) */}
        <div
          ref={modalBodyScrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain [touch-action:pan-y] py-5 scrollbar-hide min-w-0 ${REG_FORM_BODY}`}
        >
          {!registerShellReady ? (
            <div className="flex min-h-[14rem] flex-1 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" aria-label="등록 화면 준비 중" />
            </div>
          ) : (
          <>
          {/* 로그인된 회원 정보 상단 표시 (부동산, 점포임대, 구직) */}
          {myInfo && (isStoreTransferPage || isClosureProductPage || isJobSearchPage) ? (
            <>
              <div className="w-full rounded-2xl border border-purple-500/30 bg-gradient-to-b from-purple-900/20 to-slate-900/80 overflow-hidden shadow-[0_0_20px_rgba(168,85,247,0.1)]">
                  <div className="px-4 py-3 border-b border-white/40 flex items-center gap-2">
                      <div className="w-1 h-4 rounded-full bg-purple-400/80" />
                      <span className="text-sm font-bold text-amber-200 tracking-wide">
                        로그인 된 {isWorker ? '개인회원' : '기업회원'} 정보
                      </span>
                  </div>
                  <div className="p-4 flex gap-4 items-start">
                      <div className={`flex ${RECRUIT_REGISTER_MEMBER_PHOTO_COL} flex-col items-stretch gap-1.5`}>
                        <div className={`${RECRUIT_REGISTER_MEMBER_PHOTO_BOX} rounded-2xl bg-slate-900/80 border border-white/45 overflow-hidden flex items-center justify-center`}>
                          {(isWorker ? (myInfo.images as any)?.profile || myInfo.image : (myInfo.images as any)?.storePhoto) ? (
                            <img
                              src={isWorker ? ((myInfo.images as any)?.profile || myInfo.image) : (myInfo.images as any)?.storePhoto}
                              alt=""
                              className="ilk-sharp-media w-full h-full object-cover"
                            />
                          ) : (
                            (isWorker ? <User size={24} className="text-white/30" /> : <Briefcase size={24} className="text-white/30" />)
                          )}
                        </div>
                        <RegisterMemberPhotoRating rating={myInfo.rating} />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                          <div>
                              <p className="text-sm text-amber-200/90 font-medium mb-0.5">{isWorker ? '성명' : '상호명'}</p>
                              <p className="text-amber-50 font-bold text-sm break-words leading-snug">
                                {isWorker
                                  ? String(myInfo.name || '-')
                                  : String((myInfo as any).storeName || (myInfo as any).businessName || myInfo.name)}
                              </p>
                          </div>
                          <div>
                              <p className="text-sm text-amber-200/90 font-medium mb-0.5">{isWorker ? '개인회원번호' : '기업회원번호'}</p>
                              <p className="text-amber-300/95 font-mono text-sm break-all">
                                {formatMemberNo((myInfo as any).memberNo || myInfo.id, isWorker ? 'personal' : 'company')}
                              </p>
                          </div>
                          <div>
                              <p className="text-sm text-amber-200/90 font-medium mb-0.5">주소</p>
                              <p className="text-amber-50/90 text-sm break-words leading-snug">{String(myInfo.address || '').replace(/\s*\(내\s*위치\)\s*/gi, '').trim() || myInfo.address || '-'}</p>
                          </div>
                      </div>
                  </div>
              </div>
              {isClosureProductPage && (
                <div className="space-y-2.5">
                  <RegisterAddressBlock
                    layout="stacked"
                    fieldLabel="도착지"
                    fieldLabelIcon={<MapPin size={13} className="shrink-0 text-white/55" aria-hidden />}
                    zonecode={closureDestinationZonecode}
                    road={closureDestinationRoad}
                    detail={closureDestinationDetail}
                    onDetailChange={setClosureDestinationDetail}
                    onSearch={() => setClosureAddressSearchOpen(true)}
                    roadPlaceholder="「주소 검색」으로 도로명·지번 주소를 선택하세요"
                    detailPlaceholder="동·호수·건물명 등 (선택)"
                    hint="주소 검색으로 도로명·지번을 선택한 뒤 상세 주소를 입력하세요. 지도 핀은 도로명(또는 가입 주소) 기준입니다."
                  />
                  <div className="ilkkun-map-frame mt-1 w-full min-w-0">
                    <div className="ilkkun-double-frame-inner">
                    <JobLocationMap
                      chrome="registerListing"
                      address={closureMapAddressLine}
                      geocodeAddress={closureMapGeocodeLine}
                      height={ILKKUN_MAP_SLOT_HEIGHT}
                      className="w-full min-w-0"
                    />
                    </div>
                  </div>
                </div>
              )}
              {/* [부동산/점포임대] 전용 폼 */}
              {isStoreTransferPage && (
              <div className="space-y-5">
                      {/* 1. 대표 매장사진 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>1</span>
                              <span className={REG_SECTION_TITLE}>대표 매장사진</span>
                          </div>
                          <div className="p-4">
                          <div
                              onClick={() => storeMainPhotoRef.current?.click()}
                              className="relative w-full min-w-0 aspect-[4/3] rounded-xl bg-slate-900/80 border border-dashed border-white/40 overflow-hidden flex items-center justify-center cursor-pointer hover:border-cyan-500/40 transition-colors"
                          >
                              {(storeMainPhoto || (myInfo.images as any)?.storePhoto || myInfo.image) ? (
                                <div
                                    className="absolute inset-0 w-full h-full"
                                    style={{ backgroundImage: `url(${storeMainPhoto || (myInfo.images as any)?.storePhoto || myInfo.image})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-2 text-white/40">
                                    <Camera size={36} />
                                    <span className="text-[10px]">터치하여 등록</span>
                                </div>
                              )}
                              <span className="absolute bottom-0 left-0 right-0 text-[9px] bg-black/70 text-center text-white/80 py-1">
                                  {storeMainPhoto ? '등록됨 · 터치하여 변경' : '대표 매장사진'}
                              </span>
                              {(storeMainPhoto || (myInfo.images as any)?.storePhoto || myInfo.image) && (
                                  <div className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center" title="재촬영">
                                      <Camera size={12} className="text-white" />
                                  </div>
                              )}
                              <input
                                  type="file"
                                  ref={storeMainPhotoRef}
                                  className="hidden"
                                  accept="image/*"
                                  onChange={async (e) => {
                                      if (e.target.files?.[0]) {
                                          try {
                                              const url = await compressImage(e.target.files[0], { maxWidth: 1920, maxHeight: 1920, quality: 0.95, aspect16x9: false });
                                              setStoreMainPhoto(url);
                                          } catch { showAppAlert('이미지 처리 오류'); }
                                      }
                                      e.target.value = '';
                                  }}
                              />
                          </div>
                          </div>
                      </div>
                      {/* 2. 매장사진 추가 (최대 5장) */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>2</span>
                              <span className={REG_SECTION_TITLE}>매장사진 추가 (최대 5장)</span>
                          </div>
                          <div className="p-4 min-w-0">
                          <div className="space-y-3 min-w-0">
                              {[0, 1, 2, 3, 4].map((idx) => (
                                  <div key={idx} className="space-y-2">
                                  <div
                                      onClick={() => storeExtraPhotoRefs.current[idx]?.click()}
                                      className={`relative w-full min-w-0 aspect-[4/3] rounded-xl border overflow-hidden flex items-center justify-center cursor-pointer bg-slate-900/80 hover:border-cyan-500/40 transition-colors ${storeExtraPhotos[idx] ? 'border-white/45' : 'border-dashed border-white/40'}`}
                                  >
                                      {storeExtraPhotos[idx] ? (
                                          <div
                                              className="absolute inset-0 w-full h-full"
                                              style={{ backgroundImage: `url(${storeExtraPhotos[idx]})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
                                          />
                                      ) : (
                                          <div className="flex flex-col items-center gap-2 text-white/40">
                                              <Camera size={32} />
                                              <span className="text-[10px]">추가 사진 {idx + 1}</span>
                                          </div>
                                      )}
                                      {storeExtraPhotos[idx] && (
                                          <button
                                              type="button"
                                              onClick={(e) => {
                                                  e.stopPropagation();
                                                  setStoreExtraPhotos(prev => { const n = [...prev]; n[idx] = ''; return n; });
                                                  setStoreExtraPhotoNotes(prev => { const n = [...prev]; n[idx] = ''; return n; });
                                              }}
                                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-rose-500/80"
                                          >
                                              <X size={14} />
                                          </button>
                                      )}
                                      <input
                                          type="file"
                                          ref={(el) => { storeExtraPhotoRefs.current[idx] = el; }}
                                          className="hidden"
                                          accept="image/*"
                                          onChange={async (e) => {
                                              if (e.target.files?.[0]) {
                                                  try {
                                                      const url = await compressImage(e.target.files[0], { maxWidth: 1920, maxHeight: 1920, quality: 0.95, aspect16x9: false });
                                                      setStoreExtraPhotos(prev => {
                                                          const next = [...prev];
                                                          next[idx] = url;
                                                          return next;
                                                      });
                                                  } catch { showAppAlert('이미지 처리 오류'); }
                                              }
                                              e.target.value = '';
                                          }}
                                      />
                                  </div>
                                  <div className={`rounded-xl border p-2.5 ${storeExtraPhotos[idx] ? 'border-white/50 bg-black/20' : 'border-white/40 bg-black/10 opacity-60'}`}>
                                      <label className="text-[10px] text-white/60 mb-1 block">사진 {idx + 1} 설명</label>
                                      <input
                                          type="text"
                                          value={storeExtraPhotoNotes[idx] || ''}
                                          onChange={(e) => {
                                              const v = e.target.value.slice(0, 100);
                                              setStoreExtraPhotoNotes(prev => {
                                                  const next = [...prev];
                                                  next[idx] = v;
                                                  return next;
                                              });
                                          }}
                                          placeholder={storeExtraPhotos[idx] ? '설명을 입력해 주세요 (100자)' : '사진 등록 후 입력 가능'}
                                          disabled={!storeExtraPhotos[idx]}
                                          className="w-full h-10 px-3 rounded-lg bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-cyan-500/40 outline-none disabled:opacity-50"
                                      />
                                      <p className="text-[10px] text-white/35 mt-1 text-right">{(storeExtraPhotoNotes[idx] || '').length}/100자</p>
                                  </div>
                                  </div>
                              ))}
                          </div>
                          </div>
                      </div>
                      {/* 3. 연료유형 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>3</span>
                              <span className={REG_SECTION_TITLE}>연료유형</span>
                              <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                          </div>
                          <div className="p-4">
                              <div className="grid grid-cols-3 gap-2">
                                  {(['도시가스', 'LPG', '없음'] as const).map((opt) => (
                                      <button
                                          key={opt}
                                          type="button"
                                          onClick={() => setStoreGasType(opt)}
                                          className={`h-11 rounded-xl border text-[11px] font-bold transition-all ${
                                              storeGasType === opt
                                                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.2)]'
                                                  : 'bg-black/40 border-white/45 text-white/55 hover:text-white/80 hover:border-white/40'
                                          }`}
                                      >
                                          {opt}
                                      </button>
                                  ))}
                              </div>
                          </div>
                      </div>

                      {/* 4. 면젹 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>4</span>
                              <span className={REG_SECTION_TITLE}>면젹</span>
                              <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                          </div>
                          <div className="p-4 grid grid-cols-2 gap-2">
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">전용면적 (m²)</label>
                                  <input
                                      type="text"
                                      inputMode="decimal"
                                      value={storeAreaM2}
                                      onChange={(e) => handleStoreAreaM2Change(e.target.value)}
                                      placeholder="예: 85"
                                      className="w-full h-11 px-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-cyan-500/40 outline-none"
                                  />
                              </div>
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">평수 (자동계산)</label>
                                  <input
                                      type="text"
                                      value={storeAreaPyeong ? `${storeAreaPyeong}평` : ''}
                                      readOnly
                                      placeholder="자동 계산"
                                      className="w-full h-11 px-3 rounded-xl bg-black/30 border border-white/45 text-cyan-300 text-sm font-bold outline-none whitespace-nowrap"
                                  />
                              </div>
                          </div>
                      </div>

                      {/* 5. 계약 조건 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>5</span>
                              <span className={REG_SECTION_TITLE}>계약 조건</span>
                              <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                          </div>
                          <div className="p-4">
                              <div className="grid grid-cols-3 gap-2">
                                  {(['매매', '전세', '월세'] as const).map((opt) => (
                                      <button
                                          key={opt}
                                          type="button"
                                          onClick={() => setStoreContractType(opt)}
                                          className={`h-11 rounded-xl border text-[10px] font-bold transition-all whitespace-nowrap ${
                                              storeContractType === opt
                                                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.2)]'
                                                  : 'bg-black/40 border-white/45 text-white/55 hover:text-white/80 hover:border-white/40'
                                          }`}
                                      >
                                          {opt}
                                      </button>
                                  ))}
                              </div>
                          </div>
                      </div>

                      {/* 6. 금액 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>6</span>
                              <span className={REG_SECTION_TITLE}>금액</span>
                              <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                          </div>
                          <div className="p-4 space-y-2">
                              {(() => {
                                  const isSaleMode = storeContractType === '매매';
                                  const isJeonseMode = storeContractType === '전세';
                                  const isMonthlyMode = storeContractType === '월세';
                                  const disabledInputClass = 'bg-black/20 border-white/40 text-white/35 cursor-not-allowed';
                                  const enabledInputClass = 'bg-black/40 border-white/45 focus:border-cyan-500/40';
                                  return (
                                      <>
                              <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">매매 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeSaleAmount)}
                                      onChange={(e) => setStoreSaleAmount(e.target.value.replace(/\D/g, ''))}
                                      disabled={isJeonseMode || isMonthlyMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${(isJeonseMode || isMonthlyMode) ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">관리비 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeManagementFee)}
                                      onChange={(e) => setStoreManagementFee(e.target.value.replace(/\D/g, ''))}
                                      disabled={isSaleMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${isSaleMode ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">전세 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeJeonseDeposit)}
                                      onChange={(e) => setStoreJeonseDeposit(e.target.value.replace(/\D/g, ''))}
                                      disabled={isSaleMode || isMonthlyMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${(isSaleMode || isMonthlyMode) ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">권리금 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeKeyMoney)}
                                      onChange={(e) => setStoreKeyMoney(e.target.value.replace(/\D/g, ''))}
                                      disabled={isSaleMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${isSaleMode ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">보증금 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeDeposit)}
                                      onChange={(e) => setStoreDeposit(e.target.value.replace(/\D/g, ''))}
                                      disabled={isSaleMode || isJeonseMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${(isSaleMode || isJeonseMode) ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              <div className="space-y-1.5">
                                  <label className="text-[10px] text-white/60 font-bold">월세 금액</label>
                                  <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formatNumberWithComma(storeMonthlyRent)}
                                      onChange={(e) => setStoreMonthlyRent(e.target.value.replace(/\D/g, ''))}
                                      disabled={isSaleMode || isJeonseMode}
                                      placeholder="숫자만 입력"
                                      className={`w-full h-11 px-3 rounded-xl border text-white text-sm placeholder:text-[10px] placeholder:text-white/20 outline-none ${(isSaleMode || isJeonseMode) ? disabledInputClass : enabledInputClass}`}
                                  />
                              </div>
                              <div />
                              </div>
                                      </>
                                  );
                              })()}
                          </div>
                      </div>

                      {/* 7. 부동산 내용 (100자 이내) */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>7</span>
                              <span className={REG_SECTION_TITLE}>{storeLikeLabel} 내용</span>
                              <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                          </div>
                          <div className="p-4">
                              <textarea value={storeDeliveryNote} onChange={(e) => setStoreDeliveryNote(e.target.value.slice(0, 100))} maxLength={100} placeholder={`${storeLikeLabel} 내용을 100자 이내로 입력해 주세요`} className="w-full min-h-[88px] px-3 py-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-cyan-500/40 outline-none resize-none" />
                              <p className="text-[10px] text-white/40 mt-1">{storeDeliveryNote.length}/100자</p>
                          </div>
                      </div>

                      {/* 8. 등록 기간 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>8</span>
                              <span className={REG_SECTION_TITLE}>등록 기간 ({maxListingDays}일 고정)</span>
                              {adStartDate && adEndDate ? (
                                <span className="ml-auto text-[10px] text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0">
                                  총 {calcDays(adStartDate, adEndDate)}일
                                </span>
                              ) : null}
                          </div>
                          <div className="p-4">
                              <div className="grid grid-cols-2 gap-2">
                                  <div>
                                      <p className="mb-1 text-[10px] font-bold text-white/65">시작일</p>
                                      <button
                                          type="button"
                                          disabled
                                          aria-disabled="true"
                                          className="group relative flex h-11 w-full items-center justify-between overflow-hidden rounded-xl border border-white/45 bg-black/40 px-3 text-left cursor-not-allowed opacity-90 pointer-events-none"
                                      >
                                          <span className="min-w-0 truncate font-mono text-[11px] font-semibold tabular-nums text-purple-200/95">
                                              {adStartDate || 'YYYY-MM-DD'}
                                          </span>
                                      </button>
                                  </div>
                                  <div>
                                      <p className="mb-1 text-[10px] font-bold text-white/65">종료일</p>
                                      <button
                                          type="button"
                                          disabled
                                          aria-disabled="true"
                                          className="group relative flex h-11 w-full items-center justify-between overflow-hidden rounded-xl border border-white/45 bg-black/40 px-3 text-left cursor-not-allowed opacity-90 pointer-events-none"
                                      >
                                          <span className="min-w-0 truncate font-mono text-[11px] font-semibold tabular-nums text-purple-200/95">
                                              {adEndDate || 'YYYY-MM-DD'}
                                          </span>
                                      </button>
                                  </div>
                              </div>
                              <p className="text-[10px] text-white/40 mt-2">
                                  등록일부터 {maxListingDays}일간 자동 적용됩니다. (관리자 설정)
                              </p>
                          </div>
                      </div>

                      {/* 9. 긴급 체크 */}
                      <div className={`${regSectionCls} overflow-hidden`}>
                          <div className={regSubheadCls}>
                              <span className={regNumCls}>9</span>
                              <span className={REG_SECTION_TITLE}>긴급 체크</span>
                          </div>
                          <div className="p-4">
                              <button
                                  type="button"
                                  onClick={() => setIsUrgent((prev) => !prev)}
                                  className={`w-full h-11 rounded-xl border text-[11px] font-bold transition-all ${
                                      isUrgent
                                          ? 'bg-rose-500/20 border-rose-400/60 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.2)]'
                                          : 'bg-black/40 border-white/45 text-white/55 hover:text-white/80 hover:border-white/40'
                                  }`}
                              >
                                  {isUrgent ? '긴급 등록 ON' : '긴급 등록 OFF'}
                              </button>
                              <p className="text-[10px] text-white/35 mt-2">
                                  체크 시 부동산 카드/상세에 긴급 배지가 표시됩니다.
                              </p>
                          </div>
                      </div>
              </div>
              )}

              {/* [폐업제품] 당근마켓형 전용 폼 */}
              {isClosureProductPage && (
                <div className="space-y-4">
                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>1</span>
                      <span className={REG_SECTION_TITLE}>상품 사진</span>
                      <span className="text-[10px] text-rose-300/90 font-medium shrink-0">총 5장</span>
                      <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                    </div>
                    <div className="p-4 space-y-3">
                      <div
                        onClick={() => storeMainPhotoRef.current?.click()}
                        className="relative w-full min-w-0 aspect-[4/3] rounded-xl bg-slate-900/80 border border-dashed border-white/40 overflow-hidden flex items-center justify-center cursor-pointer hover:border-rose-500/40 transition-colors"
                      >
                        {(storeMainPhoto || (myInfo.images as any)?.storePhoto || myInfo.image) ? (
                          <div className="absolute inset-0 w-full h-full" style={{ backgroundImage: `url(${storeMainPhoto || (myInfo.images as any)?.storePhoto || myInfo.image})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }} />
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-white/40"><Camera size={36} /><span className="text-[10px]">터치하여 등록</span></div>
                        )}
                        <input type="file" ref={storeMainPhotoRef} className="hidden" accept="image/*" onChange={async (e) => {
                          if (e.target.files?.[0]) {
                            try {
                              const url = await compressImage(e.target.files[0], { maxWidth: 1920, maxHeight: 1920, quality: 0.95, aspect16x9: false });
                              setStoreMainPhoto(url);
                              setProductTitleInferNote('');
                              setIsInferringProductTitle(true);
                              const inferred = await inferProductNameFromImage(url);
                              if (inferred.name) {
                                setClosureProductTitle(inferred.name);
                                setProductTitleInferNote('AI가 사진 기반으로 상품명을 자동 입력했습니다.');
                              } else {
                                if (inferred.reason === 'no_api_key') {
                                  setProductTitleInferNote(
                                    'AI 키가 없습니다. .env / .env.local에 VITE_GEMINI_API_KEY 후 서버 재시작, 또는 개발자도구에서 localStorage.setItem("VITE_GEMINI_API_KEY","키값") 후 새로고침.',
                                  );
                                } else {
                                  setProductTitleInferNote('AI 자동 인식에 실패하여 수동 입력이 필요합니다.');
                                }
                              }
                            } catch { showAppAlert('이미지 처리 오류'); }
                            finally { setIsInferringProductTitle(false); }
                          }
                          e.target.value = '';
                        }} />
                      </div>
                      <div className="mt-1 space-y-2 border-t border-rose-500/20 pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={regNumCls}>
                            2
                          </span>
                          <span className={REG_SECTION_TITLE}>상품명</span>
                          <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">
                            필수
                          </span>
                        </div>
                        <input
                          type="text"
                          value={closureProductTitle}
                          onChange={(e) => setClosureProductTitle(e.target.value.slice(0, 40))}
                          placeholder="대표 사진만 등록해도 AI가 상품명을 자동 입력합니다"
                          className="h-11 w-full rounded-xl border border-white/45 bg-black/40 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-rose-500/40"
                        />
                        {isInferringProductTitle && (
                          <p className="text-[10px] text-rose-200/80">AI가 대표 사진을 분석해 상품명을 자동 입력하는 중입니다...</p>
                        )}
                        {!isInferringProductTitle && productTitleInferNote && (
                          <p className="text-[10px] text-rose-200/70">{productTitleInferNote}</p>
                        )}
                      </div>
                      <div className="mt-2 space-y-3 border-t border-rose-500/15 pt-3">
                        <p className="text-[11px] font-bold text-rose-200/90">추가 사진 (최대 4장)</p>
                        {[0, 1, 2, 3].map((idx) => (
                          <div key={idx} className="space-y-2">
                            <div
                              onClick={() => storeExtraPhotoRefs.current[idx]?.click()}
                              className={`relative w-full min-w-0 aspect-[4/3] rounded-xl border overflow-hidden flex items-center justify-center cursor-pointer bg-slate-900/80 hover:border-rose-500/40 transition-colors ${storeExtraPhotos[idx] ? 'border-white/45' : 'border-dashed border-white/40'}`}
                            >
                              {storeExtraPhotos[idx] ? (
                                <div
                                  className="absolute inset-0 w-full h-full"
                                  style={{ backgroundImage: `url(${storeExtraPhotos[idx]})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-2 text-white/40">
                                  <Camera size={32} />
                                  <span className="text-[10px]">추가 사진 {idx + 1}</span>
                                </div>
                              )}
                              {storeExtraPhotos[idx] && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStoreExtraPhotos((prev) => {
                                      const n = [...prev];
                                      n[idx] = '';
                                      return n;
                                    });
                                    setStoreExtraPhotoNotes((prev) => {
                                      const n = [...prev];
                                      n[idx] = '';
                                      return n;
                                    });
                                  }}
                                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-rose-500/80"
                                >
                                  <X size={14} />
                                </button>
                              )}
                              <input
                                type="file"
                                ref={(el) => {
                                  storeExtraPhotoRefs.current[idx] = el;
                                }}
                                className="hidden"
                                accept="image/*"
                                onChange={async (e) => {
                                  if (e.target.files?.[0]) {
                                    try {
                                      const url = await compressImage(e.target.files[0], { maxWidth: 1920, maxHeight: 1920, quality: 0.95, aspect16x9: false });
                                      setStoreExtraPhotos((prev) => {
                                        const next = [...prev];
                                        while (next.length <= idx) next.push('');
                                        next[idx] = url;
                                        return next;
                                      });
                                    } catch {
                                      showAppAlert('이미지 처리 오류');
                                    }
                                  }
                                  e.target.value = '';
                                }}
                              />
                            </div>
                            <div className={`rounded-xl border p-2.5 ${storeExtraPhotos[idx] ? 'border-rose-500/25 bg-black/20' : 'border-white/40 bg-black/10 opacity-60'}`}>
                              <label className="text-[10px] text-white/60 mb-1 block">추가 사진 {idx + 1} 설명</label>
                              <input
                                type="text"
                                value={storeExtraPhotoNotes[idx] || ''}
                                onChange={(e) => {
                                  const v = e.target.value.slice(0, 100);
                                  setStoreExtraPhotoNotes((prev) => {
                                    const next = [...prev];
                                    while (next.length <= idx) next.push('');
                                    next[idx] = v;
                                    return next;
                                  });
                                }}
                                placeholder={storeExtraPhotos[idx] ? '설명을 입력해 주세요 (100자)' : '사진 등록 후 입력 가능'}
                                disabled={!storeExtraPhotos[idx]}
                                className="w-full h-10 px-3 rounded-lg bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-rose-500/40 outline-none disabled:opacity-50"
                              />
                              <p className="text-[10px] text-white/35 mt-1 text-right">{(storeExtraPhotoNotes[idx] || '').length}/100자</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>3</span>
                      <span className={REG_SECTION_TITLE}>경매 시작일 · 마감일 ({maxListingDays}일 고정)</span>
                      {adStartDate && adEndDate ? (
                        <span className="ml-auto text-[10px] text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0">
                          총 {calcDays(adStartDate, adEndDate)}일
                        </span>
                      ) : null}
                    </div>
                    <div className="p-4">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <p className="mb-1 text-[10px] font-bold text-white/65">경매 시작일</p>
                          <button
                            type="button"
                            disabled
                            aria-disabled="true"
                            className="group relative flex h-11 w-full items-center justify-between overflow-hidden rounded-xl border border-white/45 bg-black/40 px-3 text-left cursor-not-allowed opacity-90 pointer-events-none"
                          >
                            <span className="min-w-0 truncate font-mono text-[11px] font-semibold tabular-nums text-purple-200/95">
                              {adStartDate || 'YYYY-MM-DD'}
                            </span>
                          </button>
                        </div>
                        <div>
                          <p className="mb-1 text-[10px] font-bold text-white/65">경매 마감일</p>
                          <button
                            type="button"
                            disabled
                            aria-disabled="true"
                            className="group relative flex h-11 w-full items-center justify-between overflow-hidden rounded-xl border border-white/45 bg-black/40 px-3 text-left cursor-not-allowed opacity-90 pointer-events-none"
                          >
                            <span className="min-w-0 truncate font-mono text-[11px] font-semibold tabular-nums text-purple-200/95">
                              {adEndDate || 'YYYY-MM-DD'}
                            </span>
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-white/40 mt-2">
                        등록일부터 {maxListingDays}일간 자동 적용됩니다. (관리자 설정)
                      </p>
                    </div>
                  </div>

                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>4</span>
                      <span className={REG_SECTION_TITLE}>상품 유형</span>
                      <span className="text-[10px] text-sky-200 bg-sky-500/15 border border-sky-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                    </div>
                    <div className="p-4">
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { v: 'new' as const, label: '새상품' },
                            { v: 'used' as const, label: '중고상품' },
                            { v: 'share' as const, label: '나눔' },
                          ] as const
                        ).map(({ v, label }) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setClosureAuctionProductKind(v)}
                            className={`h-11 rounded-xl border text-[11px] font-bold transition-all ${
                              closureAuctionProductKind === v
                                ? 'border-sky-400/70 bg-sky-500/25 text-sky-100 shadow-[0_0_12px_rgba(14,165,233,0.2)]'
                                : 'border-white/45 bg-black/40 text-white/50 hover:border-white/40 hover:text-white/75'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-white/40 mt-2">목록 카드에 사진 아래 표시됩니다.</p>
                    </div>
                  </div>

                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>5</span>
                      <span className={REG_SECTION_TITLE}>즉시낙찰가</span>
                      <span className="text-[10px] text-violet-300/90 bg-violet-500/15 border border-violet-500/30 rounded px-1.5 py-0.5 font-bold">선택</span>
                    </div>
                    <div className="p-4">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatNumberWithComma(closureInstantPrice)}
                        onChange={(e) => setClosureInstantPrice(e.target.value.replace(/\D/g, ''))}
                        placeholder="미입력 시 목록·상세에 '-' 로 표시"
                        className="w-full h-11 px-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-[10px] placeholder:text-white/25 focus:border-violet-500/45 outline-none"
                      />
                      <p className="text-[10px] text-white/45 mt-2 leading-relaxed">
                        참여자가 상세 화면에서 입찰 금액으로 <span className="text-violet-200/90 font-semibold">이 즉시낙찰가와 동일한 금액</span>을 입력하면 바로 낙찰됩니다. 미입력 시 목록·상세에는 &apos;-&apos;로 표시됩니다.
                      </p>
                    </div>
                  </div>

                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>6</span>
                      <span className={REG_SECTION_TITLE}>경매 시작가</span>
                      <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                    </div>
                    <div className="p-4">
                      <input type="text" inputMode="numeric" value={formatNumberWithComma(closureProductPrice)} onChange={(e) => setClosureProductPrice(e.target.value.replace(/\D/g, ''))} placeholder="숫자만 입력" className="w-full h-11 px-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-[10px] placeholder:text-white/20 focus:border-rose-500/40 outline-none" />
                      <p className="text-[10px] text-white/45 mt-2 leading-relaxed">
                        최초 등록자가 정하는 금액입니다. <span className="text-amber-200/90">현재 경매가</span>는 다른 회원의 경매 참여 시 목록·상세에 실시간으로 올라갑니다.
                      </p>
                    </div>
                  </div>

                  <div className={`${regSectionCls} overflow-hidden`}>
                    <div className={regSubheadCls}>
                      <span className={regNumCls}>7</span>
                      <span className={REG_SECTION_TITLE}>상품 설명</span>
                      <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                    </div>
                    <div className="p-4">
                      <textarea value={closureProductDesc} onChange={(e) => setClosureProductDesc(e.target.value.slice(0, 200))} maxLength={200} placeholder="상태/구매시기/사용감/거래방법 등 200자 이내" className="w-full min-h-[88px] px-3 py-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-rose-500/40 outline-none resize-none" />
                      <p className="text-[10px] text-white/40 mt-1">{closureProductDesc.length}/200자</p>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : myInfo && mode === 'job' && !isWorker ? (
              /* [기업회원] 구인등록용 기업회원등록정보 — 구인 페이지만 카드 폭을 줄여 한눈에 보기 쉽게 */
              <div className="w-full min-w-0 max-w-full rounded-2xl border border-amber-500/25 bg-gradient-to-b from-amber-950/30 to-slate-900/80 overflow-hidden shadow-[0_0_24px_rgba(245,158,11,0.12)]">
                  <div className="px-4 py-3 border-b border-white/40 flex items-center gap-2">
                      <div className="w-1 h-4 rounded-full bg-amber-300/90" />
                      <span className="text-sm font-bold text-amber-200 tracking-wide">기업회원등록정보</span>
                      <span className="text-sm text-amber-100/60">(수정불가)</span>
                  </div>
                  <div className="p-4 space-y-4">
                      <div className="flex gap-4">
                          <div className={`flex ${RECRUIT_REGISTER_MEMBER_PHOTO_COL} flex-col items-stretch gap-1.5`}>
                            <div className={`relative ${RECRUIT_REGISTER_MEMBER_PHOTO_BOX} rounded-xl bg-slate-900/80 border border-white/45 overflow-hidden flex items-center justify-center aspect-square`}>
                              {(myInfo.images as any)?.storePhoto ? (
                                <img src={(myInfo.images as any)?.storePhoto} alt="매장" className="ilk-sharp-media w-full h-full object-cover" />
                              ) : (
                                <Store size={28} className="text-white/20" />
                              )}
                              <span className="absolute bottom-0 left-0 right-0 text-[10px] bg-black/70 text-amber-100 text-center py-0.5">매장사진</span>
                            </div>
                            <RegisterMemberPhotoRating
                              rating={myInfo.rating}
                              tone={isDailyPage || isAlbaPage ? 'employerLight' : 'default'}
                            />
                          </div>
                          <div className="flex-1 min-w-0 space-y-3">
                              <div><p className="text-sm text-amber-200/90 font-medium mb-0.5">상호명</p><p className="text-amber-50 font-semibold text-sm leading-tight">{String((myInfo as any).storeName || (myInfo as any).businessName || myInfo.name)}</p></div>
                              <div><p className="text-sm text-amber-200/90 font-medium mb-0.5">기업회원번호</p><p className="text-amber-300/95 font-mono text-sm leading-tight break-all">{formatMemberNo((myInfo as any).memberNo || myInfo.id, 'company')}</p></div>
                              <div><p className="text-sm text-amber-200/90 font-medium mb-0.5">매장전화번호</p><p className="text-amber-100 font-mono text-sm leading-tight">{'010-****-****'}</p></div>
                          </div>
                      </div>
                      <div className="pt-2 border-t border-white/40">
                          <p className="text-sm text-amber-200/90 font-medium mb-1">주소</p>
                          <p className="text-amber-50/90 text-sm leading-snug">{String(myInfo.address || '').replace(/\s*\(내\s*위치\)\s*/gi, '').trim() || myInfo.address}</p>
                      </div>
                  </div>
              </div>
          ) : myInfo && (
              /* [개인회원] 구직 등록용 기존 정보 박스 */
              <div className="p-5 rounded-2xl border border-white/45 bg-white/5 space-y-4 animate-[fadeIn_0.3s_ease-out]">
                  <h3 className="text-sm font-bold text-amber-200 flex items-center gap-2 uppercase tracking-wide border-b border-white/40 pb-2">
                      <FileText size={14} className="text-amber-300" /> 회원가입 등록 정보 (수정불가)
                  </h3>
                  <div className="flex gap-3">
                      <div className={`flex ${RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_COL} flex-col items-stretch gap-1.5`}>
                        <div className={`${RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_BOX} rounded-lg bg-black/40 border border-white/45 overflow-hidden flex items-center justify-center`}>
                          {(myInfo.images as any)?.profile || myInfo.image ? (
                            <img
                              src={resolveBackendMediaUrl(
                                ((myInfo.images as any)?.profile || myInfo.image) as string,
                              )}
                              className="ilk-sharp-media w-full h-full object-cover"
                              alt="증명사진"
                            />
                          ) : (
                            <User size={24} className="text-white/20" />
                          )}
                        </div>
                        <RegisterMemberPhotoRating rating={myInfo.rating} />
                      </div>
                      <div className="flex-1 min-w-0 grid grid-cols-1 gap-y-2 text-sm">
                          <div><label className="text-sm text-amber-200/90 block">성명</label><div className="text-amber-50 font-bold break-words text-sm">
                              {myInfo.name}
                              {myInfo.age != null ? ` (${myInfo.age}세)` : ''}
                            </div></div>
                          <div>
                            <label className="text-sm text-amber-200/90 block">개인회원번호</label>
                            <div className="text-amber-300/95 font-mono break-all text-sm">
                              {formatMemberNo((myInfo as any).memberNo || myInfo.id, 'personal')}
                            </div>
                          </div>
                          <div><label className="text-sm text-amber-200/90 block">핸드폰번호</label><div className="text-amber-100 font-mono break-all text-sm">{'010-****-****'}</div></div>
                          <div><label className="text-sm text-amber-200/90 block">주소</label><div className="text-amber-50/90 break-words leading-snug text-sm">{String(myInfo.address || '').replace(/\s*\(내\s*위치\)\s*/gi, '').trim() || '-'}</div></div>
                      </div>
                  </div>
              </div>
          )}

          {/* Conditional Form Rendering */}
          {isEmployerMode ? (
            // --- EMPLOYER FORM (구인등록 시) / 부동산는 카드만 표시 ---
            !isStoreTransferPage && !isClosureProductPage ? (
            <div className={`animate-[fadeIn_0.3s_ease-out] mx-auto min-w-0 w-full max-w-full ${isAlbaPage ? 'space-y-3' : 'space-y-6'}`}>
              
              {/* BOX 1: 복리후생 / 모집인원 / 국적 */}
              <div className={`${regSectionCls} space-y-4 box-border overflow-hidden`}>
                  <div className="grid gap-4 box-border" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                      <div className="space-y-2 col-span-2 min-w-0">
                        <label className="text-xs font-bold text-white flex items-center gap-2">
                          <ShieldCheck size={14} className="text-purple-400" /> 복리후생
                        </label>
                        <div className={`flex gap-2 min-w-0 ${isDailyPage && isWorker && !superAdmin ? 'opacity-50 pointer-events-none' : ''}`}>
                            <button onClick={() => handleBenefitChange('insurance')} className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${hasInsurance ? 'bg-purple-500/25 border-purple-400/60 text-purple-200' : 'bg-black/40 border-white/45 text-white/45'}`}>4대보험</button>
                            <button onClick={() => handleBenefitChange('severance')} className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${hasSeverance ? 'bg-purple-500/25 border-purple-400/60 text-purple-200' : 'bg-black/40 border-white/45 text-white/45'}`}>퇴직금</button>
                            <button onClick={() => handleBenefitChange('none')} className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${isNoneBenefit ? 'bg-slate-700/90 border-white/45 text-white' : 'bg-black/40 border-white/45 text-white/45'}`}>해당없음</button>
                        </div>
                      </div>
                      
                      {/* [수정] 모집 인원 선택 (구인자 또는 최고관리자 표시, 일당 페이지 개인회원은 숨김) */}
                      {((!isWorker || superAdmin) && !isJobSearchPage) && (
                          <div className="space-y-2 min-w-0">
                            <label className="text-xs font-bold text-white flex items-center gap-2"><UsersIcon size={14} className="text-purple-400" /> 모집 인원 (최대 5명)</label>
                            <div className="relative min-w-0">
                                <select value={recruitTotal} onChange={(e) => setRecruitTotal(Number(e.target.value))} className={`w-full min-w-0 h-12 bg-black/40 border border-white/45 rounded-xl px-4 text-white text-sm outline-none appearance-none ${borderFocusColor}`}>
                                    {[1, 2, 3, 4, 5].map(num => <option key={num} value={num} className="bg-slate-900">{num}명</option>)}
                                </select>
                                <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
                            </div>
                          </div>
                      )}

                      <div className="space-y-2 min-w-0">
                        <label className="text-xs font-bold text-white flex items-center gap-2">
                          <Globe size={14} className="text-purple-400" /> 국적
                        </label>
                        <div className="relative min-w-0">
                            <select value={nationality} onChange={(e) => setNationality(e.target.value as any)} className={`w-full min-w-0 h-12 bg-black/40 border border-white/45 rounded-xl px-4 text-white text-sm outline-none appearance-none ${borderFocusColor}`}>
                                {['내국인', '외국인', '국적무'].map(opt => <option key={opt} value={opt} className="bg-slate-900">{opt}</option>)}
                            </select>
                            <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
                        </div>
                      </div>
                  </div>
              </div>

              {/* BOX 1.5: 광고 기간 - 날짜 짤림 방지(각 필드 최소 12rem), 구인 시 카드 스타일 */}
              <div className={`${regSectionCls} ${isAlbaPage ? 'space-y-3' : 'space-y-4'} box-border overflow-visible`}>
                <div className="space-y-2 min-w-0">
                    <div className="flex items-center gap-2 w-full min-w-0">
                        <label className="text-xs font-bold text-white flex items-center gap-2 text-left min-w-0"><Megaphone size={14} className="text-purple-400 shrink-0" /> 광고 기간 ({maxListingDays}일 고정)</label>
                        {adStartDate && adEndDate && (
                            <span className="text-[10px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0 ml-auto">총 {calcDays(adStartDate, adEndDate)}일간</span>
                        )}
                    </div>
                    <div className={`items-center gap-2 w-full min-w-0 ${REG_DATE_ROW} `}>
                        <div aria-disabled="true" className={`${REG_DATE_FIELD} cursor-not-allowed opacity-90 pointer-events-none`}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1] text-left" aria-hidden>{formatDateKorean(adStartDate) || '날짜 선택'}</span>
                        </div>
                        <span className="text-white/40 text-xs font-medium shrink-0">~</span>
                        <div aria-disabled="true" className={`${REG_DATE_FIELD} cursor-not-allowed opacity-90 pointer-events-none`}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1] text-left" aria-hidden>{formatDateKorean(adEndDate) || '날짜 선택'}</span>
                        </div>
                    </div>
                    <p className="text-[10px] text-white/40 text-left">등록일부터 {maxListingDays}일간 자동 적용됩니다. (관리자 설정)</p>
                </div>
              </div>

              {/* BOX 2: 근무 기간 - 날짜 짤림 방지, 구인 시 카드 스타일 */}
              <div className={`${regSectionCls} ${isAlbaPage ? 'space-y-3' : 'space-y-4'} box-border overflow-visible`}>
                <div className="space-y-2 min-w-0">
                    <div className="flex items-center gap-2 w-full min-w-0">
                        <label className="text-xs font-bold text-white flex items-center gap-2 text-left min-w-0"><Calendar size={14} className="text-purple-400 shrink-0" /> 근무 기간</label>
                        {!isDateDisabled && startDate && endDate && (
                            <span className="text-[10px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0 ml-auto">총 {calcDays(startDate, endDate)}일간</span>
                        )}
                    </div>
                    <div className={`items-center gap-2 w-full min-w-0 transition-opacity ${isDateDisabled ? 'opacity-30 pointer-events-none' : 'opacity-100'} ${REG_DATE_ROW}`}>
                        <div role="button" tabIndex={0} onClick={() => openCalendar('workStart')} onKeyDown={(e) => e.key === 'Enter' && openCalendar('workStart')} className={REG_DATE_FIELD}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1] text-left" aria-hidden>{formatDateKorean(startDate) || '날짜 선택'}</span>
                        </div>
                        <span className="text-white/40 text-xs font-medium shrink-0">~</span>
                        <div role="button" tabIndex={0} onClick={() => openCalendar('workEnd')} onKeyDown={(e) => e.key === 'Enter' && openCalendar('workEnd')} className={REG_DATE_FIELD}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1] text-left" aria-hidden>{formatDateKorean(endDate) || '날짜 선택'}</span>
                        </div>
                    </div>

                    {/* Period Option Checkboxes */}
                    <div className="flex flex-wrap gap-3 pt-2">
                        {/* 상시모집 (독립적) - 일당 페이지 개인회원은 제거, 최고관리자는 표시 */}
                        {!(isDailyPage && isWorker && !superAdmin) && (
                            <label className="flex items-center gap-2 cursor-pointer">
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isPeriodAlways ? REG_CHK_ON : 'border-white/40'}`}>
                                    {isPeriodAlways && <Check size={10} className="text-white" />}
                                </div>
                                <input type="checkbox" checked={isPeriodAlways} onChange={() => setIsPeriodAlways(!isPeriodAlways)} className="hidden" />
                                <span className="text-[10px] text-white font-bold">상시모집</span>
                            </label>
                        )}
                        
                        {/* 협의 (독립적) */}
                        <label className="flex items-center gap-2 cursor-pointer">
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isPeriodNegotiable ? REG_CHK_ON : 'border-white/40'}`}>
                                {isPeriodNegotiable && <Check size={10} className="text-white" />}
                            </div>
                            <input type="checkbox" checked={isPeriodNegotiable} onChange={() => setIsPeriodNegotiable(!isPeriodNegotiable)} className="hidden" />
                            <span className="text-[10px] text-white font-bold">협의</span>
                        </label>

                        {/* 3개월 이상 (6개월과 택1) */}
                        <label className="flex items-center gap-2 cursor-pointer">
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${periodDuration === '3months' ? REG_CHK_ON : 'border-white/40'}`}>
                                {periodDuration === '3months' && <Check size={10} className="text-white" />}
                            </div>
                            <input type="checkbox" checked={periodDuration === '3months'} onChange={() => togglePeriodDuration('3months')} className="hidden" />
                            <span className="text-[10px] text-white font-bold">3개월이상</span>
                        </label>

                        {/* 6개월 이상 (3개월과 택1) */}
                        <label className="flex items-center gap-2 cursor-pointer">
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${periodDuration === '6months' ? REG_CHK_ON : 'border-white/40'}`}>
                                {periodDuration === '6months' && <Check size={10} className="text-white" />}
                            </div>
                            <input type="checkbox" checked={periodDuration === '6months'} onChange={() => togglePeriodDuration('6months')} className="hidden" />
                            <span className="text-[10px] text-white font-bold">6개월이상</span>
                        </label>

                        {/* [추가] 장기일당 체크박스 (일당 페이지 전용, 독립적) */}
                        {isDailyPage && (
                            <label className="flex items-center gap-2 cursor-pointer animate-[fadeIn_0.3s_ease-out]">
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isLongTerm ? 'bg-emerald-500 border-emerald-500' : 'border-white/40'}`}>
                                    {isLongTerm && <Check size={10} className="text-white" />}
                                </div>
                                <input type="checkbox" checked={isLongTerm} onChange={(e) => setIsLongTerm(e.target.checked)} className="hidden" />
                                <span className="text-[10px] text-emerald-400 font-bold">장기일당</span>
                            </label>
                        )}
                    </div>
                </div>
              </div>

              {showCommuteYmdEmployer && isRecruitRegisterPage ? renderRecruitEmployerSchedule() : null}
              {showCommuteYmdEmployer && !isRecruitRegisterPage ? (
                <div
                  className={`${regSectionCls} space-y-4 box-border overflow-visible`}
                >
                  <div className="relative">
                    <div className={commuteLockedByInterview ? 'opacity-45 pointer-events-none' : ''}>
                      {renderCommuteYmdSection()}
                    </div>
                    {commuteLockedByInterview ? (
                      <div className="absolute inset-0 z-[5] rounded-xl border border-white/40 bg-gradient-to-b from-slate-950/30 via-slate-900/70 to-slate-950/45 flex items-center justify-center pointer-events-none">
                        <span className="text-[11px] font-bold text-white/80">면접일자 입력 중</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {showCommuteYmdEmployer && !isRecruitRegisterPage ? (
                <div className={`${regSectionCls} space-y-4 box-border overflow-visible`}>
                  <div className="relative">
                    <div className={interviewLockedByCommute ? 'opacity-45 pointer-events-none' : ''}>
                      <div className="space-y-3 w-full min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-bold flex items-center gap-2 text-white/70">
                            <Calendar size={14} className="text-amber-400" />
                            면접 일자
                          </label>
                        </div>
                        <div className={`${regInsetCls} min-w-0`}>
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <p className="text-xs font-bold text-white/70">채용형태</p>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isInterviewHireAfter}
                              onClick={() => setIsInterviewHireAfter((v) => !v)}
                              className="flex items-center gap-1.5 select-none"
                            >
                              <span className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isInterviewHireAfter ? 'bg-amber-500 border-amber-500' : 'border-white/45'}`}>
                                {isInterviewHireAfter ? <Check size={10} className="text-white" /> : null}
                              </span>
                              <span className="text-xs font-bold text-amber-200">면접후채용</span>
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 w-full min-w-0">
                          <div role="button" tabIndex={0} onClick={() => openCalendar('interviewStart')} onKeyDown={(e) => e.key === 'Enter' && openCalendar('interviewStart')} className={REG_DATE_FIELD}>
                            <Calendar size={16} className="text-amber-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>{formatDateKorean(interviewStartDate) || '날짜 선택'}</span>
                          </div>
                          <span className="text-white/40 text-xs font-medium shrink-0">~</span>
                          <div role="button" tabIndex={0} onClick={() => openCalendar('interviewEnd')} onKeyDown={(e) => e.key === 'Enter' && openCalendar('interviewEnd')} className={REG_DATE_FIELD}>
                            <Calendar size={16} className="text-amber-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>{formatDateKorean(interviewEndDate) || '날짜 선택'}</span>
                          </div>
                        </div>
                        <div className={`${regInsetCls} space-y-2 min-w-0`}>
                          <p className="text-[10px] font-bold text-white">면접시간</p>
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/20 p-1.5 rounded-xl border border-white/40">
                              <button
                                type="button"
                                onClick={() => setInterviewStartAmPm((prev) => (prev === '오전' ? '오후' : '오전'))}
                                className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5"
                              >
                                {interviewStartAmPm}
                              </button>
                              <select value={interviewStartHour} onChange={(e) => setInterviewStartHour(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">
                                {hours.map(h => <option key={`i-sh-${h}`} value={h} className="bg-slate-900">{h}시</option>)}
                              </select>
                              <select value={interviewStartMinute} onChange={(e) => setInterviewStartMinute(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">
                                {minutes.map(m => <option key={`i-sm-${m}`} value={m} className="bg-slate-900">{m}분</option>)}
                              </select>
                            </div>
                            <span className="text-white/40 text-xs font-medium shrink-0">~</span>
                            <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/20 p-1.5 rounded-xl border border-white/40">
                              <button
                                type="button"
                                onClick={() => setInterviewEndAmPm((prev) => (prev === '오전' ? '오후' : '오전'))}
                                className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5"
                              >
                                {interviewEndAmPm}
                              </button>
                              <select value={interviewEndHour} onChange={(e) => setInterviewEndHour(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">
                                {hours.map(h => <option key={`i-eh-${h}`} value={h} className="bg-slate-900">{h}시</option>)}
                              </select>
                              <select value={interviewEndMinute} onChange={(e) => setInterviewEndMinute(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">
                                {minutes.map(m => <option key={`i-em-${m}`} value={m} className="bg-slate-900">{m}분</option>)}
                              </select>
                            </div>
                          </div>
                        </div>
                        {interviewStartDate && interviewEndDate ? (
                          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-md border px-2 py-1.5 border-amber-500/30 bg-amber-500/[0.07]">
                            <span className="text-[10px] font-black tabular-nums text-amber-200">
                              면접 기간 <span className="text-amber-300">{calcDays(interviewStartDate, interviewEndDate)}</span>일간
                            </span>
                            <span className="text-[8px] text-white/40">(시작·종료일 포함)</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {interviewLockedByCommute ? (
                      <div className="absolute inset-0 z-[5] rounded-xl border border-white/40 bg-gradient-to-b from-slate-950/30 via-slate-900/70 to-slate-950/45 flex items-center justify-center pointer-events-none">
                        <span className="text-[11px] font-bold text-white/80">출근일자 입력 중</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* BOX 3: 근무 시간 & 휴무 형태 */}
              <div className={`${regSectionCls} ${isAlbaPage ? 'space-y-3' : 'space-y-4'} box-border overflow-hidden`}>
                <div className="space-y-3">
                    <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><Clock size={14} className="text-purple-400" /> 근무 시간</label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isTimeNegotiable ? REG_CHK_ON : 'border-white/40'}`}>{isTimeNegotiable && <Check size={10} className="text-white" />}</div>
                            <input type="checkbox" checked={isTimeNegotiable} onChange={(e) => setIsTimeNegotiable(e.target.checked)} className="hidden" />
                            <span className="text-[10px] text-white font-bold">시간 협의</span>
                        </label>
                    </div>
                    <div className={`flex items-center gap-2 min-w-0 ${isTimeNegotiable ? 'opacity-40 pointer-events-none' : ''}`}>
                        <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/20 p-1.5 rounded-xl border border-white/40">
                            <button onClick={() => setStartAmPm(prev => prev === '오전' ? '오후' : '오전')} className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5">{startAmPm}</button>
                            <select value={startHour} onChange={(e) => setStartHour(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">{hours.map(h => <option key={h} value={h} className="bg-slate-900">{h}시</option>)}</select>
                            <select value={startMinute} onChange={(e) => setStartMinute(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">{minutes.map(m => <option key={m} value={m} className="bg-slate-900">{m}분</option>)}</select>
                        </div>
                        <span className="text-white/30 text-xs shrink-0">~</span>
                        <div className="flex items-center gap-1 flex-1 min-w-0 bg-black/20 p-1.5 rounded-xl border border-white/40">
                            <button onClick={() => setEndAmPm(prev => prev === '오전' ? '오후' : '오전')} className="w-10 h-9 rounded-lg text-[10px] font-bold text-white border border-white/45 bg-white/5">{endAmPm}</button>
                            <select value={endHour} onChange={(e) => setEndHour(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">{hours.map(h => <option key={h} value={h} className="bg-slate-900">{h}시</option>)}</select>
                            <select value={endMinute} onChange={(e) => setEndMinute(e.target.value)} className="w-full h-9 bg-black/40 border border-white/45 rounded-lg text-center text-white text-xs outline-none appearance-none">{minutes.map(m => <option key={m} value={m} className="bg-slate-900">{m}분</option>)}</select>
                        </div>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-bold text-white flex items-center gap-2"><Sun size={14} className="text-purple-400" /> 휴무 형태</label>
                    <div className="flex gap-2">
                        {['주말', '공휴일', '협의'].map(opt => (
                            <button 
                                key={opt} 
                                onClick={() => handleHolidayClick(opt)} 
                                className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${employerHoliday.includes(opt) ? 'bg-slate-600/35 border-white/45 text-white/90' : 'bg-black/40 border-white/45 text-white/30'}`}
                            >
                                {opt}
                            </button>
                        ))}
                        <button 
                            onClick={() => setIsUrgent(!isUrgent)}
                            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${isUrgent ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.3)]' : 'bg-black/40 border-white/45 text-white/30'}`}
                        >
                            <Zap size={12} className={isUrgent ? "fill-rose-400" : ""} /> 긴급
                        </button>
                    </div>
                </div>
              </div>

              {/* BOX 4: 업종 선택 + 고용 형태 (근무지 주소 제거) */}
              <div className={`${regSectionCls} ${isAlbaPage ? 'space-y-3' : 'space-y-4'} box-border overflow-hidden`}>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-white flex items-center gap-2"><Building2 size={14} className="text-purple-400" /> 업종 선택</label>
                    <div className="grid gap-2 min-w-0" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                        {JOB_CATEGORIES.map(cat => (
                            <button 
                                key={cat.value} 
                                onClick={() => setEmployerCategory(cat.label)}
                                className={`flex flex-col items-center justify-center gap-1.5 p-2 rounded-lg border transition-all ${employerCategory === cat.label ? 'bg-slate-600/35 border-white/45 text-white/90' : 'bg-black/20 border-white/40 text-white/30'}`}
                            >
                                <cat.icon size={18} />
                                <span className="text-[9px] font-bold">{cat.label}</span>
                            </button>
                        ))}
                    </div>
                  </div>
                  <div className="space-y-2 min-w-0">
                    <label className="text-xs font-bold text-white flex items-center gap-2"><FileText size={14} className="text-purple-400" /> 고용 형태</label>
                    <div className="relative min-w-0">
                        {isDailyPage ? (
                            <div className="w-full h-10 bg-black/40 border border-white/45 rounded-lg px-3 text-white text-xs flex items-center text-white/50">일당 (고정)</div>
                        ) : isAlbaPage ? (
                            <div className="w-full h-10 bg-black/40 border border-white/45 rounded-lg px-3 text-white text-xs flex items-center text-white/50">아르바이트 (고정)</div>
                        ) : (
                            <>
                                <select value={employerEmpType} onChange={(e) => setEmployerEmpType(e.target.value)} className={`w-full h-10 bg-black/40 border border-white/45 rounded-lg px-3 text-white text-xs outline-none appearance-none ${borderFocusColor}`}>
                                    {employerEmpOptions.map(t => <option key={t} value={t} className="bg-slate-900">{t}</option>)}
                                </select>
                                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
                            </>
                        )}
                    </div>
                  </div>
              </div>

              {/* BOX 5: 메시지 & 급여 */}
              <div className={`${regSectionCls} ${isAlbaPage ? 'space-y-3' : 'space-y-4'} box-border overflow-hidden`}>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-white flex items-center gap-2"><MessageSquare size={14} className="text-purple-400" /> 간단 메시지 (20자 이내)</label>
                    <div className="relative">
                        <input type="text" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 20))} placeholder="20자 이내 입력" className={`w-full min-w-0 h-12 bg-black/40 border border-white/45 rounded-xl pl-4 pr-16 text-white text-sm outline-none transition-colors ${borderFocusColor}`} />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 text-[10px] font-mono">{message.length}/20</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-white flex items-center gap-2">
                            <DollarSign size={14} className="text-purple-400" /> {isDailyPage ? '급여 (일당)' : (isAlbaPage ? '급여방식' : (isRecruitPage ? '급여형태' : '급여 (월급)'))}
                        </label>
                        {!isDailyPage && !isAlbaPage && !isRecruitPage && (
                            <label className="flex items-center gap-2 cursor-pointer">
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isPayNegotiable ? REG_CHK_ON : 'border-white/40'}`}>{isPayNegotiable && <Check size={10} className="text-white" />}</div>
                                <input type="checkbox" checked={isPayNegotiable} onChange={(e) => setIsPayNegotiable(e.target.checked)} className="hidden" />
                                <span className="text-[10px] text-white font-bold">협의</span>
                            </label>
                        )}
                    </div>
                    {isRecruitPage && (
                        <div className={`grid gap-2 ${isRecruitRegisterPage ? 'grid-cols-3' : 'grid-cols-3'}`}>
                            {(['월급', '연봉', '협의'] as const).map(opt => (
                                <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setRecruitPayType(opt)}
                                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                                      recruitPayType === opt
                                        ? 'bg-slate-600/35 border-white/45 text-white/90'
                                        : 'bg-black/40 border-white/45 text-white/40'
                                    }`}
                                >
                                    {opt}
                                </button>
                            ))}
                        </div>
                    )}
                    {isAlbaPage && (
                        <div className="grid grid-cols-4 gap-2">
                            {(['시급', '주급', '월급', '협의'] as const).map(opt => (
                                <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setPayMethod(opt)}
                                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${payMethod === opt ? 'bg-slate-600/35 border-white/45 text-white/90' : 'bg-black/40 border-white/45 text-white/40'}`}
                                >
                                    {opt}
                                </button>
                            ))}
                        </div>
                    )}
                    {!(isRecruitPage ? recruitPayType === '협의' : isPayNegotiable) && (
                        <div className={`relative w-full ${isAlbaPage && payMethod === '협의' ? 'opacity-40 pointer-events-none' : ''}`}>
                            <input 
                                type="text" 
                                value={amount} 
                                onChange={handleAmountChange} 
                                placeholder={isRecruitPage && recruitPayType === '연봉' ? '연봉 금액 (최대 십억 원)' : '금액 입력'} 
                                className={`${regInputCls} block pl-4 pr-12 text-right`} 
                                disabled={isAlbaPage && payMethod === '협의'}
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 text-xs font-bold">원</span>
                        </div>
                    )}
                  </div>
              </div>

            </div>
          ) : null
          ) : (
            // --- WORKER FORM (Updated) ---
            <div className="space-y-6 animate-[fadeIn_0.3s_ease-out]">
                {/* 1. Category */}
                <div className={`${regSectionCls} space-y-3`}>
                    <label className="text-xs font-bold text-white flex items-center gap-2"><Briefcase size={14} className="text-cyan-400" /> 구직 희망 업종</label>
                    <div className="grid grid-cols-4 gap-2">
                        {JOB_CATEGORIES.map(cat => (
                            <button 
                                key={cat.value} 
                                onClick={() => setSelectedCategory(cat.label)}
                                className={`flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl border transition-all ${selectedCategory === cat.label ? 'bg-slate-600/35 border-white/45 text-white/90' : 'bg-black/20 border-white/40 text-white/30'}`}
                            >
                                <cat.icon size={18} />
                                <span className="text-[9px] font-bold">{cat.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* 1a. 복리후생 / 구직인원(1명 고정) / 국적 — 구인등록 BOX 1 과 동일 레이아웃 */}
                <div className={`${regSectionCls} space-y-4 box-border overflow-hidden`}>
                  <div className="grid gap-4 box-border" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                    <div className="space-y-2 col-span-2 min-w-0">
                      <label className="text-xs font-bold text-white flex items-center gap-2">
                        <ShieldCheck size={14} className="text-purple-400" /> 복리후생
                      </label>
                      <div className="flex gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleBenefitChange('insurance')}
                          className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${hasInsurance ? 'bg-purple-500/25 border-purple-400/60 text-purple-200' : 'bg-black/40 border-white/45 text-white/45'}`}
                        >
                          4대보험
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBenefitChange('severance')}
                          className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${hasSeverance ? 'bg-purple-500/25 border-purple-400/60 text-purple-200' : 'bg-black/40 border-white/45 text-white/45'}`}
                        >
                          퇴직금
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBenefitChange('none')}
                          className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${isNoneBenefit ? 'bg-slate-700/90 border-white/45 text-white' : 'bg-black/40 border-white/45 text-white/45'}`}
                        >
                          해당없음
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-white flex items-center gap-2">
                        <UsersIcon size={14} className="text-purple-400" /> 구직 인원
                      </label>
                      <div className="relative min-w-0">
                        <select
                          value={1}
                          disabled
                          aria-label="구직 인원 1명"
                          className={`w-full min-w-0 h-12 bg-black/40 border border-white/45 rounded-xl px-4 text-white text-sm outline-none appearance-none opacity-90 ${borderFocusColor}`}
                        >
                          <option value={1} className="bg-slate-900">
                            1명
                          </option>
                        </select>
                        <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-white flex items-center gap-2">
                        <Globe size={14} className="text-purple-400" /> 국적
                      </label>
                      <div className="relative min-w-0">
                        <select
                          value={nationality === '외국인' ? '외국인' : '내국인'}
                          onChange={(e) => setNationality(e.target.value as '내국인' | '외국인')}
                          className={`w-full min-w-0 h-12 bg-black/40 border border-white/45 rounded-xl px-4 text-white text-sm outline-none appearance-none ${borderFocusColor}`}
                        >
                          {['내국인', '외국인'].map((opt) => (
                            <option key={opt} value={opt} className="bg-slate-900">
                              {opt}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1b. 등록(노출) 기간 */}
                <div className={`${regSectionCls} space-y-3`}>
                    <div className="flex justify-between items-center gap-2">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><Megaphone size={14} className="text-purple-400" /> 등록 기간 ({maxListingDays}일 고정)</label>
                        {adStartDate && adEndDate && (
                            <span className="text-[10px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0">총 {calcDays(adStartDate, adEndDate)}일간</span>
                        )}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 w-full min-w-0">
                        <div aria-disabled="true" className={`${REG_DATE_FIELD} cursor-not-allowed opacity-90 pointer-events-none`}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>{formatDateKorean(adStartDate) || '날짜 선택'}</span>
                        </div>
                        <span className="text-white/40 text-xs font-medium shrink-0">~</span>
                        <div aria-disabled="true" className={`${REG_DATE_FIELD} cursor-not-allowed opacity-90 pointer-events-none`}>
                            <Calendar size={16} className="text-cyan-400 shrink-0 relative z-[1]" />
                            <span className="flex-1 text-white text-[10px] leading-none py-2 block min-w-0 overflow-hidden whitespace-nowrap relative z-[1]" aria-hidden>{formatDateKorean(adEndDate) || '날짜 선택'}</span>
                        </div>
                    </div>
                    <p className="text-[10px] text-white/40">등록일부터 {maxListingDays}일간 자동 적용됩니다. (관리자 설정)</p>
                </div>

                {/* 2. 숙련도 — 구직 구직자만 (일당·아르바이트 구직자는 미입력·저장 안 함) */}
                {!isDailyPage && !isAlbaPage ? (
                <div className={`${regSectionCls} space-y-3`}>
                    <label className="text-xs font-bold text-white/60 flex items-center gap-2"><Award size={14} className="text-cyan-400" /> 숙련도</label>
                    <div className="flex gap-2">
                        <button onClick={() => setSkillLevel('초보')} className={`flex-1 py-2.5 rounded-xl border text-xs font-bold transition-all ${skillLevel === '초보' ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'}`}>초보 (신입)</button>
                        <button onClick={() => setSkillLevel('경력자')} className={`flex-1 py-2.5 rounded-xl border text-xs font-bold transition-all ${skillLevel === '경력자' ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'}`}>경력자</button>
                    </div>
                    {skillLevel === '경력자' && (
                        <div className="flex items-center gap-2 animate-[fadeIn_0.3s_ease-out]">
                            <div className="relative flex-1">
                                <input type="number" value={careerYear} onChange={(e) => setCareerYear(e.target.value)} className="w-full h-10 bg-black/40 border border-white/45 rounded-xl pl-3 pr-8 text-white text-xs outline-none text-center" placeholder="0" />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-white/50">년</span>
                            </div>
                            <div className="relative flex-1">
                                <input type="number" value={careerMonth} onChange={(e) => setCareerMonth(e.target.value)} className="w-full h-10 bg-black/40 border border-white/45 rounded-xl pl-3 pr-8 text-white text-xs outline-none text-center" placeholder="0" />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-white/50">개월</span>
                            </div>
                        </div>
                    )}
                </div>
                ) : null}

                {/* 3. 근무 기간(희망) */}
                <div className={`${regSectionCls} space-y-4`}>
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><Calendar size={14} className="text-cyan-400" /> 근무 기간</label>
                        <div className="flex gap-2">
                            {['6개월 이상', '1년 이상', '협의'].map(opt => (
                                <button key={opt} onClick={() => setWorkerPeriod(opt)} className={`flex-1 py-2 rounded-xl text-[10px] font-bold border transition-all ${workerPeriod === opt ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'}`}>{opt}</button>
                            ))}
                        </div>
                    </div>
                </div>
                {isJobSearchPage ? (
                    <div className={`${regSectionCls} space-y-4`}>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-white flex items-center gap-2">
                                <Palmtree size={14} className="text-cyan-400" /> 휴무 형태
                            </label>
                            <div className="flex gap-2">
                                {(['회사규정', '협의'] as const).map((opt) => (
                                    <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setWorkerHoliday(opt)}
                                        className={`flex-1 py-2 rounded-xl text-[10px] font-bold border transition-all ${
                                            workerHoliday === opt ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'
                                        }`}
                                    >
                                        {opt}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : null}
                {showCommuteYmdWorker ? (
                    isJobSearchPage ? renderJobSeekerCommuteSection() : (
                    <div className={`${regSectionCls} space-y-3`}>
                        {renderCommuteYmdSection()}
                    </div>
                    )
                ) : null}
                <div className={`${regSectionCls} space-y-4`}>
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><Clock size={14} className="text-cyan-400" /> 근무 시간</label>
                        <div className="flex gap-2">
                            {['회사규정', '협의'].map(opt => (
                                <button key={opt} onClick={() => setWorkerTime(opt)} className={`flex-1 py-2 rounded-xl text-[10px] font-bold border transition-all ${workerTime === opt ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'}`}>{opt}</button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* 4. Salary & Message (구직: 고용형태·출근가능일자 제외) */}
                <div className={`${regSectionCls} space-y-4`}>
                    {!isJobSearchPage ? (
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><FileText size={14} className="text-cyan-400" /> 근무 형태 (고용형태)</label>
                        <div className={workerEmpOptions.length >= 4 ? 'grid grid-cols-2 gap-2' : 'flex gap-2'}>
                            {workerEmpOptions.map(opt => (
                                <button key={opt} onClick={() => setWorkerEmpType(opt)} className={`${workerEmpOptions.length >= 4 ? '' : 'flex-1'} py-2 rounded-xl text-[10px] font-bold border transition-all ${workerEmpType === opt ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-black/40 border-white/45 text-white/40'}`}>{opt}</button>
                            ))}
                        </div>
                    </div>
                    ) : null}

                    <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs font-bold text-white flex items-center gap-2"><DollarSign size={14} className="text-cyan-400" /> 급여형태 (월급)</label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isPayNegotiable ? 'bg-cyan-500 border-cyan-500' : 'border-white/40'}`}>{isPayNegotiable && <Check size={10} className="text-white" />}</div>
                                <input type="checkbox" checked={isPayNegotiable} onChange={(e) => setIsPayNegotiable(e.target.checked)} className="hidden" />
                                <span className="text-[10px] text-white font-bold">협의</span>
                            </label>
                        </div>
                        <div className="relative">
                            <input type="text" value={amount} onChange={handleAmountChange} placeholder="금액 입력" className="w-full h-12 bg-black/40 border border-white/45 rounded-xl pl-4 pr-10 text-white text-sm outline-none transition-colors text-right focus:border-cyan-500" />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 text-xs font-bold">원</span>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-bold text-white flex items-center gap-2"><MessageSquare size={14} className="text-cyan-400" /> 개인 메시지 (20자 이내)</label>
                        <div className="relative">
                            <input type="text" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 20))} placeholder="예: 성실하게 일하겠습니다." className="w-full h-12 bg-black/40 border border-white/45 rounded-xl pl-4 pr-16 text-white text-sm outline-none transition-colors focus:border-cyan-500" />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 text-[10px] font-mono">{message.length}/20</span>
                        </div>
                    </div>
                </div>

            </div>
          )}

          </>
          )}

        </div>

        {registerShellReady ? (
          <RegisterFormFooter
            onCancel={onClose}
            onSubmit={handleSubmit}
            isValid={isFormValid}
            isSubmitting={isSubmitting}
            isEditing={isEditing}
            accent={isRecruitRegisterPage ? 'violet' : 'cyan'}
            onDelete={isEditing && onDelete ? handleDeleteWrapper : undefined}
          />
        ) : null}

      </div>

      <AddressSearchModal
        isOpen={closureAddressSearchOpen}
        onClose={() => setClosureAddressSearchOpen(false)}
        onComplete={(result) => {
          applyClosureDestinationAddressResult(result);
          window.setTimeout(() => setClosureAddressSearchOpen(false), 0);
        }}
      />

      <AddressSearchModal
        isOpen={recruitWorkAddressSearchOpen}
        onClose={() => setRecruitWorkAddressSearchOpen(false)}
        onComplete={handleRecruitWorkAddressComplete}
      />



      {/* 한국어 달력 모달 */}
      {activeCalendar && (
        <div className="absolute inset-0 z-[220] flex items-center justify-center bg-black/60" onClick={closeCalendar}>
          <div className="w-[340px] max-w-[94vw] rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-slate-900 to-slate-950 p-4 shadow-[0_20px_60px_rgba(6,182,212,0.18)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <button type="button" onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))} className="w-9 h-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10">‹</button>
              <div className="text-sm font-semibold text-white tracking-wide">{calendarYear}년 {calendarMonthIndex + 1}월</div>
              <button type="button" onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))} className="w-9 h-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10">›</button>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] text-white/60 mb-2">
              {weekdayLabels.map((d) => (
                <div key={d} className={d === '일' ? 'text-red-300/80' : d === '토' ? 'text-blue-300/80' : ''}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center h-[264px]">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`empty-${i}`} className="h-8" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const iso = toISODate(new Date(calendarYear, calendarMonthIndex, day));
                const disabled = !isSelectable(iso);
                const selected = iso === selectedCalendarValue;
                const today = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={disabled}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (disabled) return;
                      applyCalendarDate(iso);
                    }}
                    className={`h-8 rounded-lg text-xs transition-colors ${selected ? 'bg-cyan-500 text-white' : today ? 'bg-white/10 text-white' : 'text-white/80'} ${disabled ? 'opacity-30 cursor-not-allowed' : 'hover:bg-white/10'}`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {calendarConstraints.requiresStart && (
              <p className="text-[11px] text-amber-300/90 mt-3">시작일을 먼저 선택해주세요.</p>
            )}

            <div className="flex items-center justify-between mt-3">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (isSelectable(todayIso)) applyCalendarDate(todayIso);
                }}
                className="text-xs text-cyan-300 hover:text-cyan-200"
              >
                오늘
              </button>
              <button type="button" onClick={clearCalendarValue} className="text-xs text-white/60 hover:text-white">지우기</button>
            </div>
          </div>
        </div>
      )}
      
      <style dangerouslySetInnerHTML={{ __html: `
          @keyframes shine { 0% { background-position: 0% 50%; } 100% { background-position: 100% 50%; } }
          /* 날짜 표시: 박스 안에서만 보이도록 */
      `}} />
    </div>
  );

  if (typeof document === 'undefined') return null;
  const portalEl = document.getElementById('ilkkun-portal-root') ?? document.body;
  return createPortal(modalUi, portalEl);
};

export default GujikRegisterModal;
