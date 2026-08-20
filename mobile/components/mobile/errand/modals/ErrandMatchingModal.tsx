import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Clock,
  CheckCircle2,
  Ban,
  HandCoins,
  MessageCircle,
  Play,
  Check,
  User,
  ShieldCheck,
  Star,
  Phone,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { useSharedSecondTick } from '../../../../hooks/useSharedSecondTick';
import { useKeepScreenOnWhileActive } from '../../../../hooks/useKeepScreenOnWhileActive';
import { getItemId } from '../../utils/itemHelpers';
import { showAppAlert, showAppConfirm } from '../../../../services/ui/appAlertStore';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../../constants/mapUi';
import { nativeErrandMapForceResetPresentation } from '../../../../services/map/nativeErrandMapBridge';
import ErrandStraightLineMap from '../../../common/map/ErrandStraightLineMap';
import { parseUiRouteCoordinates } from '../../../../services/map/logisticsDualRoute';
import { resolveBackendMediaUrl } from '../../../../services/api/mediaUrl';
import {
  formatPersonalMemberNoDisplay,
  loadMemberProfile,
  readCurrentLoginId,
} from '../../../../services/errand/errandPlatform';
import { isErrandOriginListingOwner } from '../../../../services/errand/errandMatchHelpers';
import ErrandListingCard from '../ui/ErrandListingCard';
import { errandActivePendingApplicantCount } from '@ilkkun/errand-rules';
import ErrandDetailTitleBar from '../ui/ErrandDetailTitleBar';
import ErrandNegotiationCountdown from '../ui/ErrandNegotiationCountdown';
import { ERRAND_HEADER_CONTAINER, ERRAND_HEADER_THEME, ERRAND_PAGE_CONTENT_SLOT } from '../theme/errandPageTheme';
import MobileAppTopBar from '../../common/MobileAppTopBar';
import { MobileListingDetailFooterDock } from '../../common/MobileListingDetailFooterDock';
import {
  ErrandListingDetailOwnerFooter,
  RecruitListingDetailMatchFooter,
} from '../../common/TradeListingDetailUi';
import { getIlkkunPortalRoot } from '../../common/ilkkunPortalRoot';
import {
  MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS,
  MOBILE_TRADE_DETAIL_OVERLAY_CLASS,
  MOBILE_TRADE_DETAIL_SCROLL_CLASS,
} from '../../common/mobileListingCardShell';
import { AppView } from '../../../../types';
import { getJobDetail } from '../../../../services/errand/errandRepoAccess';
import { getErrandMapRouteListingId } from '../../../../services/errand/errandOriginListingId';
import {
  mergeErrandOriginIntoMatchRow,
  getErrandBodyContent,
  getErrandDepartureLineForMap,
  getErrandDestinationLineForMap,
  getErrandListTitle,
  readErrandEndpointCoords,
} from '../../../../services/errand/errandListingDisplay';
import {
  isErrandCategoryRow,
  isErrandMatchHistoryRow,
  isErrandOriginListingRow,
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_COMPLETED_PAGE_TITLE,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
} from '@ilkkun/errand-rules';
import { markJobDeletedLocally } from '../../../../services/errand/errandDeletedJobs';
import { notifyErrandListRefresh } from '../../../../services/errand/errandListRefresh';

const ERRAND_NEGOTIATION_MS = 30 * 60 * 1000;
/** 각 측 2회째 금액 제시 직후 ~ 매칭 승낙까지 */
const ERRAND_AFTER_SECOND_OFFER_MS = 10 * 60 * 1000;
const MAX_OFFERS_PER_SIDE = 2;

