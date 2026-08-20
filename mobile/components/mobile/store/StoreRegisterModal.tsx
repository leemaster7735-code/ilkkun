
import React, { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { X, Briefcase, User, Clock, Calendar, Globe, DollarSign, Check, ChevronDown, MessageSquare, Users as UsersIcon, ShieldCheck, Award, Sun, MapPin, Building2, FileText, Zap, Megaphone, Store, Camera, Palmtree } from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';
import {
  RECRUIT_REGISTER_MEMBER_PHOTO_BOX,
  RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_BOX,
} from '../constants/recruitMemberPhotoLayout';
import { UserRole, isSuperAdmin } from '../../../types';
import { JOB_CATEGORIES } from '../data/jobData';
import { getItemId } from '../utils/itemHelpers';
import {
  getJobDetail as getStoreTransferJobDetail,
  usersRepo,
} from '../../../services/storeTransfer/storeTransferRepoAccess';
import {
  resolveListingChargeForNewPost,
  shouldKeepRegisterModalOpen,
  loadMemberProfile,
  readCurrentLoginId,
  loadPointBalance,
  savePointBalance,
  getListingRuleForPageTitle,
  pageTitleToListingCategoryKey,
  subscribeListingDuration,
  getMaxAdEndIsoForStart,
  autoListingPeriodForStart,
  generateListingReceiptNo,
} from '../../../services/storeTransfer/storeTransferPlatform';
import { requestFeePaymentPrompt } from '../../../services/storeTransfer/storeTransferPlatform';
import { inferProductNameFromImage } from '../../../services/productNameVisionService';
import {
  isClosureAuctionSubPageTitle,
  defaultAuctionEndSameDayAsStart,
  defaultProductSaleEndFromStart,
  type AuctionProductKind,
} from '../../../utils/closureAuctionPage';
import { readStorePropertyFieldsFromRow } from '../common/storePropertyListingDisplay';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { getApiBaseUrl } from '../../../services/api/apiConfig';
import { resolveBackendMediaUrl } from '../../../services/api/mediaUrl';
import { getStoredAccessToken } from '../../../services/api/authToken';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../constants/mapUi';
import JobLocationMap from '../../common/map/JobLocationMap';
import AddressSearchModal, {
  type AddressSearchResult,
  parseAddressSearchForRegister,
  mergeAddressDetailExtra,
  normalizeRegisterAddressPayload,
} from '../modals/AddressSearchModal';
import { tryGeocodeAddress } from '../../../services/map/leafletFallbackService';
import { getCoordsFromAddress } from '../../../services/map/naverMapService';
import { PAGE_REGISTER_ROLE } from '../config/mobileMenu';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  REG_CHK_ON,
  REG_DATE_FIELD,
  REG_DATE_ROW,
  REG_INSET,
  REG_INPUT,
  REG_INPUT_FOCUS,
  REG_LABEL,
  REG_MEMBER_RATING,
  REG_SECTION_PANEL,
  REG_SECTION_TITLE,
  REG_FORM_BODY,
  RegisterAddressBlock,
  RegisterFormFooter,
} from '../common/registerFormUi';
import { REGISTER_MODAL_OVERLAY_CLASS } from '../common/registerModalUi';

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

/** 심부름 수행일(시작일) + 12시간제 시각 → 로컬 Date (오전 12=0시, 오후 12=12시) */
function combineErrandTaskLocalDateTime(
  isoDate: string,
  ampm: '오전' | '오후',
  hour12: string,
  minute: string
): Date | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, mo, d] = isoDate.split('-').map(Number);
  const h12 = parseInt(String(hour12 || '').replace(/\D/g, ''), 10);
  const mi = parseInt(String(minute || '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12 || !Number.isFinite(mi) || mi < 0 || mi > 59) return null;
  let h24 = h12;
  if (ampm === '오전') {
    if (h12 === 12) h24 = 0;
  } else {
    if (h12 !== 12) h24 = h12 + 12;
  }
  return new Date(y, mo - 1, d, h24, mi, 0, 0);
}

function isRecruitMenuPageTitle(t: string): boolean {
  return t === '구인' || t === '구직' || t === '일당' || t === '아르바이트';
}

export interface StoreRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole | null;
  userName: string;
  onRegister: (data: any) => void | Promise<void>;
  onRegisterSuccess?: () => void;
  onRegisterError?: (error: unknown) => void;
  onDelete?: (id: string | number) => void;
  initialData?: any;
  pageTitle?: string;
  /** 메뉴별 상세 조회 — 점포임대는 leaseRepoAccess.getJobDetail 전달 */
  loadJobDetail?: (id: string) => Promise<Record<string, unknown>>;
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

function normalizeStoreAmountInput(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

function isStoreAmountValid(value: string): boolean {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits === '') return false;
  const n = Number(digits);
  return Number.isFinite(n) && n >= 0;
}

const storeAmountInputCls =
  'w-full min-w-0 max-w-full h-11 px-3 rounded-xl border border-yellow-400 bg-black/40 text-white text-sm placeholder:text-[10px] placeholder:text-white/30 outline-none focus:border-yellow-300/80';

function StoreAmountField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0 w-full space-y-1.5">
      <label className="text-[11px] font-bold text-white/75">{label}</label>
      <input
        type="text"
        inputMode="numeric"
        value={formatNumberWithComma(value)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        placeholder="0"
        className={storeAmountInputCls}
      />
    </div>
  );
}

function StoreContractAmountBox({
  title,
  shellClass,
  titleClass,
  children,
}: {
  title: string;
  shellClass: string;
  titleClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`w-full min-w-0 max-w-full box-border border-t-2 py-4 space-y-3 ${shellClass}`}>
      <h4 className={`text-base font-bold tracking-tight ilkkun-brand-gugi ${titleClass}`}>{title}</h4>
      <div className="grid w-full min-w-0 max-w-full grid-cols-2 gap-x-3 gap-y-3">{children}</div>
    </div>
  );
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

/** 구인 수정 — 목록 캐시는 `address` 를 빼므로 단건 조회로 채움 */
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