/** StoreTransferDetailModal 진행내역 하단 · AuctionHandoverFooterBlock 과 동일 */
const ERRAND_HANDOVER_PAIR_BTN =
  'flex h-12 min-h-[3rem] flex-1 min-w-0 items-center justify-center gap-1 rounded-xl border border-white/28 bg-white/[0.045] px-2 text-[11px] font-bold text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md transition-transform active:scale-[0.99]';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLng = toR(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function pickErrandUiRouteFields(
  a: Record<string, unknown> | null | undefined,
  b: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const pa = parseUiRouteCoordinates(a?.uiRouteCoordinates);
  const pb = parseUiRouteCoordinates(b?.uiRouteCoordinates);
  const liveA = a?.uiRouteLive === true && pa.length >= 2;
  const liveB = b?.uiRouteLive === true && pb.length >= 2;
  const winner = liveA ? a : liveB ? b : pa.length >= pb.length && pa.length >= 2 ? a : pb.length >= 2 ? b : null;
  if (!winner) return {};
  const out: Record<string, unknown> = {};
  for (const key of [
    'uiRouteCoordinates',
    'uiRouteFingerprint',
    'uiRouteLive',
    'uiRouteProvider',
    'uiRouteDistanceM',
    'uiRouteDurationS',
    'uiRouteComputedAt',
  ]) {
    if (winner[key] !== undefined) out[key] = winner[key];
  }
  return out;
}

/** 진행내역 행에 좌표·주소가 없을 때 원글 필드로 지도·거리 표시 */
function mergeErrandMapSource(origin: any | null | undefined, mh: any): Record<string, unknown> {
  const m = { ...(mh || {}) } as Record<string, unknown>;
  if (!origin || typeof origin !== 'object') {
    return { ...m, ...pickErrandUiRouteFields(m, null) };
  }
  const o = origin as Record<string, unknown>;
  const empty = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
  const preferOrigin = (key: string) => {
    if (!empty(o[key])) m[key] = o[key];
  };
  for (const key of [
    'errandDepartureRoad',
    'errandDepartureDetail',
    'errandDestinationRoad',
    'errandDestinationDetail',
    'errandDepartureLat',
    'errandDepartureLng',
    'errandDestinationLat',
    'errandDestinationLng',
    'dep_lat',
    'dep_lng',
    'dest_lat',
    'dest_lng',
    'latitude',
    'longitude',
    'errandRoadAddress',
    'errandAddressDetail',
  ]) {
    preferOrigin(key);
  }
  Object.assign(m, pickErrandUiRouteFields(o, mh as Record<string, unknown>));
  return m;
}

function errandStraightDistanceLabel(job: Record<string, unknown>): string | null {
  const dep = readErrandEndpointCoords(job, 'departure');
  const dest = readErrandEndpointCoords(job, 'destination');
  if (!dep || !dest) return null;
  const km = haversineKm(dep.lat, dep.lng, dest.lat, dest.lng);
  if (km < 0.1) return `직선 거리 약 ${Math.round(km * 1000)}m`;
  if (km < 10) return `직선 거리 약 ${km.toFixed(1)}km`;
  return `직선 거리 약 ${Math.round(km)}km`;
}

function formatWon(digits: string) {
  const n = String(digits || '').replace(/\D/g, '');
  if (!n) return '—';
  return `${Number(n).toLocaleString()}원`;
}

function _formatDigitsCommaKo(raw: string) {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  try {
    return Number(d).toLocaleString('ko-KR');
  } catch {
    return d;
  }
}

function fmtRemain(ms: number) {
  if (ms <= 0) return '0:00';
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** 심부름 상세 지도용 — 카드/목록 SSOT 와 동일(도로명·address 폴백) */
function buildErrandDetailDepartureLine(
  job: Record<string, unknown>,
  origin?: Record<string, unknown> | null,
): string {
  return getErrandDepartureLineForMap(job, origin);
}

function buildErrandDetailDestinationLine(
  job: Record<string, unknown>,
  origin?: Record<string, unknown> | null,
): string {
  return getErrandDestinationLineForMap(job, origin);
}

/** 진행내역 행에는 원글(originListing)에 등록자 필드가 더 있을 수 있음 */
function errandRegistrantListingRecord(origin: unknown, row: unknown): Record<string, unknown> {
  const r = { ...(typeof row === 'object' && row ? row : {}) } as Record<string, unknown>;
  if (!origin || typeof origin !== 'object') return r;
  const o = origin as Record<string, unknown>;
  const prefer = (k: string) => {
    const v = o[k];
    if (v === undefined || v === null) return;
    if (typeof v === 'string' && !String(v).trim()) return;
    r[k] = v;
  };
  for (const k of [
    'name',
    'authorName',
    'registrantName',
    'matchOriginAuthorName',
    'authorUserId',
    'userId',
    'authorAccountType',
    'type',
    'category',
    'image',
    'storeMainPhoto',
    'sellerStorePhoto',
    'memberNo',
    'authorMemberNo',
    'enterpriseMemberNo',
    'personalMemberNo',
    'rating',
    'averageRating',
    'authorRating',
    'avgRating',
    'age',
    'birthDate',
    'dateOfBirth',
    'birthday',
    'authorBirthDate',
    'skill',
    'skillLevel',
    'skillText',
    'proficiency',
    'storeName',
    'businessName',
    'tradeName',
    'companyName',
    'authorStoreName',
    'phone',
    'contactPhone',
    'email',
    'contactEmail',
    'address',
    'listingReceiptNo',
    'listingReceivedAt',
    'registrantSignupAddress',
    'registrantStorePhone',
    'storePhone',
  ]) {
    prefer(k);
  }
  return r;
}

function maskPhoneNumber(phone?: string) {
  const raw = String(phone || '').trim();
  if (!raw) return '010-****-****';
  return '010-****-****';
}

/** 진행내역 카드와 동일 톤의 외곽 + 매칭 남은 시간 뱃지 */
const MATCH_HISTORY_ERRAND_SHELL =
  'relative overflow-hidden rounded-2xl border border-slate-500/40 bg-slate-800 shadow-md';

/** 등록자가 진행내역에서 매칭 행을 열었을 때 표시할 「신청자 정보」 박스.
 *  매칭 행 자체에는 등록자 정보가 `...job` 으로 상속되므로 신청자 정보는 별도 키로 보관합니다.
 *  - `matchRequesterPhotoUrl/MemberNo/Phone/Email/Address/Age` (handleErrandApplyToMatchHistory 에서 채움)
 *  - fallback: `matchRequesterName`, `matchedPartner` 정보 사용
 */
function ErrandApplicantInfoCard({
  job,
  canRevealContact,
}: {
  job: Record<string, unknown>;
  /** 매칭 확정 후에만 연락처·이메일 노출 */
  canRevealContact: boolean;
}) {
  const partner = (job.matchedPartner as Record<string, unknown> | undefined) || {};
  const applicantName =
    String(job.matchRequesterName || partner.name || '').trim() || '신청자';
  const applicantRoleRaw = String(job.matchRequesterRole || partner.role || '').trim();
  const isApplicantEmployer =
    applicantRoleRaw === 'EMPLOYER' ||
    applicantRoleRaw === 'employer' ||
    applicantRoleRaw === '기업회원';
  const applicantPhotoRaw = String(job.matchRequesterPhotoUrl || '').trim();
  const applicantPhotoUrl = applicantPhotoRaw ? resolveBackendMediaUrl(applicantPhotoRaw) : '';
  const applicantMemberNoRaw = String(job.matchRequesterMemberNo || '').trim();
  const applicantMemberLine = isApplicantEmployer
    ? applicantMemberNoRaw || '—'
    : formatPersonalMemberNoDisplay(applicantMemberNoRaw || (job.matchRequesterUserId as string));
  const applicantPhone =
    String(job.matchRequesterPhone || partner.phone || '').trim();
  const applicantEmail = String(job.matchRequesterEmail || '').trim();
  const applicantAddress = String(job.matchRequesterAddress || '').trim();
  const applicantAgeRaw = String(job.matchRequesterAge || '').trim();
  const applicantAge = /^\d+$/.test(applicantAgeRaw) ? Number(applicantAgeRaw) : null;
  const applicantSuggestedDigits = String(
    job.errandApplicantSuggestedDigits || job.errandCurrentOfferDigits || '',
  ).replace(/\D/g, '');
  const applicantSuggestedLabel = applicantSuggestedDigits
    ? `${Number(applicantSuggestedDigits).toLocaleString('ko-KR')}원`
    : '—';

  return (
    <div className="relative mb-5 overflow-hidden rounded-[1.5rem] border border-emerald-500/30 bg-slate-900 shadow-2xl">
      <div className="absolute right-0 top-0 z-20">
        <div className="flex items-center gap-1 rounded-bl-2xl border-b border-l border-emerald-400 bg-emerald-600 px-4 py-1.5 text-[9px] font-black text-white shadow-xl">
          <ShieldCheck size={10} className="fill-white" /> 신청자
        </div>
      </div>

      <div className="p-3.5 pt-4">
        <div className="mb-3 flex gap-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-white/20 bg-slate-800 shadow-lg">
            {applicantPhotoUrl ? (
              <>
                <img
                  src={applicantPhotoUrl}
                  className="h-full w-full object-cover"
                  alt={applicantName}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              </>
            ) : (
              <User size={28} className="text-white/35" strokeWidth={1.75} />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <div className="mb-1 flex items-start justify-between">
              <div className="flex min-w-0 flex-wrap items-end gap-1">
                <h3 className="truncate text-[16px] font-black leading-tight text-white">
                  {applicantName}
                </h3>
                {!isApplicantEmployer && applicantAge != null && Number.isFinite(applicantAge) ? (
                  <span className="mb-0.5 text-[11px] font-normal text-white/50">{`(${applicantAge}세)`}</span>
                ) : null}
              </div>
            </div>
            <p className="mb-1.5 font-mono text-[9px] tabular-nums text-emerald-200/80">
              {isApplicantEmployer ? '기업회원' : '개인회원'} {applicantMemberLine}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex h-5 items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/20 px-1.5 text-[8px] font-black text-emerald-400">
                <CheckCircle2 size={8} /> 신원인증
              </div>
              <div className="flex h-5 items-center gap-1 rounded border border-amber-400/95 bg-amber-500/50 px-1.5 text-[8px] font-bold tabular-nums text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.35)]">
                <Star size={8} className="shrink-0 fill-amber-100 text-amber-100" />
                <span>—</span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-white/5 bg-black/20 p-3 backdrop-blur-sm">
          <div className="grid grid-cols-2 gap-x-2 gap-y-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[9px] font-bold text-white/40">
                <Phone size={10} /> 연락처
              </div>
              <div className="font-mono text-[11px] tracking-wide text-white/90">
                {canRevealContact && applicantPhone
                  ? applicantPhone
                  : applicantPhone
                    ? maskPhoneNumber(applicantPhone)
                    : '매칭 확정 후 공개'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[9px] font-bold text-white/40">
                <Mail size={10} /> 이메일
              </div>
              <div className="truncate text-[11px] text-white/90">
                {canRevealContact && applicantEmail
                  ? applicantEmail
                  : applicantEmail
                    ? '· · ·'
                    : '매칭 확정 후 공개'}
              </div>
            </div>
            <div className="col-span-2 space-y-1 border-t border-white/5 pt-2">
              <div className="flex items-center gap-1 text-[9px] font-bold text-white/40">
                <MapPin size={10} /> 신청자 주소
              </div>
              <div className="truncate text-[11px] text-white/90">{applicantAddress || '—'}</div>
            </div>
            <div className="col-span-2 space-y-1 border-t border-white/5 pt-2">
              <div className="flex items-center gap-1 text-[9px] font-bold text-emerald-200/80">
                <HandCoins size={10} /> 신청자 제시금액
              </div>
              <div className="text-[14px] font-black tabular-nums text-emerald-200">
                {applicantSuggestedLabel}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type ErrandMatchingModalProps = {
  isOpen: boolean;
  onClose: () => void;
  targetJob: any;
  userName: string;
  authUserId?: string;
  listPageTitle: string;
  displayLoginName?: string;
  setCurrentView?: (view: AppView) => void;
  onOpenMenu?: () => void;
  onPatchJob: (id: string | number, patch: Record<string, unknown>) => void | Promise<void>;
  /** 심부룸 목록에서 연 상세: 신청 시 진행내역 복제(등록액≠신청액이면 포인트 확인 후 확정대기) */
  onErrandApply?: (job: any, applicantOfferDigits: string) => void | Promise<void>;
  /** 등록 제시액 = 신청 제시액인 진행 건에서 등록자가 「확정」 시 최종 매칭완료·타 진행건 삭제·심부름완료 이동 */
  onErrandPosterFinalizeEqualOffer?: (mhJob: any) => void | Promise<void>;
  onGoMatchHistory?: () => void;
  /** 등록자 상세 — 수정 모달 열기 */
  onEditErrandListing?: (job: Record<string, unknown>) => void;
  /** 등록자 상세 — 심부름 등록 취소(삭제) */
  onCancelErrandListing?: (job: Record<string, unknown>) => void | Promise<void>;
  /** 동일 글에 이미 신청한 진행내역 행이 있으면 true */
  errandUserAlreadyApplied?: boolean;
  /** 목록·MH 풀 — 상세 화면 대기중/매칭중 건수 표시 */
  allItems?: ReadonlyArray<Record<string, unknown>>;
  /** 진행내역 매칭 행: 원글(심부름 목록 글) — 채팅 방 생성용 */
  originListing?: any | null;
  /**
   * 신청 모달 진입 출처 분기(향후 규칙 재도입용).
   * - `list`: 사용자가 목록 카드에서 직접 연 경우
   * - `ai`: AI 자동배차로 자동으로 열린 경우
   * - `null`: 진행내역 등 그 외 경로
   */
  errandListApplyEntry?: 'list' | 'ai' | null;
  onOpenTradeChat?: (payload: {
    item: any;
    listPageTitle: string;
    forcedRoomBuyerUserId?: string;
    forcedBuyerDisplayName?: string;
  }) => void;
  /**
   * 목록 상세 레이아웃.
   * - `belowAppTopBar`: 구인상세와 동일 — 페이지 상단바(로그인 폰트)·풀폭 본문, 포털/중복 상단바 없음
   * - `fullOverlay`: 포털 + 자체 상단바(레거시·특수 진입)
   */
  layoutMode?: 'fullOverlay' | 'belowAppTopBar';
};

const ErrandMatchingModal: React.FC<ErrandMatchingModalProps> = ({
  isOpen,
  onClose,
  targetJob,
  userName,
  authUserId: authUserIdProp,
  listPageTitle,
  displayLoginName = '',
  setCurrentView,
  onOpenMenu,
  onPatchJob,
  onErrandApply,
  onErrandPosterFinalizeEqualOffer,
  onGoMatchHistory,
  onEditErrandListing,
  onCancelErrandListing,
  errandUserAlreadyApplied = false,
  allItems = [],
  originListing = null,
  errandListApplyEntry: _errandListApplyEntry = null,
  onOpenTradeChat,
  layoutMode = 'belowAppTopBar',
}) => {
  useKeepScreenOnWhileActive(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    void nativeErrandMapForceResetPresentation();
  }, [isOpen]);

  const auth = useAuth();
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [priceInput, setPriceInput] = useState('');
  const priceCommaPreview = useMemo(
    () => (priceInput ? Number(priceInput).toLocaleString('ko-KR') : ''),
    [priceInput],
  );
  /** 심부룸 목록 상세: 신청자가 제시하는 금액(숫자만) */
  const [applicantOfferInput, setApplicantOfferInput] = useState('');
  /** 신청 제시액이 등록 제시액보다 작을 때 안내(디자인 팝업) */
  const [showErrandAmountCheckModal, setShowErrandAmountCheckModal] = useState(false);
  /** 목록 슬림/캐시 행 → 단건 조회로 보강(웹·앱 동일 필드) */
  const [hydratedJob, setHydratedJob] = useState<Record<string, unknown> | null>(null);
  const [hydratedOrigin, setHydratedOrigin] = useState<Record<string, unknown> | null>(null);
  const targetJobId = targetJob ? String(getItemId(targetJob) || '').trim() : '';
  const originForMap = hydratedOrigin || originListing;

  const mergeErrandDetailRows = useCallback(
    (base: Record<string, unknown>, patch: Record<string, unknown>) => {
      const out: Record<string, unknown> = { ...base };
      for (const [k, v] of Object.entries(patch || {})) {
        if (v === undefined || v === null) continue;
        if (typeof v === 'string' && !v.trim()) {
          const prev = out[k];
          if (typeof prev === 'string' && prev.trim()) continue;
          if (prev != null && typeof prev !== 'string') continue;
        }
        out[k] = v;
      }
      return out;
    },
    [],
  );

  useEffect(() => {
    if (!isOpen || !targetJob) {
      setHydratedJob(null);
      setHydratedOrigin(null);
      return;
    }
    setHydratedJob((prev) => {
      const same =
        prev && String(getItemId(prev) || '').trim() === String(getItemId(targetJob) || '').trim();
      const base = (same ? prev : {}) as Record<string, unknown>;
      return mergeErrandDetailRows(base, targetJob as Record<string, unknown>);
    });
  }, [isOpen, targetJob, mergeErrandDetailRows]);

  useEffect(() => {
    if (!isOpen || !targetJob || !targetJobId) return;
    if (!isErrandCategoryRow({ category: listPageTitle }) && !isErrandMatchHistoryRow(targetJob)) {
      return;
    }
    const originId = String(
      (targetJob as { matchOriginId?: unknown }).matchOriginId ||
        (isErrandMatchHistoryRow(targetJob) ? '' : targetJobId),
    ).trim();
    const routeListingId = originId || targetJobId;
    let cancelled = false;
    let retryTimer: number | null = null;

    const applyListing = (full: Record<string, unknown>) => {
      if (isErrandMatchHistoryRow(targetJob)) {
        setHydratedOrigin((prev) =>
          mergeErrandDetailRows((prev || originListing || {}) as Record<string, unknown>, full),
        );
        setHydratedJob((prev) => {
          const base =
            prev && String(getItemId(prev) || '') === targetJobId
              ? prev
              : (targetJob as Record<string, unknown>);
          return mergeErrandDetailRows(base, pickErrandUiRouteFields(full, base));
        });
        return;
      }
      setHydratedJob((prev) => {
        const base =
          prev && String(getItemId(prev) || '') === targetJobId
            ? prev
            : (targetJob as Record<string, unknown>);
        return mergeErrandDetailRows(base, full);
      });
    };

    const load = (attempt: number) => {
      void getJobDetail(routeListingId)
        .then((full) => {
          if (cancelled || !full) return;
          applyListing(full as Record<string, unknown>);
          const coords = parseUiRouteCoordinates(
            (full as Record<string, unknown>).uiRouteCoordinates,
          );
          if (coords.length < 2 && attempt < 2) {
            retryTimer = window.setTimeout(() => load(attempt + 1), 2500);
          }
        })
        .catch((e: unknown) => {
          if (cancelled) return;
          if (
            attempt === 0 &&
            Number((e as { status?: number })?.status) === 404 &&
            !isErrandMatchHistoryRow(targetJob)
          ) {
            markJobDeletedLocally(targetJobId);
            notifyErrandListRefresh(ERRAND_SUBPAGE_OR_LIST_CONTEXT, {
              immediate: true,
              bustLiveCache: true,
            });
            onClose();
          }
        });
    };

    load(0);
    return () => {
      cancelled = true;
      if (retryTimer != null) window.clearTimeout(retryTimer);
    };
  }, [isOpen, targetJobId, listPageTitle, targetJob, mergeErrandDetailRows, onClose, originListing]);

  const job = hydratedJob || targetJob || {};
  const jid = getItemId(job);
  /** SubPageView `isErrandListPage` 와 동일 — 구버전 메뉴명 「심부름」 호환 */
  const isErrandListPageTitle = isErrandCategoryRow({ category: listPageTitle });

  /** 심부름상세(목록 상세)은 카운트다운 UI 없음 — 1초 틱이 지도·전체 모달 리렌더만 유발해 모바일 떨림 원인이 됨 */
  const skipSecondTick = isErrandListPageTitle && isErrandOriginListingRow(job);
  const sharedTick = useSharedSecondTick(isOpen && !skipSecondTick);
  useEffect(() => {
    if (!isOpen || skipSecondTick) return;
    setNowTick(sharedTick);
  }, [isOpen, skipSecondTick, sharedTick]);

  const isFromMatchHistoryRow = isErrandMatchHistoryRow(job);
  const isListDetail = isErrandListPageTitle && !isFromMatchHistoryRow;

  /**
   * 신청자 제시금액 시드는 글 1건당 1회만. 목록 라이브 동기화·단건 하이드레이션이
   * 다시 흘러도 setState 를 반복하지 않으므로 입력 중 값이 지워지거나 리렌더가 누적되지 않는다.
   */
  const applicantOfferSeedRef = useRef('');
  const applicantOfferJobRef = useRef('');
  useEffect(() => {
    if (!isOpen || !isListDetail) {
      applicantOfferSeedRef.current = '';
      applicantOfferJobRef.current = '';
      return;
    }
    const seedKey = String(jid || '');
    if (!seedKey) return;
    if (applicantOfferJobRef.current !== seedKey) {
      /** 다른 글로 전환 — 이전 글의 입력값 폐기 */
      applicantOfferJobRef.current = seedKey;
      setApplicantOfferInput('');
      setShowErrandAmountCheckModal(false);
    }
    if (applicantOfferSeedRef.current === seedKey) return;
    const j = hydratedJob || targetJob || {};
    const posterDigits = String(
      (j as any).errandCurrentOfferDigits ||
        (j as any).errandPriceDigits ||
        (j as any).payAmount ||
        '',
    ).replace(/\D/g, '');
    /** 금액이 아직 안 내려온 슬림 행이면 시드 보류 — 다음 하이드레이션에서 채운다 */
    if (!posterDigits) return;
    applicantOfferSeedRef.current = seedKey;
    setApplicantOfferInput(posterDigits);
    setShowErrandAmountCheckModal(false);
  }, [isOpen, isListDetail, jid, hydratedJob, targetJob]);

  const resolvedAuthUserId = String(
    authUserIdProp || auth.user?.id || readCurrentLoginId() || '',
  ).trim();
  const viewerMemberNo = useMemo(() => {
    if (!resolvedAuthUserId) return '';
    return String(loadMemberProfile(resolvedAuthUserId)?.memberNo || '').trim();
  }, [resolvedAuthUserId]);
  const isOwner = useMemo(
    () =>
      isErrandOriginListingOwner(job as Record<string, unknown>, {
        userName,
        authUserId: resolvedAuthUserId || undefined,
        memberNo: viewerMemberNo || undefined,
      }),
    [job, userName, resolvedAuthUserId, viewerMemberNo],
  );
  const myId = resolvedAuthUserId;
  const requesterName = String(job.matchRequesterName || job.matchedPartner?.name || '').trim();
  const matchReqUid = String((job as any).matchRequesterUserId || '').trim();
  const isRunner =
    (!!matchReqUid && !!myId && matchReqUid === myId) ||
    (!!requesterName && requesterName === String(userName || '').trim());
  const status = String(job.status || '');
  const standardMatchInProgress =
    ['matched', 'in_progress', 'in-progress', 'matching', '매칭완료', '매칭확정', '진행중', '매칭중'].includes(
      String((job as any).errandStatus || status).trim().toLowerCase(),
    ) || !!(job as any).isMatching;
  const errandDeadlineAt = Number((job as any).errandDeadlineAt || 0);
  const errandPosterOffers = Number((job as any).errandPosterOfferCount || 0);
  const errandRunnerOffers = Number((job as any).errandRunnerOfferCount || 0);
  const currentDigits = String(
    (job as any).errandCurrentOfferDigits || (job as any).errandPriceDigits || job.payAmount || '',
  ).replace(/\D/g, '');

  const pendingNegotiation =
    status === '확정대기' || status === '매칭중' || !!(job as any).isMatching;

  const remainMs = errandDeadlineAt > 0 ? errandDeadlineAt - nowTick : 0;

  /** 30분 만료 시 자동 취소는 SubPageView(진행내역 목록)에서 처리 — 모달이 닫혀 있어도 동작 */

  const bumpDeadline = useCallback(() => Date.now() + ERRAND_NEGOTIATION_MS, []);

  const handleAcceptPrice = async () => {
    if (!currentDigits) {
      showAppAlert('합의된 금액이 없습니다.');
      return;
    }
    await onPatchJob(jid, {
      status: '매칭확정',
      isMatching: false,
      errandStatus: 'matched',
      errandDeadlineAt: 0,
      payAmount: currentDigits,
    });
    showAppAlert(`${ERRAND_CATEGORY_CANONICAL} 매칭이 확정되었습니다. 아래에서 진행해 주세요.`);
  };

  /** 등록자 전용: 신청자가 처음 제시한 금액으로 즉시 매칭 확정.
   *  - currentDigits 가 비어 있어도 errandApplicantSuggestedDigits 를 우선 사용.
   *  - 확정 시 payAmount/errandCurrentOfferDigits 를 그 값으로 정렬해 모든 화면 표시 일치.
   */
  const handleAcceptApplicantPrice = async () => {
    const applicantSuggestedDigits = String(
      (job as any).errandApplicantSuggestedDigits || '',
    ).replace(/\D/g, '');
    const useDigits = applicantSuggestedDigits || currentDigits;
    if (!useDigits) {
      showAppAlert('신청자 제시금액이 없습니다.');
      return;
    }
    const posterListedDigits = String((job as any).errandPriceDigits || '').replace(/\D/g, '');
    const equalToPosterListing =
      posterListedDigits.length > 0 &&
      useDigits.length > 0 &&
      posterListedDigits === useDigits;
    if (equalToPosterListing && onErrandPosterFinalizeEqualOffer) {
      await onErrandPosterFinalizeEqualOffer(job);
      onClose();
      return;
    }
    await onPatchJob(jid, {
      status: '매칭확정',
      isMatching: false,
      errandStatus: 'matched',
      errandDeadlineAt: 0,
      payAmount: useDigits,
      errandCurrentOfferDigits: useDigits,
    });
    showAppAlert(
      `신청자 제시금액 ${Number(useDigits).toLocaleString('ko-KR')}원으로 매칭 확정되었습니다.`,
    );
  };

  const handleCancelMatch = async () => {
    await onPatchJob(jid, {
      status: '대기중',
      isMatching: false,
      matchedAt: undefined,
      matchRequesterName: undefined,
      matchRequesterUserId: undefined,
      matchedPartner: undefined,
      recruitCurrent: Math.max(0, Number(job.recruitCurrent || 0) - 1),
      errandDeadlineAt: 0,
      errandMatchRequestedAt: 0,
      errandStatus: 'open',
      errandRunnerOfferCount: 0,
      errandPosterOfferCount: 0,
    });
    showAppAlert(`${ERRAND_CATEGORY_CANONICAL} 매칭을 취소했습니다.`);
    onClose();
  };

  const submitCounterOffer = async (asPoster: boolean) => {
    const digits = String(priceInput || '').replace(/\D/g, '');
    if (!digits || Number(digits) <= 0) {
      showAppAlert('제시 금액(숫자)을 입력해 주세요.');
      return;
    }
    const nextP = asPoster ? errandPosterOffers + 1 : errandPosterOffers;
    const nextR = !asPoster ? errandRunnerOffers + 1 : errandRunnerOffers;
    const isSecondOfferThisSide =
      (asPoster && errandPosterOffers + 1 === MAX_OFFERS_PER_SIDE) ||
      (!asPoster && errandRunnerOffers + 1 === MAX_OFFERS_PER_SIDE);
    const deadlineAt = isSecondOfferThisSide
      ? Date.now() + ERRAND_AFTER_SECOND_OFFER_MS
      : bumpDeadline();

    if (asPoster) {
      if (errandPosterOffers >= MAX_OFFERS_PER_SIDE) {
        showAppAlert('등록자는 제시 금액을 최대 2회까지 조정할 수 있습니다.');
        return;
      }
      await onPatchJob(jid, {
        errandCurrentOfferDigits: digits,
        errandPosterOfferCount: nextP,
        errandDeadlineAt: deadlineAt,
        payAmount: digits,
      });
    } else {
      if (errandRunnerOffers >= MAX_OFFERS_PER_SIDE) {
        showAppAlert(`${ERRAND_CATEGORY_CANONICAL} 수행자는 제시 금액을 최대 2회까지 조정할 수 있습니다.`);
        return;
      }
      await onPatchJob(jid, {
        errandCurrentOfferDigits: digits,
        errandRunnerOfferCount: nextR,
        errandDeadlineAt: deadlineAt,
      });
    }
    setPriceInput('');
    showAppAlert('제시 금액을 반영했습니다.');
    onClose();
  };

  const isErrandListing = isErrandCategoryRow(job);
  const errandListingLocked =
    status === '매칭확정' ||
    status === '매칭완료' ||
    String((job as any).errandStatus || '') === 'matched';
  const recruitSlotOk =
    isErrandListing ||
    Number(job.recruitCurrent || 0) < Number(job.recruitTotal || 1);
  const canApply =
    !isOwner &&
    !errandListingLocked &&
    (status === '대기중' || status === '매칭중') &&
    !job.isMatching &&
    recruitSlotOk &&
    !(isListDetail && isErrandListing && errandUserAlreadyApplied);

  const isParticipantOnOrigin =
    (!!matchReqUid && !!myId && matchReqUid === myId) ||
    (!!requesterName && requesterName === String(userName || '').trim()) ||
    isOwner;

  /** 진행내역 매칭 화면 등에서 사용할 수 있도록 산출은 유지(목록 상세는 의뢰내용 박스 단순화 후 미참조) */
  const _posterOfferDigits = String((job as any).errandPriceDigits || job.payAmount || '').replace(/\D/g, '');

  const handleListApply = async () => {
    if (!onErrandApply) return;
    const applicantDigits = applicantOfferInput.replace(/\D/g, '');
    if (!applicantDigits) {
      showAppAlert('신청자 제시금액을 입력해 주세요.');
      return;
    }
    const posterDigits = String(
      (job as any).errandCurrentOfferDigits ||
        (job as any).errandPriceDigits ||
        job.payAmount ||
        '',
    ).replace(/\D/g, '');
    if (posterDigits && applicantDigits) {
      const pa = Number(posterDigits);
      const aa = Number(applicantDigits);
      if (Number.isFinite(pa) && Number.isFinite(aa) && aa < pa) {
        setShowErrandAmountCheckModal(true);
        return;
      }
    }
    await onErrandApply(job, applicantDigits);
  };

  if (!isOpen || !targetJob) return null;

  const bodyCopy = getErrandBodyContent(job, originListing) || '—';
  /** 의뢰내용 박스: 등록 시 입력한 「제목」(없으면 보조 라벨) — 심부름 페이지 카드와 동일한 우선순위 */
  const listingTitleCopy =
    getErrandListTitle(job) ||
    String((job as any).errandTitle || (job as any).title || '').trim() ||
    `${ERRAND_CATEGORY_CANONICAL} 의뢰`;

  /** 심부룸 목록 상세: 의뢰·제시금액·심부름상세(또는 안내)만 */
  if (isListDetail) {
    const listMapSource = mergeErrandMapSource(originForMap, job);
    const depLine = buildErrandDetailDepartureLine(
      listMapSource,
      originListing as Record<string, unknown> | null,
    );
    const destLine = buildErrandDetailDestinationLine(
      listMapSource,
      originListing as Record<string, unknown> | null,
    );
    const showRouteMap = depLine.length > 0 && destLine.length > 0;
    const listDepCoords = readErrandEndpointCoords(listMapSource, 'departure');
    const listDestCoords = readErrandEndpointCoords(listMapSource, 'destination');
    const authAt = String((job as any).authorAccountType || '').toLowerCase();
    const enterpriseListApplyAuthor =
      isErrandCategoryRow(job) &&
      (String((job as any).type) === 'posting' ||
        authAt === 'corporate' ||
        authAt.includes('employ'));

    const showOwnerActions = isOwner && status !== '매칭완료';
    const ownerCanCancel = status === '대기중' || status === '매칭중';
    const applicantDigitsOk = applicantOfferInput.replace(/\D/g, '').length > 0;
    const showProgressLockedMatch = !isOwner && standardMatchInProgress;
    /**
     * 신청자(라이더) 상세는 상태와 무관하게 [닫기]·[심부름매칭] 푸터를 유지한다.
     * 신청 불가 상태(확정·중복신청·매칭 진행 중 등)에서는 사유를 달아 비활성만 시킨다.
     * — 푸터가 사라져 닫기 버튼조차 없던 상태를 방지.
     */
    const showApplicantMatch = !isOwner;
    const applicantMatchDisabledReason = !isOwner
      ? errandUserAlreadyApplied
        ? '이미 신청한 심부름입니다'
        : errandListingLocked
          ? `이미 확정된 ${ERRAND_CATEGORY_CANONICAL}입니다`
          : showProgressLockedMatch
            ? '심부름 매칭 진행 중'
            : !onErrandApply || !canApply
              ? '지금은 매칭 신청을 할 수 없습니다'
              : !applicantDigitsOk
                ? '신청자 제시금액을 입력해 주세요'
                : undefined
      : undefined;

    /**
     * belowAppTopBar: 구인상세와 동일 — 페이지 MobileAppTopBar 유지(#mobile-scope 로그인 폰트),
     * 상세는 탭 아래 영역만 덮고 본문은 가로 풀폭.
     * fullOverlay: portal + 자체 상단바(레거시).
     */
    const belowAppTopBar = layoutMode === 'belowAppTopBar';
    const hasFooterDock = showOwnerActions || showApplicantMatch;
    const listDetailScrollClass = hasFooterDock
      ? MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS
      : MOBILE_TRADE_DETAIL_SCROLL_CLASS;
    const listDetailShellClass = belowAppTopBar
      ? `${MOBILE_TRADE_DETAIL_OVERLAY_CLASS} animate-[slideInRight_0.3s_ease-out]`
      : 'absolute inset-0 z-[120] flex h-full max-h-full min-h-0 w-full max-w-full flex-col overflow-hidden bg-[#020617] animate-[slideInRight_0.3s_ease-out]';

    const listDetailUi = (
      <>
        <div
          className={listDetailShellClass}
          role="dialog"
          aria-modal="true"
          aria-label={`${ERRAND_CATEGORY_CANONICAL}상세`}
        >
        {!belowAppTopBar && setCurrentView && onOpenMenu ? (
          <MobileAppTopBar
            pageTitle={listPageTitle}
            displayLoginName={displayLoginName}
            setCurrentView={setCurrentView}
            onOpenMenu={onOpenMenu}
            stickyHeader={false}
            hidePageTitleBar
            className={`z-[60] w-full max-w-full shrink-0 ${ERRAND_HEADER_CONTAINER}`}
            titleClassName={ERRAND_HEADER_THEME.title}
            userClassName={ERRAND_HEADER_THEME.user}
          />
        ) : null}
        <div className="w-full max-w-none shrink-0">
          <ErrandDetailTitleBar title={`${ERRAND_CATEGORY_CANONICAL}상세`} onBack={onClose} />
        </div>

        <div className={`${listDetailScrollClass} space-y-4`}>
          <ErrandListingCard
            item={errandRegistrantListingRecord(originListing, job) as any}
            inProgressMatchCount={
              status !== '매칭완료' && status !== '매칭확정'
                ? errandActivePendingApplicantCount(jid, allItems as any[])
                : undefined
            }
          />

          {/** 의뢰내용 — 제목·내용 구분 출력 */}
          <div className="relative overflow-hidden rounded-[1.35rem] border-2 border-amber-400/45 bg-gradient-to-b from-slate-900 via-[#0a1628] to-slate-950 p-5 shadow-[0_8px_40px_rgba(0,0,0,0.55)] ring-2 ring-amber-500/20">
            <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-amber-400/10 blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-24 w-full bg-gradient-to-t from-black/40 to-transparent" />

            <div className="relative space-y-3">
              <div className="flex items-center gap-2">
                <span className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
                <p className="text-[11px] font-semibold tracking-[0.22em] text-amber-200/85">의뢰 내용</p>
                <span className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
              </div>

              <div className="rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/12 via-amber-500/6 to-transparent px-4 py-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.12)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300/75">제목</p>
                <h3 className="mt-2 text-[15px] font-black leading-snug tracking-tight text-white">
                  {listingTitleCopy}
                </h3>
              </div>

              <div className="rounded-xl border border-white/12 bg-black/30 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">내용</p>
                <p className="mt-2 whitespace-pre-wrap text-[14px] leading-[1.7] text-white/88">{bodyCopy}</p>
              </div>
            </div>
          </div>

          {/** 의뢰내용 다음 줄: 등록자 제시금액 + (신청자만) 제시금액 입력 */}
          {(() => {
            const posterDigits = String(
              (job as any).errandCurrentOfferDigits ||
                (job as any).errandPriceDigits ||
                job.payAmount ||
                '',
            ).replace(/\D/g, '');
            const posterDisplay = posterDigits
              ? Number(posterDigits).toLocaleString('ko-KR')
              : '—';
            return (
              <div className="mt-3 space-y-2 rounded-[1.35rem] border border-cyan-500/20 bg-gradient-to-b from-slate-900/95 to-slate-950 p-4 shadow-xl ring-1 ring-white/[0.04]">
                <div className={`flex w-full gap-3 ${isOwner ? 'flex-col' : 'flex-row'}`}>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300/85">
                      등록자 제시금액
                    </p>
                    <div className="mt-1 flex min-h-[2.75rem] w-full items-center justify-end gap-1 rounded-lg border border-amber-400/35 bg-black/35 px-2.5 py-1.5">
                      <span className="min-w-0 flex-1 text-right font-mono text-[16px] font-black tabular-nums text-amber-100">
                        {posterDisplay}
                      </span>
                      <span className="shrink-0 text-[12px] font-bold text-amber-200/85">원</span>
                    </div>
                  </div>
                  {!isOwner ? (
                  <div className="flex min-w-0 flex-1 flex-col">
                    <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300/85">
                      신청자 제시금액
                    </label>
                    <div className="mt-1 flex min-h-[2.75rem] w-full items-center justify-end gap-1 rounded-lg border border-amber-400/35 bg-black/35 px-2.5 py-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="금액 입력"
                        value={
                          applicantOfferInput
                            ? Number(applicantOfferInput.replace(/\D/g, '') || '0').toLocaleString(
                                'ko-KR',
                              )
                            : ''
                        }
                        onChange={(e) => {
                          const digits = String(e.target.value || '').replace(/\D/g, '');
                          setApplicantOfferInput(digits);
                        }}
                        disabled={!canApply}
                        className="min-w-0 flex-1 bg-transparent text-right font-mono text-[16px] font-black tabular-nums text-amber-50 outline-none placeholder:text-white/30 disabled:opacity-60"
                      />
                      <span className="shrink-0 text-[12px] font-bold text-amber-200/85">원</span>
                    </div>
                  </div>
                  ) : null}
                </div>
                {!isOwner ? (
                <p className="text-[9px] leading-snug text-amber-100/80">
                  등록자 제시금액이 기본으로 채워집니다. 변경 후 「매칭」을 누르세요. 등록자 금액과 같으면 결제 없이 바로 매칭완료됩니다.
                </p>
                ) : null}
              </div>
            );
          })()}

          {showRouteMap ? (
            /* 일당 매칭신청확인(MatchingRequestModal) 지도와 동일: 흰 이중 테두리 프레임 */
            <div className="ilkkun-map-frame mt-5 w-full min-w-0">
              <div className="ilkkun-double-frame-inner">
                <ErrandStraightLineMap
                  departureLine={depLine}
                  destinationLine={destLine}
                  departureCoords={listDepCoords}
                  destinationCoords={listDestCoords}
                  listingId={getErrandMapRouteListingId(job, originForMap) || null}
                  uiRouteCoordinates={parseUiRouteCoordinates(
                    (listMapSource as Record<string, unknown>)?.uiRouteCoordinates,
                  )}
                  height={ILKKUN_MAP_SLOT_HEIGHT}
                  embedded={false}
                  mapInteractive
                  enableUserGps
                  distanceLabel={errandStraightDistanceLabel(listMapSource)}
                  registrantAccent={enterpriseListApplyAuthor ? 'corporate' : 'personal'}
                  className="relative isolate w-full min-h-[350px] min-w-0 rounded-lg overflow-hidden"
                />
              </div>
            </div>
          ) : null}

          {/** 매칭 단계가 끝난 상태(소유자·잠금·이미 신청·협상 중) — 푸터 버튼 대신 안내 메시지 */}
          {isListDetail && errandUserAlreadyApplied && !isOwner ? (
            <button
              type="button"
              disabled
              title="이미 신청되어 진행 중입니다. 동일 건에 중복 신청할 수 없습니다."
              className="mt-4 flex w-full cursor-not-allowed items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] py-4 text-[15px] font-black tracking-wide text-white/35 shadow-none"
            >
              진행중
            </button>
          ) : null}

          {isListDetail && !canApply && !errandUserAlreadyApplied && pendingNegotiation && isParticipantOnOrigin ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoMatchHistory?.();
              }}
              className="mt-4 flex w-full items-center justify-center rounded-2xl border border-teal-500/40 bg-teal-950/50 py-3.5 text-sm font-bold text-teal-100 transition hover:bg-teal-900/50"
            >
              매칭내역에서 진행 상황 보기
            </button>
          ) : null}

          {isListDetail && errandListingLocked && !isOwner ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-center text-[12px] text-white/50">
              이미 확정된 {ERRAND_CATEGORY_CANONICAL}입니다.
            </p>
          ) : null}
        </div>

        {showOwnerActions ? (
          <MobileListingDetailFooterDock>
            <ErrandListingDetailOwnerFooter
              embedded
              onClose={() => onClose()}
              onEdit={() => {
                onClose();
                onEditErrandListing?.(job as Record<string, unknown>);
              }}
              editDisabled={!onEditErrandListing}
              onDelete={() => {
                if (!onCancelErrandListing) return;
                showAppConfirm('삭제하시겠습니까?', {
                  onYes: () => {
                    void Promise.resolve(onCancelErrandListing(job as Record<string, unknown>)).then(
                      () => onClose(),
                    );
                  },
                });
              }}
              deleteDisabled={!ownerCanCancel || !onCancelErrandListing}
            />
          </MobileListingDetailFooterDock>
        ) : null}

        {showApplicantMatch ? (
          <MobileListingDetailFooterDock>
            <RecruitListingDetailMatchFooter
              embedded
              onClose={() => onClose()}
              onMatch={() => void handleListApply()}
              matchDisabledReason={applicantMatchDisabledReason}
              matchDisabledButtonLabel="심부름 매칭 진행 중"
              showMatchDisabledLabel={showProgressLockedMatch}
              buttonLabel="심부름매칭"
            />
          </MobileListingDetailFooterDock>
        ) : null}
      </div>
      {showErrandAmountCheckModal ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="errand-amount-check-title"
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-b from-slate-900 via-[#0b1220] to-slate-950 shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
            <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-3">
              <p
                id="errand-amount-check-title"
                className="text-center text-[11px] font-black uppercase tracking-[0.2em] text-amber-200/95"
              >
                금액 안내
              </p>
            </div>
            <div className="px-5 py-6 text-center">
              <p className="text-[15px] font-bold leading-relaxed text-white/92">
                금액 확인후 진행해 주세요
              </p>
              <p className="mt-2 text-[12px] leading-snug text-white/45">
                신청 제시 금액이 등록자 제시 금액보다 낮습니다. 금액을 다시 확인한 뒤 진행해 주세요.
              </p>
            </div>
            <div className="border-t border-white/[0.06] bg-black/20 px-4 py-3">
              <button
                type="button"
                onClick={() => setShowErrandAmountCheckModal(false)}
                className="w-full rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 py-3 text-[14px] font-black text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)] transition active:scale-[0.99]"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </>
    );
    if (belowAppTopBar) return listDetailUi;
    return createPortal(listDetailUi, getIlkkunPortalRoot());
  }

  /** 진행내역에서 연 상세: 협상 + 매칭 확정 후 실행 */
  const mapSourceJob = mergeErrandMapSource(originForMap, job);
  const mhDep = buildErrandDetailDepartureLine(
    mapSourceJob,
    originListing as Record<string, unknown> | null,
  );
  const mhDest = buildErrandDetailDestinationLine(
    mapSourceJob,
    originListing as Record<string, unknown> | null,
  );
  const mhShowMap = mhDep.length > 0 && mhDest.length > 0;
  const mhDepCoords = readErrandEndpointCoords(mapSourceJob, 'departure');
  const mhDestCoords = readErrandEndpointCoords(mapSourceJob, 'destination');
  const mhDistLabel = errandStraightDistanceLabel(mapSourceJob);
  const mhBodyCopy = getErrandBodyContent(job, originListing) || '—';
  const mhAddressLine = String(
    job.address ||
      (originListing && originListing.address) ||
      '',
  ).trim();

  /** SubPageView 진행내역 심부름 매칭 행과 동일: 원글·MH 병합 → ErrandListingCard */
  const mhListingCardItem = mergeErrandOriginIntoMatchRow(job, originListing) as Record<string, unknown>;
  const mhCardNegotiationCountdown =
    errandDeadlineAt > 0 &&
    pendingNegotiation &&
    (isOwner || isRunner);

  const isMatchedConfirmed =
    status === '매칭확정' || String((job as any).errandStatus || '') === 'matched';
  const errandExecutionStarted = !!(job as any).errandExecutionStarted;
  const errandPosterCompleteDone = !!(job as any).errandPosterCompleteDone;
  const errandRunnerCompleteDone = !!(job as any).errandRunnerCompleteDone;
  const isErrandFullyComplete =
    status === '매칭완료' || (errandPosterCompleteDone && errandRunnerCompleteDone);

  const showErrandMatchHistoryHideDock =
    isFromMatchHistoryRow &&
    (isOwner || isRunner) &&
    !isErrandFullyComplete &&
    (pendingNegotiation || isMatchedConfirmed);

  const buyerUidForChat = String(matchReqUid || '').trim();
  const canOpenErrandChat =
    !!onOpenTradeChat &&
    !!originListing &&
    !!buyerUidForChat &&
    isMatchedConfirmed &&
    (isOwner || isRunner);

  const openErrandMatchChat = () => {
    if (!canOpenErrandChat || !originListing) {
      showAppAlert('채팅을 열 수 없습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    onOpenTradeChat?.({
      item: originListing,
      listPageTitle,
      forcedRoomBuyerUserId: buyerUidForChat,
      forcedBuyerDisplayName: requesterName || '신청자',
    });
    onClose();
  };

  const handleErrandStart = async () => {
    if (!isRunner || !isMatchedConfirmed || errandExecutionStarted) return;
    await onPatchJob(jid, { errandExecutionStarted: true });
    showAppAlert(`${ERRAND_CATEGORY_CANONICAL} 시작을 표시했습니다. 등록자가 완료를 누를 수 있습니다.`);
  };

  const handleErrandPosterComplete = async () => {
    if (!isOwner || !isMatchedConfirmed || !errandExecutionStarted || errandPosterCompleteDone) return;
    const both = errandRunnerCompleteDone;
    await onPatchJob(jid, {
      errandPosterCompleteDone: true,
      ...(both
        ? { status: '매칭완료', reviewEligible: true, errandFullyCompletedAt: Date.now() }
        : {}),
    });
    showAppAlert(both ? `${ERRAND_CATEGORY_CANONICAL}이 최종 완료되었습니다.` : '등록자 측 완료를 표시했습니다.');
  };

  const handleErrandRunnerComplete = async () => {
    if (!isRunner || !isMatchedConfirmed || !errandExecutionStarted || errandRunnerCompleteDone) return;
    const both = errandPosterCompleteDone;
    await onPatchJob(jid, {
      errandRunnerCompleteDone: true,
      ...(both
        ? { status: '매칭완료', reviewEligible: true, errandFullyCompletedAt: Date.now() }
        : {}),
    });
    showAppAlert(both ? `${ERRAND_CATEGORY_CANONICAL}이 최종 완료되었습니다.` : '신청자 측 완료를 표시했습니다.');
  };

  return createPortal(
    <div className="absolute inset-0 z-[120] flex h-full max-h-full min-h-0 w-full max-w-full flex-col overflow-hidden overscroll-none bg-[#020617] animate-[slideInRight_0.3s_ease-out]">
      <div className="w-full max-w-full shrink-0">
        <ErrandDetailTitleBar title={`${ERRAND_CATEGORY_CANONICAL} 매칭`} onBack={onClose} />
      </div>

      {/** 본문 스크롤 — 하단 도크 없이 페이지 본문에 버튼 배치 */}
      <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden">
        <div className={`scrollbar-hide min-h-0 min-w-0 w-full max-w-full flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 pb-4 pt-3 [-webkit-overflow-scrolling:touch] touch-pan-y ${ERRAND_PAGE_CONTENT_SLOT}`}>
          <div className={`${MATCH_HISTORY_ERRAND_SHELL} w-full max-w-full min-w-0 p-3`}>
            <div className="mb-0">
              <ErrandListingCard
                item={mhListingCardItem as any}
                glyphOverlay={
                  mhCardNegotiationCountdown ? (
                    <ErrandNegotiationCountdown deadlineMs={errandDeadlineAt} />
                  ) : undefined
                }
              />
            </div>
          </div>

          <div className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-4">
            <p className="text-[10px] font-bold text-amber-200/80">의뢰 내용</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-white/90">{mhBodyCopy}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-white/55">
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1">
                <HandCoins size={12} className="text-amber-300" />
                제시 {formatWon(String((job as any).errandPriceDigits || job.payAmount || ''))}
              </span>
              {currentDigits ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2 py-1 text-emerald-200">
                  협의 중 {formatWon(currentDigits)}
                </span>
              ) : null}
            </div>
            {mhAddressLine ? (
              <div className="mt-2 flex items-start gap-2 text-[11px] text-white/50">
                <MapPin size={14} className="mt-0.5 shrink-0 text-cyan-400/80" />
                <span>{mhAddressLine}</span>
              </div>
            ) : null}
          </div>

          {mhShowMap ? (
            <div className="w-full min-w-0 space-y-2">
              {mhDistLabel ? (
                <p className="text-center text-[11px] font-semibold tabular-nums text-white/75">{mhDistLabel}</p>
              ) : null}
              <div className="ilkkun-map-frame w-full min-w-0 rounded-xl border-2 border-white shadow-[0_0_0_1px_rgba(255,255,255,0.35)]">
                <div className="ilkkun-double-frame-inner">
                  <ErrandStraightLineMap
                    departureLine={mhDep}
                    destinationLine={mhDest}
                    departureCoords={mhDepCoords}
                    destinationCoords={mhDestCoords}
                    listingId={getErrandMapRouteListingId(job, originForMap) || null}
                    uiRouteCoordinates={parseUiRouteCoordinates(
                      (mapSourceJob as Record<string, unknown>)?.uiRouteCoordinates,
                    )}
                    height={ILKKUN_MAP_SLOT_HEIGHT}
                    embedded={false}
                    mapInteractive
                    enableUserGps
                    distanceLabel={mhDistLabel}
                    className="relative isolate w-full min-h-[280px] min-w-0 rounded-lg overflow-hidden"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/** [등록자 전용] 진행내역 매칭 행 — 신청자 정보 + 신청자 제시금액·금액확정 + 2차 제시금액·전송 */}
          {isOwner && pendingNegotiation ? (
            <>
              <ErrandApplicantInfoCard
                job={job as Record<string, unknown>}
                canRevealContact={isMatchedConfirmed}
              />

              {(() => {
                const applicantSuggestedDigits = String(
                  (job as any).errandApplicantSuggestedDigits || '',
                ).replace(/\D/g, '');
                const useDigits = applicantSuggestedDigits || currentDigits;
                const applicantSuggestedLabel = useDigits
                  ? `${Number(useDigits).toLocaleString('ko-KR')}원`
                  : '—';
                const posterRemainOffers = Math.max(0, MAX_OFFERS_PER_SIDE - errandPosterOffers);
                const posterListedDigitsMh = String((job as any).errandPriceDigits || '').replace(
                  /\D/g,
                  '',
                );
                const isEqualOfferPendingPosterFinal =
                  posterListedDigitsMh.length > 0 &&
                  useDigits.length > 0 &&
                  posterListedDigitsMh === useDigits;
                return (
                  <>
                    {/** ① 신청자 제시금액 + 확정(등록액=신청액) 또는 금액확정(협상) */}
                    <div className="rounded-xl border border-emerald-500/30 bg-slate-900/85 p-3 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                      <p className="mb-2 text-[10px] font-bold text-emerald-200/85">
                        신청자 제시금액
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="min-w-0 flex-1 rounded-lg border border-emerald-400/40 bg-emerald-950/40 px-3 py-2">
                          <p className="text-[15px] font-black tabular-nums text-emerald-200">
                            {applicantSuggestedLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAcceptApplicantPrice()}
                          disabled={!useDigits}
                          className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-black text-white shadow-[0_4px_16px_rgba(16,185,129,0.28)] transition active:scale-[0.99] ${
                            useDigits
                              ? 'bg-gradient-to-b from-emerald-600/95 to-emerald-700/90'
                              : 'cursor-not-allowed bg-white/10 text-white/40'
                          }`}
                        >
                          {isEqualOfferPendingPosterFinal ? '확정' : '금액확정'}
                        </button>
                      </div>
                      <p className="mt-2 text-[9px] leading-snug text-white/40">
                        {isEqualOfferPendingPosterFinal
                          ? `확정 시 최종 매칭완료로 전환되며, 같은 ${ERRAND_CATEGORY_CANONICAL}의 다른 진행 건은 정리되고 「심부름매칭」 탭에서 확인할 수 있습니다.`
                          : '금액확정 시 신청자 제시금액으로 매칭이 확정됩니다.'}
                      </p>
                    </div>

                    {/** ② 제시금액 2차 입력(콤마 자동) + 전송 버튼 — 등록자가 신청자에게 카운터 오퍼 */}
                    <div className="rounded-xl border border-amber-400/40 bg-slate-900/90 p-3 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                      <p className="mb-2 text-[10px] font-bold text-amber-200/85">
                        제시금액 2차 (등록자 → 신청자)
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={priceCommaPreview}
                          onChange={(e) =>
                            setPriceInput(String(e.target.value || '').replace(/\D/g, ''))
                          }
                          placeholder="2차 제시금액 (콤마 자동)"
                          className="min-w-0 flex-1 rounded-lg border border-amber-400/40 bg-black/40 px-3 py-2 text-sm tabular-nums text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void submitCounterOffer(true)}
                          disabled={!priceInput || posterRemainOffers <= 0}
                          className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-black text-white shadow-[0_4px_16px_rgba(217,119,6,0.28)] transition active:scale-[0.99] ${
                            !priceInput || posterRemainOffers <= 0
                              ? 'cursor-not-allowed bg-white/10 text-white/40'
                              : 'bg-gradient-to-b from-amber-600/95 to-amber-700/90'
                          }`}
                        >
                          전송
                        </button>
                      </div>
                      <p className="mt-2 text-[9px] leading-snug text-white/40">
                        2차 제시 횟수 {errandPosterOffers}/{MAX_OFFERS_PER_SIDE} · 전송 시
                        신청자에게 즉시 전달됩니다.
                      </p>
                    </div>

                    {/** ③ 잔여시간 + 매칭 취소 — 매칭 승낙은 위 「금액확정」으로 대체 */}
                    <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                      {errandDeadlineAt > 0 ? (
                        <div className="flex items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-gradient-to-r from-black/35 via-amber-950/25 to-black/35 px-3 py-2">
                          <Clock size={14} className="shrink-0 text-amber-300/90" />
                          <span className="text-[10px] font-bold uppercase tracking-wide text-amber-200/85">
                            잔여시간
                          </span>
                          <span className="text-sm font-black tabular-nums text-amber-100">
                            {fmtRemain(remainMs)}
                          </span>
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void handleCancelMatch()}
                        className={`${ERRAND_HANDOVER_PAIR_BTN} mt-2 w-full border-rose-300/40 bg-rose-400/[0.08] text-rose-100`}
                      >
                        <Ban size={15} strokeWidth={2.25} />
                        매칭 취소
                      </button>
                    </div>
                  </>
                );
              })()}
            </>
          ) : null}

          {/** [신청자 전용] 진행내역 매칭 행 — 기존 협상 UI 유지 */}
          {isRunner && pendingNegotiation ? (
            <>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="mb-2 text-[10px] font-bold text-white/50">금액 제시 (최대 2회)</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      priceInput && Number(priceInput) > 0
                        ? Number(priceInput).toLocaleString('ko-KR')
                        : ''
                    }
                    onChange={(e) =>
                      setPriceInput(String(e.target.value || '').replace(/\D/g, ''))
                    }
                    placeholder="제시금액 (콤마 자동)"
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm tabular-nums text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void submitCounterOffer(false)}
                    className="shrink-0 rounded-lg bg-amber-600/90 px-3 py-2 text-[11px] font-bold text-white shadow-[0_4px_16px_rgba(217,119,6,0.25)]"
                  >
                    제시
                  </button>
                </div>
                <p className="mt-2 text-[9px] text-white/35">
                  등록 {errandPosterOffers}/{MAX_OFFERS_PER_SIDE} · 수행 {errandRunnerOffers}/
                  {MAX_OFFERS_PER_SIDE}
                </p>
              </div>

              <div className="rounded-xl border border-amber-400/35 bg-slate-900/90 p-3 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                <p className="text-center text-[10px] font-bold leading-snug tracking-wide text-white/55">
                  합의 금액이 있으면 매칭 승낙을 눌러 주세요.
                </p>
                {errandDeadlineAt > 0 ? (
                  <div className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-gradient-to-r from-black/35 via-amber-950/25 to-black/35 px-3 py-2.5">
                    <Clock size={16} className="shrink-0 text-amber-300/90" />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-amber-200/90">잔여시간</span>
                    <span className="text-sm font-black tabular-nums text-amber-100">{fmtRemain(remainMs)}</span>
                  </div>
                ) : (
                  <div className="mt-2 flex items-center justify-center rounded-xl border border-amber-400/35 bg-slate-900/80 px-3 py-2 text-[10px] font-bold text-amber-200/80">
                    잔여시간 —
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCancelMatch()}
                    className={`${ERRAND_HANDOVER_PAIR_BTN} border-rose-300/40 bg-rose-400/[0.08] text-rose-100`}
                  >
                    <Ban size={15} strokeWidth={2.25} />
                    매칭 취소
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAcceptPrice()}
                    className={`${ERRAND_HANDOVER_PAIR_BTN} border-emerald-300/40 bg-emerald-400/[0.08] text-emerald-50`}
                  >
                    <CheckCircle2 size={15} strokeWidth={2.25} />
                    매칭 승낙
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {isErrandFullyComplete ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 py-4 text-emerald-200">
              <CheckCircle2 size={20} /> {`${ERRAND_CATEGORY_CANONICAL} 최종 완료`}
            </div>
          ) : null}
        </div>
        {showErrandMatchHistoryHideDock ? (
          <MobileListingDetailFooterDock
            notice={
              <p className="text-center text-[10px] font-bold leading-snug tracking-wide text-white/55">
                {isMatchedConfirmed
                  ? isRunner
                    ? `메시지로 연락한 뒤 ${ERRAND_CATEGORY_CANONICAL} 시작·각자 완료를 진행해 주세요.`
                    : '메시지로 연락한 뒤 완료 시각을 맞춰 주세요.'
                  : `매칭 확정 후 메시지·${ERRAND_CATEGORY_CANONICAL} 시작(신청자)·완료를 이용할 수 있습니다.`}
              </p>
            }
          >
            <div className={`flex w-full min-w-0 gap-1.5`}>
              <button
                type="button"
                onClick={openErrandMatchChat}
                disabled={!canOpenErrandChat}
                title={!canOpenErrandChat ? '매칭 확정 후 채팅을 열 수 있습니다.' : undefined}
                className={`${ERRAND_HANDOVER_PAIR_BTN} min-w-0 flex-1 border-amber-300/45 bg-amber-400/[0.1] text-[10px] leading-tight text-amber-50 disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <MessageCircle size={15} strokeWidth={2.25} className="shrink-0" />
                메시지
              </button>
              {isRunner ? (
                <button
                  type="button"
                  onClick={() => void handleErrandStart()}
                  disabled={!isMatchedConfirmed || errandExecutionStarted}
                  title={
                    !isMatchedConfirmed
                      ? '매칭 확정 후 이용할 수 있습니다.'
                      : errandExecutionStarted
                        ? '이미 시작되었습니다.'
                        : undefined
                  }
                  className={`${ERRAND_HANDOVER_PAIR_BTN} min-w-0 flex-1 border-sky-300/40 bg-sky-400/[0.08] text-[10px] leading-tight text-sky-50 disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <Play size={15} strokeWidth={2.25} className="shrink-0" />
                  {`${ERRAND_CATEGORY_CANONICAL}시작`}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  isRunner ? void handleErrandRunnerComplete() : void handleErrandPosterComplete()
                }
                disabled={
                  isRunner
                    ? !isMatchedConfirmed ||
                      !errandExecutionStarted ||
                      errandRunnerCompleteDone
                    : !isMatchedConfirmed ||
                      !errandExecutionStarted ||
                      errandPosterCompleteDone
                }
                title={
                  !isMatchedConfirmed
                    ? '매칭 확정 후 이용할 수 있습니다.'
                    : !errandExecutionStarted
                      ? '수행자가 시작한 뒤 완료할 수 있습니다.'
                      : undefined
                }
                className={`${ERRAND_HANDOVER_PAIR_BTN} min-w-0 flex-1 border-emerald-300/40 bg-emerald-400/[0.08] text-[10px] leading-tight text-emerald-50 disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <Check size={15} strokeWidth={2.25} className="shrink-0" />
                {ERRAND_COMPLETED_PAGE_TITLE}
              </button>
            </div>
          </MobileListingDetailFooterDock>
        ) : null}
      </div>
    </div>,
    getIlkkunPortalRoot(),
  );
};

export default ErrandMatchingModal;