const StoreRegisterModal: React.FC<StoreRegisterModalProps> = ({
    isOpen,
    onClose,
    userRole,
    userName,
    onRegister,
    onRegisterSuccess,
    onRegisterError,
    onDelete,
    initialData,
    pageTitle,
    loadJobDetail = getStoreTransferJobDetail,
}) => {
  const mode = 'job';
  const isEmployerMode = true;
  const isSeekerMode = false;
  const isDailyPage = false;
  const isAlbaPage = false;
  const isErrandPage = false;
  
  if (isRecruitMenuPageTitle(String(pageTitle || ''))) {
    if (process.env.NODE_ENV === 'development') {
      console.error(
        '[StoreRegisterModal] 구인·구직·일당·아르바이트는 메뉴별 RegisterModal 을 사용하세요.',
        pageTitle,
      );
    }
    return null;
  }
  // --- Common State ---
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** 같은 등록 시도의 결제 재시도는 같은 키 → 서버가 1회만 차감 */
  const listingFeeTargetKeyRef = useRef<string>('');
  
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

  const [workPlace, setWorkPlace] = useState('');
  /** 구인등록 면접·주소 — 다음 우편번호 검색 + 상세(2줄) */
  const [recruitWorkZonecode, setRecruitWorkZonecode] = useState('');
  const [recruitWorkRoad, setRecruitWorkRoad] = useState('');
  const [recruitWorkDetail, setRecruitWorkDetail] = useState('');
  const [recruitWorkAddressSearchOpen, setRecruitWorkAddressSearchOpen] = useState(false);
  /** 심부름: 수행 기간·출발/도착 주소·제목 */
  const [errandTaskStartDate, setErrandTaskStartDate] = useState('');
  const [errandTaskEndDate, setErrandTaskEndDate] = useState('');
  const [errandTitle, setErrandTitle] = useState('');
  const [errandDepartureRoad, setErrandDepartureRoad] = useState('');
  const [errandDepartureDetail, setErrandDepartureDetail] = useState('');
  const [errandDestinationRoad, setErrandDestinationRoad] = useState('');
  const [errandDestinationDetail, setErrandDestinationDetail] = useState('');
  const [errandDepartureZonecode, setErrandDepartureZonecode] = useState('');
  const [errandDestinationZonecode, setErrandDestinationZonecode] = useState('');
  const [errandReservation, setErrandReservation] = useState(false);
  /** 심부름 희망 시각 — 오전/오후 + 12시·분 */
  const [errandTaskTimeAmPm, setErrandTaskTimeAmPm] = useState<'오전' | '오후'>('오전');
  const [errandTaskTimeHour, setErrandTaskTimeHour] = useState('09');
  const [errandTaskTimeMinute, setErrandTaskTimeMinute] = useState('00');
  const [errandDepartureLat, setErrandDepartureLat] = useState<number | null>(null);
  const [errandDepartureLng, setErrandDepartureLng] = useState<number | null>(null);
  const [errandDestinationLat, setErrandDestinationLat] = useState<number | null>(null);
  const [errandDestinationLng, setErrandDestinationLng] = useState<number | null>(null);
  const [errandAddressPick, setErrandAddressPick] = useState<null | 'departure' | 'destination'>(null);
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

  // 부동산 전용 필드
  const [storeContractType, setStoreContractType] = useState<'매매' | '전세' | '월세'>('전세'); // 계약유형
  const [storeAreaM2, setStoreAreaM2] = useState('');
  const [storeAreaPyeong, setStoreAreaPyeong] = useState(''); // 전용면적 입력 시 자동 계산 (1평=3.3058m²)
  const [storeGasType, setStoreGasType] = useState<'도시가스' | 'LPG' | '없음'>('도시가스');
  const [storeKeyMoney, setStoreKeyMoney] = useState('');
  const [storeKeyMoneyNegotiable, setStoreKeyMoneyNegotiable] = useState(false); // 권리금 협의 체크
  const [storeSaleAmount, setStoreSaleAmount] = useState(''); // 매매 금액
  const [storeLoanAmount, setStoreLoanAmount] = useState(''); // 대출 금액 (매매)
  const [storeManagementFee, setStoreManagementFee] = useState(''); // 관리비(월)
  const [storeJeonseDeposit, setStoreJeonseDeposit] = useState('');
  const [storeDeposit, setStoreDeposit] = useState(''); // 보증금(금액) - 월세 전
  const [storeMonthlyRent, setStoreMonthlyRent] = useState('');
  const [storeMainPhoto, setStoreMainPhoto] = useState<string>(''); // 대표 매장사진 (등록 가능)
  const [storeListingTitle, setStoreListingTitle] = useState(''); // 목록·상세 제목
  const [storeExtraPhotos, setStoreExtraPhotos] = useState<string[]>([]); // 매장사진 추가 5장
  const [storeDeliveryNote, setStoreDeliveryNote] = useState(''); // 상점 소개 (100자 이내)
  const [storeExtraPhotoNotes, setStoreExtraPhotoNotes] = useState<string[]>(['', '', '', '', '']); // 추가사진별 설명 (각 100자)
  const storeMainPhotoRef = useRef<HTMLInputElement | null>(null);
  const storeExtraPhotoRefs = useRef<(HTMLInputElement | null)[]>([]);
  /** 등록 모달 본문 스크롤 — 년·월·일·달력 변경 시 뷰가 튀지 않도록 유지 */
  const modalBodyScrollRef = useRef<HTMLDivElement | null>(null);
  const handleStoreAreaM2Change = (raw: string) => {
      const cleaned = raw.replace(/[^\d.]/g, '');
      const [intPart, ...decimalParts] = cleaned.split('.');
      const normalized = decimalParts.length > 0 ? `${intPart}.${decimalParts.join('')}` : intPart;
      setStoreAreaM2(normalized);

      const m2 = parseFloat(normalized);
      if (Number.isFinite(m2) && m2 > 0) {
          setStoreAreaPyeong((m2 / 3.3058).toFixed(1));
      } else {
          setStoreAreaPyeong('');
      }
  };

  // 구인등록: 한국어 달력 모달 상태
  type CalendarField =
    | 'adStart'
    | 'adEnd'
    | 'workStart'
    | 'workEnd'
    | 'commuteStart'
    | 'commuteEnd'
    | 'interviewStart'
    | 'interviewEnd'
    | 'errandTaskStart'
    | 'errandTaskEnd';
  const [activeCalendar, setActiveCalendar] = useState<null | CalendarField>(null);
  /** 달력 적용 시점에 state 클로저가 어긋나지 않도록 마지막으로 연 타입 보관 */
  const activeCalendarRef = useRef<null | CalendarField>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());


  const [listingRulesTick, setListingRulesTick] = useState(0);
  useEffect(() => subscribeListingDuration(() => setListingRulesTick((t) => t + 1)), []);

  useEffect(() => {
    if (!isOpen) setIsSubmitting(false);
  }, [isOpen]);

  /** 구인(기업만)·구직(개인만)·일당/알바(공통) — 직접 진입·깊은 링크 시에도 역할 불일치 차단 */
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
      const defaultEnd = defaultProductSaleEndFromStart(value, adPeriodMaxDays);
      if (!adEndDate) {
          setAdEndDate(defaultEnd);
          return;
      }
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
    if (!interviewEndDate) return;
    if (interviewEndDate < v) setInterviewEndDate('');
  };

  const setInterviewEndDateValue = (iso: string) => {
    const t = toISODate(new Date());
    const minEnd = interviewStartDate && interviewStartDate > t ? interviewStartDate : t;
    setInterviewEndDate(iso < minEnd ? minEnd : iso);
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
          case 'errandTaskStart': return errandTaskStartDate;
          case 'errandTaskEnd': return errandTaskEndDate;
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
        }
        if (cal === 'commuteEnd') {
            setCommuteEndDateValue(iso);
        }
        if (cal === 'interviewStart') {
            const t = toISODate(new Date());
            setInterviewStartDateValue(iso < t ? t : iso);
        }
        if (cal === 'interviewEnd') {
            setInterviewEndDateValue(iso);
        }
        if (cal === 'errandTaskStart') {
            const t = toISODate(new Date());
            const v = iso < t ? t : iso;
            setErrandTaskStartDate(v);
            setErrandTaskEndDate((prev) => (prev && prev < v ? v : prev));
        }
        if (cal === 'errandTaskEnd') {
            const t = toISODate(new Date());
            const minEnd =
                errandTaskStartDate && errandTaskStartDate > t ? errandTaskStartDate : t;
            setErrandTaskEndDate(iso < minEnd ? minEnd : iso);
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
        if (cal === 'errandTaskStart') {
            setErrandTaskStartDate('');
            setErrandTaskEndDate('');
        }
        if (cal === 'errandTaskEnd') setErrandTaskEndDate('');
        activeCalendarRef.current = null;
        setActiveCalendar(null);
      });
      if (scrollEl) scrollEl.scrollTop = savedTop;
  };

  const todayIso = useMemo(() => toISODate(new Date()), []);

  /**
   * 심부름 「시작일자」가 *오늘*인 경우에 한해, 현재 시각 이전의 오전/오후·시·분 옵션을 비활성화합니다.
   *
   *   - 등록 폼이 열려 있는 동안 사용자가 머무는 시간이 길어질 수 있어 1분 간격으로 재계산.
   *   - 시작일자가 미래(내일 이후)이면 모든 옵션이 그대로 활성.
   *   - 시작일자가 비어 있으면(아직 미선택) 일단 전부 활성 — 날짜 선택 시 useEffect 가 다시 잡아 줌.
   *
   *   ※ 제출 시점 가드(`taskAt.getTime() <= Date.now()`)는 그대로 유지 — UI 우회·로컬 시각 변조 대비.
   */
  const [errandTimeNowTick, setErrandTimeNowTick] = useState(0);
  useEffect(() => {
    if (errandTaskStartDate !== todayIso) return;
    const id = window.setInterval(() => setErrandTimeNowTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [errandTaskStartDate, todayIso]);

  const errandTimeConstraint = useMemo(() => {
    /** errandTimeNowTick 변경 시 재계산되도록 deps 에 포함 — body 에서 참조해 ESLint exhaustive-deps 도 만족 */
    void errandTimeNowTick;
    if (!errandTaskStartDate || errandTaskStartDate !== todayIso) return null;
    const now = new Date();
    return { nowH24: now.getHours(), nowMin: now.getMinutes() };
  }, [errandTaskStartDate, todayIso, errandTimeNowTick]);

  /** 「오전/오후」 선택지 비활성 여부 — 오후 진입 후에는 「오전」 선택 불가 */
  const isErrandAmPmDisabled = (amPm: '오전' | '오후'): boolean => {
    if (!errandTimeConstraint) return false;
    return amPm === '오전' && errandTimeConstraint.nowH24 >= 12;
  };

  /** 「시」 선택지 비활성 여부 — 현재 시각보다 이전 시는 차단 */
  const isErrandHourDisabled = (h12: number, ampm: '오전' | '오후'): boolean => {
    if (!errandTimeConstraint) return false;
    const h24 = toH24(h12, ampm);
    return h24 < errandTimeConstraint.nowH24;
  };

  /** 「분」 선택지 비활성 여부 — 같은 시일 때만 현재 분 이전 차단 */
  const isErrandMinuteDisabled = (mi: number, h12: number, ampm: '오전' | '오후'): boolean => {
    if (!errandTimeConstraint) return false;
    const h24 = toH24(h12, ampm);
    if (h24 > errandTimeConstraint.nowH24) return false;
    if (h24 < errandTimeConstraint.nowH24) return true;
    return mi < errandTimeConstraint.nowMin;
  };

  /**
   * 시작일자가 *오늘*로 바뀌었거나 60초 틱이 지나며 현재 시각이 이동했을 때,
   * 이미 선택된 오전/오후·시·분이 과거가 되어버린 경우 「현재 시각 + 1분」으로 자동 보정합니다.
   * 무한 루프 방지: 새 값이 기존 state 와 다를 때만 setState.
   */
  useEffect(() => {
    if (!errandTimeConstraint) return;
    const h12now = parseInt(errandTaskTimeHour.replace(/\D/g, ''), 10);
    const minow = parseInt(errandTaskTimeMinute.replace(/\D/g, ''), 10);
    if (!Number.isFinite(h12now) || !Number.isFinite(minow)) return;
    const h24now = toH24(h12now, errandTaskTimeAmPm);
    const isPast =
      h24now < errandTimeConstraint.nowH24 ||
      (h24now === errandTimeConstraint.nowH24 && minow < errandTimeConstraint.nowMin);
    if (!isPast) return;
    /** 「현재 시각 + 1분」으로 스냅(분이 60 이상이면 시 자동 진행) */
    const bump = new Date();
    bump.setMinutes(bump.getMinutes() + 1, 0, 0);
    const bH24 = bump.getHours();
    const bMin = bump.getMinutes();
    const nextAmPm: '오전' | '오후' = bH24 >= 12 ? '오후' : '오전';
    const bH12 = bH24 === 0 ? 12 : bH24 > 12 ? bH24 - 12 : bH24;
    const nextHour = String(bH12).padStart(2, '0');
    const nextMin = String(bMin).padStart(2, '0');
    if (nextAmPm !== errandTaskTimeAmPm) setErrandTaskTimeAmPm(nextAmPm);
    if (nextHour !== errandTaskTimeHour) setErrandTaskTimeHour(nextHour);
    if (nextMin !== errandTaskTimeMinute) setErrandTaskTimeMinute(nextMin);
  }, [
    errandTimeConstraint,
    errandTaskTimeAmPm,
    errandTaskTimeHour,
    errandTaskTimeMinute,
  ]);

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
      if (activeCalendar === 'errandTaskStart') {
          return { min: todayIso, max: '', requiresStart: false };
      }
      if (activeCalendar === 'errandTaskEnd') {
          const minEnd =
              !errandTaskStartDate || errandTaskStartDate < todayIso ? todayIso : errandTaskStartDate;
          return { min: minEnd, max: '', requiresStart: false };
      }
      return { min: '', max: '', requiresStart: false };
  }, [activeCalendar, adStartDate, startDate, commuteStartDate, interviewStartDate, errandTaskStartDate, maxListingDays, adPeriodMaxDays, todayIso]);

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
  
  
  
  
  const isStoreTransferPage = true;
  const isClosureProductPage = false;
  const storeLikeLabel = '부동산';
  const storeLikeRegisterLabel = storeLikeLabel;
  const [closureProductTitle, setClosureProductTitle] = useState('');
  const [closureProductPrice, setClosureProductPrice] = useState('');
  const [closureProductDesc, setClosureProductDesc] = useState('');
  const [closureInstantPrice, setClosureInstantPrice] = useState('');
  /** 상품경매: 새상품 · 중고 · 나눔 */
  const [closureAuctionProductKind, setClosureAuctionProductKind] = useState<AuctionProductKind>('new');
  /** 상품경매 도착지 — 다음 우편번호 검색 + 상세(2줄 UI) */
  const [closureDestinationZonecode, setClosureDestinationZonecode] = useState('');
  const [closureDestinationRoad, setClosureDestinationRoad] = useState('');
  const [closureDestinationDetail, setClosureDestinationDetail] = useState('');
  const [closureAddressSearchOpen, setClosureAddressSearchOpen] = useState(false);
  const closureAddrSeedRef = useRef(false);
  const [isInferringProductTitle, setIsInferringProductTitle] = useState(false);
  const [productTitleInferNote, setProductTitleInferNote] = useState('');
  const isRecruitRegisterPage = mode === 'job' && pageTitle === '구인'; // 구인등록 페이지만 새 디자인 적용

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
  /** 부동산 — 바깥 p-4 없이 서브헤드·본문만 패딩(이중 여백으로 안쪽 박스가 좁아지는 것 방지) */
  const regSectionShellCls =
    'w-full min-w-0 max-w-full box-border rounded-xl border border-white/70 bg-gradient-to-b from-[#0e1628]/98 via-[#0a101c]/96 to-[#060910]/98 shadow-[0_10px_40px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.06)] sm:rounded-2xl';
  const regSectionTitleCls = `${REG_SECTION_TITLE} ilkkun-brand-gugi`;
  const regInputCls = `${REG_INPUT} ${REG_INPUT_FOCUS}`;
  const regInsetCls = REG_INSET;
  const regSubheadCls = 'px-4 py-3 border-b border-white/40 flex items-center gap-3 flex-wrap min-w-0';
  /** 섹션 본문 — 부모 폭 안에서만 100% (max-w-none 금지 → 가로 넘침 방지) */
  const regSectionBodyCls = 'w-full min-w-0 max-w-full box-border px-4 pb-3 pt-2';
  const regInnerPanelCls =
    'w-full min-w-0 max-w-full box-border rounded-xl border border-white/45 bg-black/30';
  /** 회원정보 — 좌 사진·우 텍스트, 앱 셸 폭에 맞춤 */
  const regMemberInfoShellCls =
    'store-reg-member-info w-full min-w-0 max-w-full box-border rounded-xl border border-purple-500/30 bg-gradient-to-b from-purple-900/20 to-slate-900/80 overflow-hidden shadow-[0_0_20px_rgba(168,85,247,0.1)] sm:rounded-2xl';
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

  /** 부동산 등록 — 상세 지도 도착지(도로명+상세 표시, 지오코딩은 도로명만) */
  const storeListingMapAddressLine = useMemo(
    () =>
      [recruitWorkRoad.trim(), recruitWorkDetail.trim()].filter(Boolean).join(' ').trim(),
    [recruitWorkRoad, recruitWorkDetail],
  );
  const storeListingGeocodeLine = useMemo(() => recruitWorkRoad.trim(), [recruitWorkRoad]);

  // Initialize form
  useEffect(() => {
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
        // 기본값 설정 (신규 등록 시) — 상품경매는 당일 마감(24시간 이내), 그 외·심부름은 PC 관리자 광고 일수
        

        // 일당·아르바이트 페이지 초기값 설정 (공통)
        if (initialData) {
            // ... (기존 데이터 로드 로직)
            setNationality((initialData.nationality as any) || '내국인');
            setHasInsurance(initialData.insurance || false);
            setHasSeverance(initialData.severance || false);
            setIsNoneBenefit(!initialData.insurance && !initialData.severance);
            setRecruitTotal(initialData.recruitTotal || 1);
            
            if (initialData.payType === '협의') {
                setIsPayNegotiable(true);
                setAmount('');
            } else {
                setIsPayNegotiable(false);
                const rawAmount = String(initialData.payAmount || '').replace(/,/g, '').replace('원', '').trim();
                setAmount(rawAmount ? Number(rawAmount).toLocaleString() : '');
            }
            if (initialData.payType === '시급' || initialData.payType === '주급' || initialData.payType === '월급' || initialData.payType === '협의') {
                setPayMethod(initialData.payType);
            }
            
            setMessage(initialData.comment || '');
            if (initialData.category) {
                setEmployerCategory(initialData.category);
                setSelectedCategory(initialData.category);
            }
            

            // 광고 기간 로드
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
                const s = readStorePropertyFieldsFromRow(initialData as Record<string, unknown>);
                setStoreContractType(s.storeContractType);
                setStoreAreaM2(s.storeAreaM2);
                setStoreAreaPyeong(s.storeAreaPyeong);
                setStoreGasType(s.storeGasType);
                setStoreKeyMoney(normalizeStoreAmountInput(s.storeKeyMoney));
                setStoreKeyMoneyNegotiable(s.storeKeyMoneyNegotiable);
                setStoreSaleAmount(normalizeStoreAmountInput(s.storeSaleAmount));
                setStoreLoanAmount(normalizeStoreAmountInput(s.storeLoanAmount));
                setStoreManagementFee(normalizeStoreAmountInput(s.storeManagementFee));
                setStoreJeonseDeposit(normalizeStoreAmountInput(s.storeJeonseDeposit));
                setStoreDeposit(normalizeStoreAmountInput(s.storeDeposit));
                setStoreMonthlyRent(normalizeStoreAmountInput(s.storeMonthlyRent));
                if (s.storeMainPhoto) setStoreMainPhoto(s.storeMainPhoto);
                setStoreListingTitle(s.storeListingTitle);
                setStoreExtraPhotos(s.storeExtraPhotos);
                setStoreExtraPhotoNotes(s.storeExtraPhotoNotes);
                setStoreDeliveryNote(s.storeDeliveryNote);
                setIsUrgent(s.isUrgent);
                if (s.adStartDate) setAdStartDate(s.adStartDate);
                if (s.adEndDate) setAdEndDate(s.adEndDate);
                const rw = recruitWorkFieldsFromRow(initialData as Record<string, unknown>);
                setRecruitWorkZonecode(rw.zonecode);
                setRecruitWorkRoad(rw.road);
                setRecruitWorkDetail(rw.detail);
            }

            // [Worker] Load Period
            if (initialData.period) {
                if (initialData.period.includes('6개월')) setWorkerPeriod('6개월 이상');
                else if (initialData.period.includes('1년')) setWorkerPeriod('1년 이상');
                else setWorkerPeriod('협의');
            }

            const periodStr = initialData.period || '';
            // [Worker] Load Time
            if (initialData.workTime) {
                if (initialData.workTime.includes('규정')) setWorkerTime('회사규정');
                else setWorkerTime('협의');
            }

            {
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
            setWorkPlace(mode === 'job' && !isErrandPage && pageTitle !== '구인' ? '서울 강남구 역삼동 테헤란로 123 427호 팁스타운 (가입주소)' : '');
            setRecruitWorkZonecode('');
            setRecruitWorkRoad('');
            setRecruitWorkDetail('');
            setEmployerCategory('건설·현장');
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
            setSelectedCategory('건설·현장');
            {
                            setStoreContractType('전세');
                            setStoreAreaM2('');
                            setStoreAreaPyeong('');
                            setStoreGasType('도시가스');
                            setStoreKeyMoney('0');
                            setStoreKeyMoneyNegotiable(false);
                            setStoreSaleAmount('0');
                            setStoreLoanAmount('0');
                            setStoreManagementFee('0');
                            setStoreJeonseDeposit('0');
                            setStoreDeposit('0');
                            setStoreMonthlyRent('0');
                            setStoreMainPhoto('');
                            setStoreListingTitle('');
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
            if (isStoreTransferPage) {
                const todayStr = toISODate(new Date());
                setAdStartDate(todayStr);
                setAdEndDate(defaultProductSaleEndFromStart(todayStr, maxListingDays));
            } else {
                setAdStartDate('');
                setAdEndDate('');
            }
        }
    }
  }, [isOpen, initialData, mode, pageTitle, isWorker, isDailyPage, isErrandPage, userRole, userName, isStoreTransferPage, maxListingDays]);

  /** 수정: 목록 API 는 일부 필드를 빼므로 단건 조회로 상점·임대 필드 복원 */
  useEffect(() => {
    if (!isOpen || !initialData) return;
    const id = String(getItemId(initialData)).trim();
    if (!id) return;
    let cancelled = false;
    void (async () => {
      try {
        const full = await loadJobDetail(id);
        if (cancelled || !full) return;
        const s = readStorePropertyFieldsFromRow(full as Record<string, unknown>);
        setStoreContractType(s.storeContractType);
        setStoreAreaM2(s.storeAreaM2);
        setStoreAreaPyeong(s.storeAreaPyeong);
        setStoreGasType(s.storeGasType);
        setStoreKeyMoney(normalizeStoreAmountInput(s.storeKeyMoney));
        setStoreKeyMoneyNegotiable(s.storeKeyMoneyNegotiable);
        setStoreSaleAmount(normalizeStoreAmountInput(s.storeSaleAmount));
        setStoreLoanAmount(normalizeStoreAmountInput(s.storeLoanAmount));
        setStoreManagementFee(normalizeStoreAmountInput(s.storeManagementFee));
        setStoreJeonseDeposit(normalizeStoreAmountInput(s.storeJeonseDeposit));
        setStoreDeposit(normalizeStoreAmountInput(s.storeDeposit));
        setStoreMonthlyRent(normalizeStoreAmountInput(s.storeMonthlyRent));
        if (s.storeMainPhoto) setStoreMainPhoto(s.storeMainPhoto);
        setStoreListingTitle(s.storeListingTitle);
        setStoreExtraPhotos(s.storeExtraPhotos);
        setStoreExtraPhotoNotes(s.storeExtraPhotoNotes);
        setStoreDeliveryNote(s.storeDeliveryNote);
        setIsUrgent(s.isUrgent);
        if (s.adStartDate) setAdStartDate(s.adStartDate);
        if (s.adEndDate) setAdEndDate(s.adEndDate);
        const rw = recruitWorkFieldsFromRow(full as Record<string, unknown>);
        setRecruitWorkZonecode(rw.zonecode);
        setRecruitWorkRoad(rw.road);
        setRecruitWorkDetail(rw.detail);
      } catch {
        /* 목록·로컬 파싱 값 유지 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialData, loadJobDetail]);

  useEffect(() => {
    if (!isOpen) {
      closureAddrSeedRef.current = false;
      return;
    }
    return;
    if (closureAddrSeedRef.current) return;
    if (!myInfo?.address) return;
    const cleaned = String(myInfo.address).replace(/\s*\(내\s*위치\)\s*/gi, '').trim();
    if (!cleaned) return;
    setClosureDestinationZonecode('');
    setClosureDestinationRoad(cleaned);
    setClosureDestinationDetail('');
    closureAddrSeedRef.current = true;
  }, [isOpen, isClosureProductPage, initialData, myInfo?.address]);

  useEffect(() => {
    if (!isOpen || !adStartDate) return;
    const maxIso = getMaxAdEndIsoForStart(adStartDate, adPeriodMaxDays);
    if (maxIso && adEndDate && adEndDate > maxIso) setAdEndDate(maxIso);
  }, [adPeriodMaxDays, isOpen, adStartDate, adEndDate]);

  /** 등록기간은 PC 관리자(등록비관리) 고정 — 신규 등록은 등록일부터 N일 자동, 수정은 저장값 유지 */
  useEffect(() => {
    if (!isOpen || !isStoreTransferPage || initialData) return;
    const auto = autoListingPeriodForStart('', maxListingDays);
    const nextEnd =
      maxListingDays <= 1
        ? auto.startIso
        : defaultProductSaleEndFromStart(auto.startIso, maxListingDays);
    if (adStartDate !== auto.startIso) setAdStartDate(auto.startIso);
    if (adEndDate !== nextEnd) setAdEndDate(nextEnd);
  }, [isOpen, isStoreTransferPage, initialData, maxListingDays, adStartDate, adEndDate]);

  useEffect(() => {
    if (!isOpen) {
      activeCalendarRef.current = null;
      setActiveCalendar(null);
    }
  }, [isOpen]);

  /** 심부름 모달: WebView에서 첫 포커스가 select/달력 트리거로 잡히는 경우 보완 — 열릴 때 오버레이·포커스 정리 */
  useEffect(() => {
    return;
    activeCalendarRef.current = null;
    setActiveCalendar(null);
    const t = window.setTimeout(() => {
      const root = modalBodyScrollRef.current;
      const ae = document.activeElement;
      if (root && ae instanceof HTMLElement && root.contains(ae)) {
        ae.blur();
      }
    }, 80);
    return () => window.clearTimeout(t);
  }, [isOpen, isErrandPage]);

  
  const borderFocusColor = REG_INPUT_FOCUS;
  const isEditing = !!initialData;

  // 페이지별 고용형태 옵션 고정
  
  const isJobSearchPage = true;

  const employerEmpOptions = ['정규직', '계약직'];

  const workerEmpOptions = ['정규직', '계약직'];

  // [수정] 날짜 비활성화 조건: 상시모집, 협의, 3개월이상, 6개월이상 중 하나라도 체크되면 true
  const isDateDisabled = isPeriodAlways || isPeriodNegotiable || periodDuration !== 'none';

  /** 구인·일당·아르바이트(고용주) / 구직·일당·아르바이트(구직자) 출근 년월일 */
  const showCommuteYmdEmployer =
    false;
  const showCommuteYmdWorker = !isEmployerMode && (isDailyPage || isAlbaPage);
  const hasCommuteInput = isCommuteFullyNegotiable || isCommuteEndNegotiable || !!commuteStartDate || !!commuteEndDate;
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
      const commuteDateLabel = '출근 일자';
      showAppAlert(`${commuteDateLabel}는 오늘(당일) 이전으로 선택할 수 없습니다.`);
      if (scrollEl) scrollEl.scrollTop = savedTop;
      return;
    }
    flushSync(() => {
      if (which === 'start') {
        setCommuteStartDateValue(next);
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

  /**
   * 심부름은 「당일만」 등록 — 시작/종료 날짜는 항상 오늘로 고정합니다.
   * 등록 폼이 열려 있는 동안(자정 통과 등) 오늘이 바뀌면 errandTaskStart/End 를 오늘로 재정렬합니다.
   */
  useEffect(() => {
    return;
    if (errandTaskStartDate !== todayIso) setErrandTaskStartDate(todayIso);
    if (errandTaskEndDate !== todayIso) setErrandTaskEndDate(todayIso);
  }, [isErrandPage, todayIso, errandTaskStartDate, errandTaskEndDate]);

  /** text-sm: 숫자 한 단계 작게. 협의 해제 시에만 변경 반영 */
  const commuteYmdSelectCls = `h-10 min-w-[3.75rem] flex-1 max-w-none bg-black/45 border border-white/45 rounded-lg px-1 text-white text-sm leading-tight outline-none appearance-none ${borderFocusColor}`;
  const errandYmdSelectCls = `h-10 min-w-[3.75rem] flex-1 max-w-none bg-black/45 border border-white/45 rounded-lg px-1 text-white text-sm leading-tight outline-none appearance-none ${borderFocusColor}`;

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
            <Calendar size={18} className={'text-purple-300'} />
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
              <Calendar size={18} className={'text-purple-300'} />
            </button>
          </div>
        </div>
      );
    };

    const showCommuteDaysSummary =
      commuteStartDate && commuteEndDate && !isCommuteEndNegotiable && !isCommuteFullyNegotiable;

    return (
      <div className="space-y-3 w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            className={`text-xs font-bold flex items-center gap-2 ${isEmployerMode ? 'text-white/70' : 'text-white/70'}`}
          >
            <Calendar size={14} className={'text-purple-400'} />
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

  /** 구인등록 전용 — 출근가능일자(협의·단일일) + 출근주소 + 면접(상호 배타) */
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
      {
                // [부동산] 부동산 전용 유효성: 사업자명·주소는 myInfo, 나머지는 선택
                {
                              const hasBusinessName = !!(myInfo && ((myInfo as any).storeName || (myInfo as any).businessName || myInfo.name));
                              const hasListingAddress = !!recruitWorkRoad.trim();
                              const hasMainPhoto = !!storeMainPhoto;
                              const hasGasType = !!storeGasType;
                              const hasArea = Number(String(storeAreaM2 || '').replace(/[^\d.]/g, '')) > 0 && Number(String(storeAreaPyeong || '').replace(/[^\d.]/g, '')) > 0;
                              const hasContractType = !!storeContractType;
                              const hasContractAmounts =
                                  storeContractType === '매매'
                                      ? isStoreAmountValid(storeLoanAmount) && isStoreAmountValid(storeSaleAmount)
                                      : storeContractType === '전세'
                                          ? isStoreAmountValid(storeManagementFee) &&
                                            isStoreAmountValid(storeKeyMoney) &&
                                            isStoreAmountValid(storeJeonseDeposit)
                                          : isStoreAmountValid(storeManagementFee) &&
                                            isStoreAmountValid(storeKeyMoney) &&
                                            isStoreAmountValid(storeDeposit) &&
                                            isStoreAmountValid(storeMonthlyRent);
                              const hasDescription = storeDeliveryNote.trim().length > 0;
                              const hasListingTitle = storeListingTitle.trim().length > 0;
                              const isAdOk =
                                  !!(adStartDate && adEndDate) &&
                                  calcDays(adStartDate, adEndDate) <= maxListingDays;
                              return hasBusinessName && hasListingAddress && hasMainPhoto && hasGasType && hasArea && hasContractType && hasContractAmounts && hasListingTitle && hasDescription && isAdOk;
                          }
                // 구인(Employer) 유효성 검사
                const isPeriodValid =
                    isPeriodAlways ||
                    isPeriodNegotiable ||
                    periodDuration !== 'none' ||
                    isLongTerm ||
                    (!!startDate && !!endDate && startDate >= todayIso && endDate >= todayIso);
                const isAdPeriodValid =
                    !!(adStartDate && adEndDate) && calcDays(adStartDate, adEndDate) <= adPeriodMaxDays;
                const isPayValid = ((isPayNegotiable || (amount && amount.length > 0)));
                const isMessageValid = message.trim().length > 0;
                const recruitAddressLine = formatClosureAuctionAddressForPayload(
                  recruitWorkZonecode,
                  recruitWorkRoad,
                  recruitWorkDetail,
                ).trim();
                const isWorkPlaceValid = workPlace.trim().length > 0;
                const commuteEndOk =
                    (!!commuteEndDate && commuteEndDate >= todayIso) || isCommuteEndNegotiable;
                const commuteEmployerOk = !showCommuteYmdEmployer ||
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
                const isCommuteInterviewExclusive = !showCommuteYmdEmployer || !( hasInterviewInput);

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
            }
  }, [
      isEmployerMode,
      isErrandPage,
      isStoreTransferPage, isClosureProductPage,
      myInfo, storeMainPhoto, storeListingTitle, storeDeliveryNote, storeGasType, storeAreaM2, storeAreaPyeong, storeContractType, storeSaleAmount, storeLoanAmount, storeManagementFee, storeJeonseDeposit, storeKeyMoney, storeDeposit, storeMonthlyRent,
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
      errandTaskStartDate,
      errandTaskEndDate,
      errandTaskTimeAmPm,
      errandTaskTimeHour,
      errandTaskTimeMinute,
      errandTitle,
      errandDepartureRoad,
      errandDepartureDetail,
      errandDestinationRoad,
      errandDestinationDetail,
      isDailyPage,
      isAlbaPage,
      skillLevel, careerYear, careerMonth,
      showCommuteYmdWorker,
      showCommuteYmdEmployer,
            hasInterviewInput,
      isCommuteEndNegotiable,
      isCommuteFullyNegotiable,
      commuteStartDate,
      commuteEndDate,
      interviewStartDate,
      interviewEndDate,
      todayIso,
  ]);

  if (!isOpen) return null;

  const handleBenefitChange = (type: 'insurance' | 'severance' | 'none') => {
      // [수정] 일당 페이지에서 개인회원(Worker)은 변경 불가 (최고관리자 제외)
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
        7;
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

  /**
   * 신규 등록 — 관리자 등록비관리에 금액이 있으면 **결제창에서 포인트 결제**가 끝나야 등록한다.
   * 서버가 금액을 계산·차감하고 결제 id 를 주며, 등록 본문의 `feeChargeId` 로 서버 게이트를 통과한다.
   */
  const chargeListingFeeIfNewPost = async (): Promise<{ ok: boolean; chargeId?: string }> => {
    if (getItemId(initialData)) return { ok: true };
    /** 구인·구직·일당·아르바이트 — 각 메뉴 컨테이너 payment_gate 에서만 결제 */
    if (isRecruitMenuPageTitle(pageTitle)) return { ok: true };
    const resolved = await resolveListingChargeForNewPost(pageTitle);
    const total = Math.max(0, Math.floor(Number(resolved.chargeFeeWon) || 0));
    if (total <= 0) return { ok: true };
    const categoryKey =
      resolved.categoryKey || pageTitleToListingCategoryKey(pageTitle) || String(pageTitle || '');
    if (!categoryKey) return { ok: true };
    if (!listingFeeTargetKeyRef.current) {
      listingFeeTargetKeyRef.current = `reg_${categoryKey}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
    }
    const res = await requestFeePaymentPrompt({
      kind: 'listing',
      menuKey: categoryKey,
      targetId: listingFeeTargetKeyRef.current,
      title: `${categoryKey}등록결제`,
      subtitle: `${categoryKey} 페이지에 등록합니다. 건당등록비 결제가 완료되면 등록됩니다.`,
      supplyWon: Math.max(0, Math.floor(Number(resolved.feeExVatWon) || 0)),
      confirmLabel: '결제등록',
    });
    if (!res.paid) return { ok: false };
    return { ok: true, ...(res.chargeId ? { chargeId: res.chargeId } : {}) };
  };

  /** 등록 API 완료까지 모달 유지 — 성공 시에만 닫기(더블 제출·조기 실패 팝업 방지) */
  const finalizeRegister = async (payload: Record<string, unknown>) => {
    if (isSubmitting) {
      console.warn('[StoreRegisterModal] finalizeRegister skipped — already submitting');
      return;
    }
    setIsSubmitting(true);
    try {
      console.log('[StoreRegisterModal] register start', {
        pageTitle,
        id: getItemId(payload),
      });
      await Promise.resolve(onRegister(payload));
      console.log('[StoreRegisterModal] register completed');
      onRegisterSuccess?.();
      onClose();
    } catch (e) {
      if (shouldKeepRegisterModalOpen(e)) {
        console.log('[StoreRegisterModal] register paused — payment or validation', e);
        return;
      }
      console.error('[StoreRegisterModal] register failed', e);
      onRegisterError?.(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!isFormValid || isSubmitting) return;
    const todayCommute = toISODate(new Date());
    {
            if (startDate && startDate < todayCommute) {
              showAppAlert('근무 기간은 오늘(당일) 이전으로 등록할 수 없습니다.');
              return;
            }
            if (endDate && endDate < todayCommute) {
              showAppAlert('근무 기간은 오늘(당일) 이전으로 등록할 수 없습니다.');
              return;
            }
          }
    if (!isCommuteFullyNegotiable && (showCommuteYmdEmployer || showCommuteYmdWorker)) {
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
    if (showCommuteYmdEmployer &&  hasInterviewInput) {
      showAppAlert('출근 일자와 면접 일자는 동시에 입력할 수 없습니다.');
      return;
    }
    let jobData: any = {
        id: getItemId(initialData),
        message,
        address: isEmployerMode
          ? workPlace
          : (myInfo?.address?.split('(')[0].trim() || '서울 강남구 역삼동 123-45'), // 개인은 가입주소 사용
        isLongTerm: isLongTerm,
        age: myInfo?.age || 30 // [추가] 나이 정보 전달
    };

    {
              // [부동산] 부동산 전용 데이터
              {
                            const todayStr = new Date().toISOString().split('T')[0];
                            const endStr = (() => {
                              const d = new Date();
                              d.setDate(d.getDate() + maxListingDays - 1);
                              return d.toISOString().split('T')[0];
                            })();
                            const mainImg = storeMainPhoto;
                            const listingAddrLine = formatClosureAuctionAddressForPayload(
                              recruitWorkZonecode,
                              recruitWorkRoad,
                              recruitWorkDetail,
                            );
                            const pt = String(pageTitle || '').trim();
                            const pageLabel = '부동산';
                            const categoryLabel = '부동산';
                            const memberNoRaw = (myInfo as any)?.memberNo ?? myInfo?.id;
                            const existingReceipt = String((initialData as any)?.listingReceiptNo || '').trim();
                            const listingReceivedAt =
                              (initialData as any)?.listingReceivedAt != null
                                ? Number((initialData as any).listingReceivedAt)
                                : Date.now();
                            const listingReceiptNo =
                              existingReceipt ||
                              generateListingReceiptNo(new Date(listingReceivedAt));
                            const signupAddr = String(myInfo?.address || '')
                              .replace(/\s*\(내\s*위치\)\s*/gi, '')
                              .trim();
                            jobData = {
                                ...jobData,
                                name: String((myInfo as any)?.storeName || (myInfo as any)?.businessName || myInfo?.name || userName),
                                image: mainImg || jobData.image,
                                address: listingAddrLine || signupAddr || jobData.address,
                                registrantSignupAddress: signupAddr || undefined,
                                recruitWorkZonecode: recruitWorkZonecode.trim() || undefined,
                                recruitWorkRoad: normalizeRegisterAddressPayload({
                                  zonecode: recruitWorkZonecode,
                                  road: recruitWorkRoad,
                                }).road || undefined,
                                recruitWorkDetail: recruitWorkDetail.trim() || undefined,
                                category: isClosureAuctionSubPageTitle(pt) ? '폐업제품' : categoryLabel,
                                page: pageLabel,
                                matchSourcePage: pageLabel,
                                sellerStoreName: String((myInfo as any)?.storeName || (myInfo as any)?.businessName || myInfo?.name || userName),
                                sellerMemberNo: memberNoRaw,
                                memberNo: memberNoRaw,
                                listingReceiptNo,
                                listingReceivedAt,
                                recruitTotal: 1,
                                recruitCurrent: 0,
                                period: '협의',
                                adStartDate: adStartDate || todayStr,
                                adEndDate: adEndDate || endStr,
                                storeMainPhoto: storeMainPhoto || undefined,
                                storeListingTitle: storeListingTitle.trim().slice(0, 50) || undefined,
                                storeContractType,
                                storeLeaseType: storeContractType, // 하위 호환
                                storeAreaM2,
                                storeAreaPyeong,
                                storeGasType,
                                storeKeyMoney: storeKeyMoneyNegotiable ? '협의' : storeKeyMoney,
                                storeKeyMoneyNegotiable,
                                storeSaleAmount,
                                storeLoanAmount,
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
                            {
                              const feePaid = await chargeListingFeeIfNewPost();
                              if (!feePaid.ok) return;
                              await finalizeRegister(
                                feePaid.chargeId
                                  ? { ...jobData, feeChargeId: feePaid.chargeId }
                                  : jobData,
                              );
                            }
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

              const fixedEmployerEmpType = (employerEmpType === '계약직' ? '계약직' : '정규직');
              const finalPayType = ((isPayNegotiable ? '협의' : '월급'));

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
                  payAmount: ((isPayNegotiable ? '협의' : amount)),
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
                  ...({}),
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
          }

    const feePaidForJobData = await chargeListingFeeIfNewPost();
    if (!feePaidForJobData.ok) return;
    await finalizeRegister(
      feePaidForJobData.chargeId
        ? { ...jobData, feeChargeId: feePaidForJobData.chargeId }
        : jobData,
    );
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
      className={`${REGISTER_MODAL_OVERLAY_CLASS} w-full max-w-full overflow-x-hidden`}
      style={{ colorScheme: 'dark' }}
      role="dialog"
      aria-modal="true"
      data-ilkkun-store-register-modal=""
    >
        <div
          className="relative flex h-full min-h-0 w-full min-w-0 max-h-full max-w-full flex-col overflow-hidden overflow-x-hidden bg-slate-900"
          style={{ height: '100%', minHeight: 0 }}
        >
        
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.12] bg-gradient-to-b from-[#0f172a] via-slate-900 to-slate-900/98 px-4 pb-3 pt-10 shadow-[0_6px_28px_rgba(0,0,0,0.45)] sm:px-6">
          <div className="flex flex-col min-w-0">
            <h2 className="ilkkun-brand-gugi text-base font-bold text-white flex items-center gap-2 tracking-tight">
              {<Briefcase size={16} className="text-purple-400" />}
              {(isEditing 
                                              ? (`${storeLikeRegisterLabel} 수정`) 
                                              : (`${storeLikeRegisterLabel} 등록`))}
            </h2>
            <p className="text-[10px] text-white/40 mt-0.5 uppercase tracking-widest">
              {(('Store Lease Registration'))}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors">
            <X size={16} className="text-white/60" />
          </button>
        </div>

        {/* flex-1 + min-h-0: 부모 높이 안에서만 스크롤되도록(내용이 늘어도 하단이 뷰포트 밖으로 밀리지 않음) */}
        <div
          ref={modalBodyScrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain [touch-action:pan-y] px-0 py-5 scrollbar-hide min-w-0 w-full max-w-full ${REG_FORM_BODY}`}
        >
          
          {/* [부동산/점포임대] 로그인된 회원 정보 상단 표시 */}
          {myInfo && (isStoreTransferPage || isClosureProductPage) ? (
            <>
              <div className={regMemberInfoShellCls}>
                  <div className="px-4 py-3 border-b border-white/40 flex items-center gap-2">
                      <div className="w-1 h-4 rounded-full bg-purple-400/80 shrink-0" />
                      <span className="ilkkun-brand-gugi text-sm font-bold text-amber-200 tracking-wide">
                        {isWorker ? '개인회원정보' : '기업회원정보'}
                      </span>
                  </div>
                  <div className="p-4 flex gap-4 items-start">
                      <div className={`${RECRUIT_REGISTER_MEMBER_PHOTO_BOX} rounded-2xl bg-slate-900/80 border border-white/45 overflow-hidden shrink-0 flex items-center justify-center`}>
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
              
              {/* 제목 — 회원정보와 대표사진 사이 */}
              <div className={`${regSectionShellCls} overflow-hidden mb-4`}>
                  <div className={regSubheadCls}>
                      <span className={regSectionTitleCls}>제목</span>
                      <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                  </div>
                  <div className={regSectionBodyCls}>
                      <input
                          type="text"
                          value={storeListingTitle}
                          onChange={(e) => setStoreListingTitle(e.target.value.slice(0, 50))}
                          maxLength={50}
                          placeholder="목록·상세에 표시할 제목을 입력해 주세요"
                          className={regInputCls}
                      />
                      <p className="text-[10px] text-white/40 mt-1 text-right">{storeListingTitle.length}/50자</p>
                  </div>
              </div>

              {/* [부동산/점포임대] 전용 폼 */}
              {(
                                        <div className="store-reg-form-sections w-full min-w-0 max-w-full space-y-4">
                                                {/* 1. 대표 매장사진 */}
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>1</span>
                                                        <span className={regSectionTitleCls}>대표 매장사진</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
                                                    <div
                                                        onClick={() => storeMainPhotoRef.current?.click()}
                                                        className="relative w-full min-w-0 aspect-[4/3] rounded-xl bg-slate-900/80 border border-dashed border-white/40 overflow-hidden flex items-center justify-center cursor-pointer hover:border-cyan-500/40 transition-colors"
                                                    >
                                                        {storeMainPhoto ? (
                                                          <div
                                                              className="absolute inset-0 w-full h-full"
                                                              style={{ backgroundImage: `url(${storeMainPhoto})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
                                                          />
                                                        ) : (
                                                          <div className="flex flex-col items-center gap-2 text-white/40">
                                                              <Camera size={36} />
                                                              <span className="text-[10px]">터치하여 촬영·등록</span>
                                                          </div>
                                                        )}
                                                        <span className="absolute bottom-0 left-0 right-0 text-[9px] bg-black/70 text-center text-white/80 py-1">
                                                            {storeMainPhoto ? '등록됨 · 터치하여 변경' : '대표 매장사진'}
                                                        </span>
                                                        {storeMainPhoto && (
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
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>2</span>
                                                        <span className={regSectionTitleCls}>매장사진 추가 (최대 5장)</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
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
                                                            <div className={`${regInnerPanelCls} p-3 ${storeExtraPhotos[idx] ? 'border-white/50 bg-black/20' : 'border-white/40 bg-black/10 opacity-60'}`}>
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
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>3</span>
                                                        <span className={regSectionTitleCls}>연료유형</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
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
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>4</span>
                                                        <span className={regSectionTitleCls}>면젹</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={`${regSectionBodyCls} grid grid-cols-2 gap-2`}>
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
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>5</span>
                                                        <span className={regSectionTitleCls}>계약 조건</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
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
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>6</span>
                                                        <span className={regSectionTitleCls}>금액</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
                                                        {storeContractType === '매매' ? (
                                                            <StoreContractAmountBox
                                                                title="매매"
                                                                shellClass="border-amber-400/45"
                                                                titleClass="text-amber-200"
                                                            >
                                                                <StoreAmountField
                                                                    label="대출금액"
                                                                    value={storeLoanAmount}
                                                                    onChange={setStoreLoanAmount}
                                                                />
                                                                <StoreAmountField
                                                                    label="매매금액"
                                                                    value={storeSaleAmount}
                                                                    onChange={setStoreSaleAmount}
                                                                />
                                                            </StoreContractAmountBox>
                                                        ) : storeContractType === '전세' ? (
                                                            <StoreContractAmountBox
                                                                title="전세"
                                                                shellClass="border-cyan-400/45"
                                                                titleClass="text-cyan-200"
                                                            >
                                                                <StoreAmountField
                                                                    label="월관리비"
                                                                    value={storeManagementFee}
                                                                    onChange={setStoreManagementFee}
                                                                />
                                                                <StoreAmountField
                                                                    label="권리금금액"
                                                                    value={storeKeyMoney}
                                                                    onChange={setStoreKeyMoney}
                                                                />
                                                                <StoreAmountField
                                                                    label="전세금액"
                                                                    value={storeJeonseDeposit}
                                                                    onChange={setStoreJeonseDeposit}
                                                                />
                                                            </StoreContractAmountBox>
                                                        ) : (
                                                            <StoreContractAmountBox
                                                                title="월세"
                                                                shellClass="border-violet-400/45"
                                                                titleClass="text-violet-200"
                                                            >
                                                                <StoreAmountField
                                                                    label="월관리비"
                                                                    value={storeManagementFee}
                                                                    onChange={setStoreManagementFee}
                                                                />
                                                                <StoreAmountField
                                                                    label="권리금금액"
                                                                    value={storeKeyMoney}
                                                                    onChange={setStoreKeyMoney}
                                                                />
                                                                <StoreAmountField
                                                                    label="보증금금액"
                                                                    value={storeDeposit}
                                                                    onChange={setStoreDeposit}
                                                                />
                                                                <StoreAmountField
                                                                    label="월세금액"
                                                                    value={storeMonthlyRent}
                                                                    onChange={setStoreMonthlyRent}
                                                                />
                                                            </StoreContractAmountBox>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* 7. 매장 주소 — 상세 지도 도착지 */}
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>7</span>
                                                        <span className={regSectionTitleCls}>매장 주소</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
                                                        <RegisterAddressBlock
                                                            layout="stacked"
                                                            fieldLabel="도착지"
                                                            fieldLabelIcon={<MapPin size={13} className="shrink-0 text-white/55" aria-hidden />}
                                                            zonecode={recruitWorkZonecode}
                                                            road={recruitWorkRoad}
                                                            detail={recruitWorkDetail}
                                                            onDetailChange={setRecruitWorkDetail}
                                                            onSearch={() => setRecruitWorkAddressSearchOpen(true)}
                                                            required
                                                            roadPlaceholder="「주소 검색」으로 도로명·지번 주소를 선택하세요"
                                                            detailPlaceholder="동·호수·건물명 등 (선택)"
                                                            hint="등록한 주소가 부동산 상세 지도의 도착지로 표시됩니다."
                                                        />
                                                        {storeListingGeocodeLine ? (
                                                            <div className="ilkkun-map-frame mt-3 w-full min-w-0">
                                                                <div className="ilkkun-double-frame-inner">
                                                                    <JobLocationMap
                                                                        chrome="registerListing"
                                                                        address={storeListingMapAddressLine}
                                                                        geocodeAddress={storeListingGeocodeLine}
                                                                        height={ILKKUN_MAP_SLOT_HEIGHT}
                                                                        className="w-full min-w-0"
                                                                    />
                                                                </div>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                {/* 8. 부동산 내용 (100자 이내) */}
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>8</span>
                                                        <span className={regSectionTitleCls}>{storeLikeLabel} 내용</span>
                                                        <span className="text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.5 font-bold">필수</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
                                                        <textarea value={storeDeliveryNote} onChange={(e) => setStoreDeliveryNote(e.target.value.slice(0, 100))} maxLength={100} placeholder={`${storeLikeLabel} 내용을 100자 이내로 입력해 주세요`} className="w-full min-h-[88px] px-3 py-3 rounded-xl bg-black/40 border border-white/45 text-white text-sm placeholder:text-white/30 focus:border-cyan-500/40 outline-none resize-none" />
                                                        <p className="text-[10px] text-white/40 mt-1">{storeDeliveryNote.length}/100자</p>
                                                    </div>
                                                </div>

                                                {/* 9. 등록 기간 */}
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>9</span>
                                                        <span className={regSectionTitleCls}>등록 기간 ({maxListingDays}일 고정)</span>
                                                        {adStartDate && adEndDate ? (
                                                          <span className="ml-auto text-[10px] text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 font-bold shrink-0">
                                                            총 {calcDays(adStartDate, adEndDate)}일
                                                          </span>
                                                        ) : null}
                                                    </div>
                                                    <div className={regSectionBodyCls}>
                                                        <div className="grid w-full min-w-0 max-w-full grid-cols-2 gap-3">
                                                            <div className="min-w-0 space-y-1.5">
                                                                <p className="text-[10px] font-bold text-white/65">시작일</p>
                                                                <input
                                                                    type="date"
                                                                    readOnly
                                                                    aria-disabled="true"
                                                                    value={adStartDate}
                                                                    className={`${regInputCls} cursor-not-allowed opacity-90 pointer-events-none tabular-nums text-purple-200/95`}
                                                                    aria-label="등록 시작일"
                                                                />
                                                            </div>
                                                            <div className="min-w-0 space-y-1.5">
                                                                <p className="text-[10px] font-bold text-white/65">종료일</p>
                                                                <input
                                                                    type="date"
                                                                    readOnly
                                                                    aria-disabled="true"
                                                                    value={adEndDate}
                                                                    className={`${regInputCls} cursor-not-allowed opacity-90 pointer-events-none tabular-nums text-purple-200/95`}
                                                                    aria-label="등록 종료일"
                                                                />
                                                            </div>
                                                        </div>
                                                        <p className="text-[10px] text-white/40 mt-2">
                                                            등록일부터 {maxListingDays}일간 자동 적용됩니다. (관리자 설정)
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* 10. 긴급 체크 */}
                                                <div className={`${regSectionShellCls} overflow-hidden`}>
                                                    <div className={regSubheadCls}>
                                                        <span className={regNumCls}>10</span>
                                                        <span className={regSectionTitleCls}>긴급 체크</span>
                                                    </div>
                                                    <div className={regSectionBodyCls}>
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
                          <div className={`relative ${RECRUIT_REGISTER_MEMBER_PHOTO_BOX} rounded-xl bg-slate-900/80 border border-white/45 overflow-hidden shrink-0 flex items-center justify-center aspect-square`}>
                              {(myInfo.images as any)?.storePhoto ? (
                                <img src={(myInfo.images as any)?.storePhoto} alt="매장" className="ilk-sharp-media w-full h-full object-cover" />
                              ) : (
                                <Store size={28} className="text-white/20" />
                              )}
                              <span className="absolute bottom-0 left-0 right-0 text-[10px] bg-black/70 text-amber-100 text-center py-0.5">매장사진</span>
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
                      <div className={`${RECRUIT_REGISTER_MEMBER_PHOTO_LEGACY_BOX} rounded-lg bg-black/40 border border-white/45 overflow-hidden shrink-0 flex items-center justify-center`}>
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
                          <div>
                            <label className="text-sm text-amber-200/90 block">평점</label>
                            <span className={REG_MEMBER_RATING}>
                              {typeof myInfo.rating === 'number' && Number.isFinite(myInfo.rating)
                                ? `${myInfo.rating.toFixed(1)} / 5.0`
                                : '평가 없음'}
                            </span>
                          </div>
                      </div>
                  </div>
              </div>
          )}

          {/* Conditional Form Rendering */}
          {(
                              // --- EMPLOYER FORM (구인등록 시) / 부동산는 카드만 표시 ---
                              null
                            )}

        </div>

        <RegisterFormFooter
          onCancel={onClose}
          onSubmit={handleSubmit}
          isValid={isFormValid}
          isSubmitting={isSubmitting}
          isEditing={isEditing}
          accent={'cyan'}
          onDelete={isEditing && onDelete ? handleDeleteWrapper : undefined}
        />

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

      <AddressSearchModal
        isOpen={!!errandAddressPick}
        onClose={() => setErrandAddressPick(null)}
          onComplete={(result) => {
            const pick = errandAddressPick;
            setErrandAddressPick(null);
            const parsed = parseAddressSearchForRegister(result);
            const applyPick = (finalLat?: number | null, finalLng?: number | null) => {
              startTransition(() => {
                if (pick === 'departure') {
                  setErrandDepartureRoad(parsed.road);
                  setErrandDepartureDetail((prev) => mergeAddressDetailExtra(prev, result.addressDetailExtra));
                  setErrandDepartureZonecode(parsed.zonecode);
                  if (finalLat != null && finalLng != null) {
                    setErrandDepartureLat(finalLat);
                    setErrandDepartureLng(finalLng);
                  } else {
                    setErrandDepartureLat(null);
                    setErrandDepartureLng(null);
                  }
                }
                if (pick === 'destination') {
                  setErrandDestinationRoad(parsed.road);
                  setErrandDestinationDetail((prev) => mergeAddressDetailExtra(prev, result.addressDetailExtra));
                  setErrandDestinationZonecode(parsed.zonecode);
                  if (finalLat != null && finalLng != null) {
                    setErrandDestinationLat(finalLat);
                    setErrandDestinationLng(finalLng);
                  } else {
                    setErrandDestinationLat(null);
                    setErrandDestinationLng(null);
                  }
                }
              });
            };
            if (result.lat != null && result.lng != null) {
              applyPick(result.lat, result.lng);
              return;
            }
            applyPick(null, null);
            const geoLine = [address, addressDetailExtra].filter(Boolean).join(' ').trim();
            if (!geoLine) return;
            void tryGeocodeAddress(geoLine).then((c) => {
              if (!c) return;
              startTransition(() => {
                if (pick === 'departure') {
                  setErrandDepartureLat(c.lat);
                  setErrandDepartureLng(c.lng);
                }
                if (pick === 'destination') {
                  setErrandDestinationLat(c.lat);
                  setErrandDestinationLng(c.lng);
                }
              });
            });
          }}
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

export default StoreRegisterModal;
