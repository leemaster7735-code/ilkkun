import React, { useReducer, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { HardHat, Briefcase, CheckCircle, Loader2, Calendar, Users, Search, ChevronRight, ChevronUp, ChevronDown, ShieldCheck, Settings, ToggleRight, ToggleLeft, Plus, ExternalLink, Save, RefreshCw, DollarSign, Trash2, LayoutTemplate, MapPin, Ban, UserMinus, User, Mail, Images, Phone } from 'lucide-react';
import { UserRegistrationData, AdminGrade, Banner } from '../../../types';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import Sidebar from '../components/Sidebar';
import TopBar from '../components/TopBar';
import StatsCards from '../components/StatsCards';
import RoadArrow from '../components/RoadArrow';
import TacticalHudPanel from '../components/TacticalHudPanel';
import RealtimeMonitoringMap from '../components/RealtimeMonitoringMap';
import UserDetailModal from '../modals/UserDetailModal';
import LiveMatchDetailModal, { type LiveMatchDetailContext } from '../modals/LiveMatchDetailModal';
import {
  cancelAdminJobMatch,
  deleteAdminJob,
  patchAdminJob,
  resolveAdminJobDeleteRouteId,
} from '../../../services/admin/adminJobsAdminApi';
import MemberApprovalModal from '../modals/MemberApprovalModal';
import RealEstateListingDetailModal from '../modals/RealEstateListingDetailModal';
import AllMemberDetailModal from '../modals/AllMemberDetailModal';
import AdminMultiChatLauncher from '../multichat/AdminMultiChatLauncher';
import AdInquiryLauncher from '../adinquiry/AdInquiryLauncher';
import { adminUiReducer, initialAdminUiState, type AdminUiState } from '../state/adminUiReducer';
import { statsRepo } from '../../../services/repositories';
import { bannerRepo } from '../../../services/repositories/bannerRepo';
import { fetchMobileBannersMerged, saveMobileBannersMerged } from '../../../services/banners/mobileBannerApi';
import {
  compressImageFileForBannerDataUrl,
  shrinkBannerImagesForUploadIfLarge,
} from '../../../services/media/compressImageForBannerUpload';
import { StatsRange, DashboardStats } from '../../../services/repositories/statsRepo';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';
import RealEstateAdminPanel from './RealEstateAdminPanel';
import ProductAuctionAdminPanel from './ProductAuctionAdminPanel';
import ErrandAdminPanel from './ErrandAdminPanel';
import CommunityInfoAdminPanel from './CommunityInfoAdminPanel';
import ChatInfoAdminPanel from './ChatInfoAdminPanel';
import PerfDashboardView from './PerfDashboardView';
import { formatFullDateTime, formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import { mergeAdminRowsById } from '../../../services/admin/adminListDeltaMerge';
import { useAdminJobsEventsSse } from '../../../hooks/useAdminJobsEventsSse';
import PageNoticeAdminPanel from './PageNoticeAdminPanel';
import AdminSettingsPanel from './AdminSettingsPanel';
import RegistrationFeeAdminPanel from './RegistrationFeeAdminPanel';
import RatingAdminPanel from './RatingAdminPanel';
import PageAdsAdminPanel from './PageAdsAdminPanel';
import WorkerPointInOutView from '../components/WorkerPointInOutView';
import WorkerPointHistoryView from '../components/WorkerPointHistoryView';
import {
  decomposeBannerPeriodToMonthsAndDays,
  endDateFromStartMonthsAndExtraDays,
} from '../../../services/pageAds/pageAdConstants';
import {
  generateDistinctBannerNumericId,
  mainBannerOrderBounds,
  normalizeMainBannerOrders,
  setMainBannerOrder,
  shiftMainBannerOrder,
} from '../../../services/banners/bannerContactUtils';
import {
  ensureAllBannersManagementNos,
  generateBannerManagementNo,
} from '../../../services/banners/bannerManagementNo';
import LiveMatchAvatar from '../components/LiveMatchAvatar';
import BannerAdManagerFields from '../components/BannerAdManagerFields';
import BannerAdminCompactMetaFields from '../components/BannerAdminCompactMetaFields';
import BannerAdminMixedCardBody from '../components/BannerAdminMixedCardBody';
import BannerAdminPreviewBadges from '../components/BannerAdminPreviewBadges';
import DashboardSystemOverview from '../components/DashboardSystemOverview';
import NexusAnalyticsDeck from '../components/NexusAnalyticsDeck';
import {
  loadRealtimeMonitoringPayload,
  type MonitorMatchArrow,
  type MonitorTradePin,
  type MonitorMemberPin,
} from '../../../services/monitoring/realtimeMonitoringPayload';
import {
  MONITOR_MAP_BROADCAST_CHANNEL,
  MONITOR_MAP_AUTO_SYNC_MS,
  type MonitorMapBroadcastMessage,
} from '../../../services/monitoring/monitorMapSyncChannel';
import {
  dispatchAdminJobsListRefresh,
  subscribeAdminJobsListRefresh,
} from '../../../services/jobs/adminJobsListRefreshListen';
import { writeMonitorMapPopoutSessionHandoff } from '../../../services/admin/monitorMapPopoutHandoff';
import { loadAdminTopBarCounts, type AdminTopBarCounts } from '../../../services/admin/adminJobCounts';
import '../../../styles/admin.dashboard.css';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import { ensureNaverMapsReady } from '../../../services/map/naverMapsLoader';
import '../../../styles/memberSignupPreview.css';
import { formatSignupEmailPreview, countSubmittedSignupImages } from '../utils/memberSignupAdminDisplay';
import {
  notifyMemberSignupApprovedPush,
  notifyMemberSignupRejectedPush,
} from '../../../services/notification/memberSignupPush';
import {
  adminDeleteWithdrawnMember,
  adminForceWithdrawMember,
  approveSignupRemote,
  isMemberSignupApiEnabled,
  MemberProfileEndpointMissingError,
  rejectSignupRemote,
  updateMemberProfileRemote,
} from '../../../services/admin/memberSignupApi';
import {
  fetchLiveMatchingAdmin,
  isLiveMatchingAdminApiEnabled,
  type LiveMatchingAdminRow,
} from '../../../services/admin/liveMatchingAdminApi';
import {
  fetchGuinRealtimeCompleteAdmin,
  isGuinRealtimeCompleteAdminApiEnabled,
} from '../../../services/admin/guinRealtimeCompleteAdminApi';
import { liveMatchMemberRoleLabel, liveAdminRowToMockUser } from '../../../services/admin/liveMatchingRowMapping';
import {
  LIVE_MATCHING_BROADCAST_CHANNEL,
  type LiveMatchingBroadcastMessage,
} from '../../../services/monitoring/liveMatchingSyncChannel';
import { writeLiveMatchingPopoutSessionHandoff } from '../../../services/admin/liveMatchingPopoutHandoff';
import LiveMatchingTacticalRows from '../components/LiveMatchingTacticalRows';
import TacHudLiveRecruitingMark from '../components/TacHudLiveRecruitingMark';
import type { MockUser } from '../types';
import { ADMIN_SQUARE_THUMB_BOX, ADMIN_SQUARE_THUMB_IMG } from '../utils/adminPhotoClasses';
import { adminConfirm, adminAlert } from '../../../utils/adminDialog';

/** 신규가입·전체회원 목록 공통 페이지 크기 */
const MEMBER_LIST_PAGE_SIZE = 30;

function formatMemberPointBalanceWon(n: number | undefined): string {
  return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ko-KR');
}

function localYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** `YYYY-MM-DD` 기준으로 달만 더한 로컬 종료일 — `toISOString()` UTC 밀림 방지(모바일 노출 기간과 일치) */
function addCalendarMonthsLocalYmd(startYmd: string, deltaMonths: number): string {
  const parts = String(startYmd || '')
    .trim()
    .split('-')
    .map((v) => parseInt(v, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const d = new Date();
    d.setMonth(d.getMonth() + deltaMonths);
    return localYmd(d);
  }
  const [y, m, day] = parts;
  const dt = new Date(y, m - 1, day);
  dt.setMonth(dt.getMonth() + deltaMonths);
  return localYmd(dt);
}

/** 제목·이미지가 모두 빈 새 카드만 API에서 제외(하단만 제목 또는 이미지 있는 행이 빠져 슬롯 전체가 지워지는 문제 방지) */
function isFullyEmptyBannerDraft(b: Banner): boolean {
  return (
    String(b.title || '').trim().length === 0 && String(b.image || '').trim().length === 0
  );
}

function bannerAdminSlot(b: Banner): 'top' | 'bottom' {
  return b.position === 'bottom' ? 'bottom' : 'top';
}

/** 실시간완료 목록 — 출근 완료 / 미출근 구분 + 공통 필터 */
function guinArchiveRowToMockUser(row: LiveMatchingAdminRow): MockUser {
  const base = liveAdminRowToMockUser(row);
  return {
    ...base,
    status: '매칭완료',
    employmentType: (row.employmentType || row.category || '구인') as MockUser['employmentType'],
    guinArchiveOrigin: true,
    guinRealtimeCompleteOriginId: row.guinRealtimeCompleteOriginId,
    matchHistoryId: row.matchHistoryId,
    authorLoginId: row.authorLoginId ?? base.authorLoginId,
    applicantLoginId: row.applicantLoginId ?? base.applicantLoginId,
  };
}

function matchesCompletedFilter(
  match: MockUser,
  filters: AdminUiState['matchFilters'],
  mode: 'attended' | 'no_show',
): boolean {
  if (String(match.status || '').trim() !== '매칭완료') return false;
  if (mode === 'attended' && match.noShow) return false;
  if (mode === 'no_show' && !match.noShow) return false;
  const { searchText, startDate, endDate, employmentType } = filters;
  const q = searchText.trim().toLowerCase();
  if (employmentType && (match.employmentType || '') !== employmentType) return false;
  const today = localYmd(new Date());
  const effStart = String(startDate || '').trim() || today;
  const effEnd = String(endDate || '').trim() || today;
  const ymd = localYmd(new Date(match.date));
  if (ymd < effStart) return false;
  if (ymd > effEnd) return false;
  if (q) {
    const hay = `${match.name} ${match.target?.name || ''} ${match.category || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

/** 신규가입·전체회원 카드 제목: 개인은 성명, 기업은 상호만(없으면 성명) */
function signupListCardTitle(u: UserRegistrationData): string {
  if (u.role === 'Worker') return u.name;
  const trade = (u.tradeName || u.business?.name || '').trim();
  return trade || u.name;
}


interface AdminDashboardProps {
  onLogout: () => void;
  recentUsers: UserRegistrationData[];
  adminGrade: AdminGrade;
  adminId: string;
  onUpdateUserStatus: (userId: string, newStatus: 'Active' | 'Pending' | 'Hold') => void;
  /** 승인/반려 후 부모에서 신규가입 목록 API 재조회 등 */
  onMemberDirectoryChanged?: () => void;
  /** 모바일 부동산·점포임대 등록 목록(API 연동 시 부모에서 주입) */
  realEstateListings: RealEstateAdminListing[];
  /** 부동산 목록 API 실패 시 메시지(선택) */
  realEstateListingsError?: string | null;
  /** 부동산 등록 「숨김」(관리자 목록 soft-delete) */
  onHideRealEstateListing?: (listing: RealEstateAdminListing) => void | Promise<void>;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ 
    onLogout,
    recentUsers,
    adminGrade,
    adminId,
    onUpdateUserStatus,
    onMemberDirectoryChanged,
    realEstateListings,
    realEstateListingsError,
    onHideRealEstateListing,
}) => {
  const [state, dispatch] = useReducer(adminUiReducer, initialAdminUiState);
  const [statsRange, _setStatsRange] = useState<StatsRange>('today');
  const [dashboardData, setDashboardData] = useState<DashboardStats | null>(null);
  const dashboardLoadedRef = useRef(false);
  
  // Member Management State
  const [selectedMember, setSelectedMember] = useState<UserRegistrationData | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<UserRegistrationData[]>(recentUsers);
  const [allMembersSearch, setAllMembersSearch] = useState('');
  const [allMemberDetail, setAllMemberDetail] = useState<UserRegistrationData | null>(null);
  const [allMembersPage, setAllMembersPage] = useState(1);
  const [newMembersPage, setNewMembersPage] = useState(1);

  useEffect(() => {
    setDirectoryUsers(recentUsers);
  }, [recentUsers]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = window.location.hash.replace(/^#\/?/i, '').trim();
    const seg = raw.split(/[?/&#]/)[0]?.toLowerCase() ?? '';
    if (seg === 'perf-dashboard' || seg === 'admin/perf-dashboard') {
      dispatch({ type: 'SET_TAB', tab: 'perf_dashboard' });
    }
  }, []);

  const [loading, setLoading] = useState(false);
  const [_statsLoading, setStatsLoading] = useState(false);
  const [livePersonalRows, setLivePersonalRows] = useState<MockUser[]>([]);
  const [liveCorporateRows, setLiveCorporateRows] = useState<MockUser[]>([]);
  const [guinRealtimeCompleteRows, setGuinRealtimeCompleteRows] = useState<MockUser[]>([]);
  const [liveMatchingError, setLiveMatchingError] = useState<string | null>(null);
  /** API 연결 실패 상태 표시 */
  const [liveMatchDemoFallback, setLiveMatchDemoFallback] = useState(false);
  const [liveMatchDetail, setLiveMatchDetail] = useState<{
    row: MockUser;
    context: LiveMatchDetailContext;
  } | null>(null);
  const [realEstateListingDetail, setRealEstateListingDetail] = useState<RealEstateAdminListing | null>(null);

  const [monitorMatchArrows, setMonitorMatchArrows] = useState<MonitorMatchArrow[]>([]);
  const [monitorTradePins, setMonitorTradePins] = useState<MonitorTradePin[]>([]);
  const [monitorMemberPins, setMonitorMemberPins] = useState<MonitorMemberPin[]>([]);
  const [monitorMapLoading, setMonitorMapLoading] = useState(false);
  /** 자동 새로고침(silent) 중 — 우측 새로고침 아이콘 회전용 */
  const [monitorSilentRefreshing, setMonitorSilentRefreshing] = useState(false);
  const [monitorMapError, setMonitorMapError] = useState<string | null>(null);
  /** `지도 분리`로 연 팝업 창 — 열려 있으면 메인과 동시에 데이터 갱신·동기화 */
  const [monitorDetachedWindow, setMonitorDetachedWindow] = useState<Window | null>(null);
  /** 같은 탭 재클릭 시 지도 컴포넌트 강제 리마운트 */
  const [monitorMapMountKey, setMonitorMapMountKey] = useState(0);
  const monitorBcRef = useRef<BroadcastChannel | null>(null);
  const monitorSyncPayloadRef = useRef({
    matchArrows: [] as MonitorMatchArrow[],
    tradePins: [] as MonitorTradePin[],
    memberPins: [] as MonitorMemberPin[],
    error: null as string | null,
  });
  const [liveWorkerDetachedWindow, setLiveWorkerDetachedWindow] = useState<Window | null>(null);
  const [liveEmployerDetachedWindow, setLiveEmployerDetachedWindow] = useState<Window | null>(null);
  const liveBcRef = useRef<BroadcastChannel | null>(null);
  /** 삭제 직후 SSE·폴링이 서버 응답보다 빨리 오면 행이 다시 보이는 현상 방지 */
  const liveMatchSuppressReloadUntilRef = useRef(0);
  const liveMatchDeletedIdsRef = useRef<Set<string>>(new Set());
  const liveSyncPayloadRef = useRef({
    workers: [] as MockUser[],
    employers: [] as MockUser[],
    error: null as string | null,
  });
  const [topBarCounts, setTopBarCounts] = useState<AdminTopBarCounts | null>(null);
  const [perfAlertMessage, setPerfAlertMessage] = useState<string | null>(null);

  // Env Settings State
  const [adsEnabled, setAdsEnabled] = useState(true);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [compressingBannerId, setCompressingBannerId] = useState<number | null>(null);
  const [savingBannerId, setSavingBannerId] = useState<number | null>(null);

  const commitBanners = useCallback((list: Banner[], persist = false) => {
    const next = ensureAllBannersManagementNos(list);
    if (persist) bannerRepo.saveAll(next);
    setBanners(next);
    return next;
  }, []);

  const refetchMainMobileBanners = useCallback(() => {
    const ac = new AbortController();
    void fetchMobileBannersMerged(ac.signal).then((remote) => {
      if (remote != null) {
        commitBanners(remote, true);
      }
    });
  }, [commitBanners]);

  const canDeleteInUi = hasAdminPermission(adminGrade ?? null, AdminAction.DELETE);

  // --- Drag to Scroll State ---
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  // Fix Error in file components/admin/views/AdminDashboard.tsx on line 883: Added handleDeleteUser function
  const handleDeleteUser = (id: string) => {
      alert(`ID: ${id} 항목이 삭제되었습니다.`);
      dispatch({ type: 'SELECT_USER', user: null });
  };

  useEffect(() => {
      const cached = bannerRepo.getAll();
      if (cached.length > 0) {
        setBanners(cached);
      }
      const ac = new AbortController();
      void fetchMobileBannersMerged(ac.signal).then((remote) => {
        if (remote != null) {
          commitBanners(remote, true);
        }
      });
      return () => {
        ac.abort();
      };
  }, [commitBanners]);

  useEffect(() => {
    let cancelled = false;
    const refreshTopBar = () => {
      void loadAdminTopBarCounts().then((c) => {
        if (!cancelled) setTopBarCounts(c);
      });
    };
    refreshTopBar();
    return subscribeAdminJobsListRefresh(refreshTopBar);
  }, []);

  useEffect(() => {
    void ensureNaverMapsReady().catch(() => {});
  }, []);

  const signupApprovedToday = useMemo(() => {
    const isAct = (u: UserRegistrationData) => {
      if (u.status !== 'Active') return false;
      if (u.activatedAt) return localYmd(new Date(u.activatedAt)) === localYmd(new Date());
      return false;
    };
    return directoryUsers.filter(isAct).length;
  }, [directoryUsers]);

  const pendingSignupToday = useMemo(
    () =>
      directoryUsers
        .filter((u) => u.status === 'Pending')
        .filter((u) => localYmd(new Date(u.date)) === localYmd(new Date())).length,
    [directoryUsers],
  );

  const mergedTopBarCounts = useMemo((): AdminTopBarCounts | null => {
    if (!topBarCounts) return null;
    return {
      ...topBarCounts,
      unmatchedToday: dashboardData?.summary.unmatchedToday ?? topBarCounts.unmatchedToday,
      withdrawnToday: dashboardData?.summary.withdrawnToday ?? topBarCounts.withdrawnToday,
    };
  }, [topBarCounts, dashboardData]);

  const fetchMonitorPayload = useCallback((opts?: { silent?: boolean }): void => {
    const silent = Boolean(opts?.silent);
    if (!silent) {
      setMonitorMapLoading(true);
      setMonitorMapError(null);
    } else {
      setMonitorSilentRefreshing(true);
    }
    void loadRealtimeMonitoringPayload({
      members: directoryUsers.map((u) => ({
        id: u.id,
        name: signupListCardTitle(u),
        address:
          [u.addressMain, u.detailAddress].filter(Boolean).join(' ').trim() ||
          [u.businessAddressMain, u.businessDetailAddress].filter(Boolean).join(' ').trim() ||
          (u.address || '').trim(),
        role: u.role,
        status: u.status === 'Pending' || u.status === 'Active' || u.status === 'Hold' ? u.status : undefined,
        geo: u.geo,
        phone: u.phone?.trim() || undefined,
      })),
    })
      .then((p) => {
        setMonitorMatchArrows(p.matchArrows);
        setMonitorTradePins(p.tradePins);
        setMonitorMemberPins(p.memberPins);
        if (silent) setMonitorMapError(null);
      })
      .catch((e: unknown) => {
        setMonitorMapError(e instanceof Error ? e.message : String(e));
        setMonitorMatchArrows([]);
        setMonitorTradePins([]);
        setMonitorMemberPins([]);
      })
      .finally(() => {
        if (silent) setMonitorSilentRefreshing(false);
        else setMonitorMapLoading(false);
      });
  }, [directoryUsers]);

  const fetchMonitorPayloadRef = useRef(fetchMonitorPayload);
  fetchMonitorPayloadRef.current = fetchMonitorPayload;

  monitorSyncPayloadRef.current = {
    matchArrows: monitorMatchArrows,
    tradePins: monitorTradePins,
    memberPins: monitorMemberPins,
    error: monitorMapError,
  };

  const monitorMapsLive =
    state.activeTab === 'realtime_monitoring' ||
    (monitorDetachedWindow !== null && !monitorDetachedWindow.closed);

  const openDetachedMonitorMap = useCallback(() => {
    if (monitorDetachedWindow && !monitorDetachedWindow.closed) {
      try {
        monitorDetachedWindow.focus();
      } catch {
        /* cross-origin or policy */
      }
      return;
    }
    writeMonitorMapPopoutSessionHandoff({ adminId, grade: adminGrade });
    const features = [
      `width=${Math.min(1440, window.screen.availWidth - 48)}`,
      `height=${Math.min(920, window.screen.availHeight - 48)}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
    ].join(',');
    const base = `${window.location.origin}${window.location.pathname}${window.location.search || ''}`;
    const w = window.open(`${base}#/monitor-map-popout`, 'IlkkunAdminMonitorMap', features);
    if (!w) {
      void adminAlert('팝업이 차단되었습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.', 'error');
      return;
    }
    setMonitorDetachedWindow(w);
  }, [monitorDetachedWindow, adminId, adminGrade]);

  const openDetachedLiveWorker = useCallback(() => {
    if (liveWorkerDetachedWindow && !liveWorkerDetachedWindow.closed) {
      try {
        liveWorkerDetachedWindow.focus();
      } catch {
        /* cross-origin or policy */
      }
      return;
    }
    writeLiveMatchingPopoutSessionHandoff({ adminId, grade: adminGrade }, 'worker');
    const features = [
      `width=${Math.min(900, window.screen.availWidth - 48)}`,
      `height=${Math.min(820, window.screen.availHeight - 48)}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
    ].join(',');
    const base = `${window.location.origin}${window.location.pathname}${window.location.search || ''}`;
    const w = window.open(`${base}#/live-matching-worker-popout`, 'IlkkunAdminLiveWorker', features);
    if (!w) {
      void adminAlert('팝업이 차단되었습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.', 'error');
      return;
    }
    setLiveWorkerDetachedWindow(w);
  }, [liveWorkerDetachedWindow, adminId, adminGrade]);

  const openDetachedLiveEmployer = useCallback(() => {
    if (liveEmployerDetachedWindow && !liveEmployerDetachedWindow.closed) {
      try {
        liveEmployerDetachedWindow.focus();
      } catch {
        /* cross-origin or policy */
      }
      return;
    }
    writeLiveMatchingPopoutSessionHandoff({ adminId, grade: adminGrade }, 'employer');
    const features = [
      `width=${Math.min(900, window.screen.availWidth - 48)}`,
      `height=${Math.min(820, window.screen.availHeight - 48)}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
    ].join(',');
    const base = `${window.location.origin}${window.location.pathname}${window.location.search || ''}`;
    const w = window.open(`${base}#/live-matching-employer-popout`, 'IlkkunAdminLiveEmployer', features);
    if (!w) {
      void adminAlert('팝업이 차단되었습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.', 'error');
      return;
    }
    setLiveEmployerDetachedWindow(w);
  }, [liveEmployerDetachedWindow, adminId, adminGrade]);

  const handleSelectTab = useCallback(
    (tab: string) => {
      dispatch({ type: 'SET_TAB', tab });
      if (tab === 'realtime_monitoring') {
        setMonitorMapMountKey((k) => k + 1);
        fetchMonitorPayload();
      }
    },
    [fetchMonitorPayload],
  );

  useEffect(() => {
    if (!monitorDetachedWindow) return;
    const id = window.setInterval(() => {
      if (monitorDetachedWindow.closed) setMonitorDetachedWindow(null);
    }, 800);
    return () => window.clearInterval(id);
  }, [monitorDetachedWindow]);

  useEffect(() => {
    if (!liveWorkerDetachedWindow) return;
    const id = window.setInterval(() => {
      if (liveWorkerDetachedWindow.closed) setLiveWorkerDetachedWindow(null);
    }, 800);
    return () => window.clearInterval(id);
  }, [liveWorkerDetachedWindow]);

  useEffect(() => {
    if (!liveEmployerDetachedWindow) return;
    const id = window.setInterval(() => {
      if (liveEmployerDetachedWindow.closed) setLiveEmployerDetachedWindow(null);
    }, 800);
    return () => window.clearInterval(id);
  }, [liveEmployerDetachedWindow]);

  useEffect(() => {
    const bc = new BroadcastChannel(MONITOR_MAP_BROADCAST_CHANNEL);
    monitorBcRef.current = bc;
    const onMsg = (ev: MessageEvent<unknown>) => {
      const d = ev.data as MonitorMapBroadcastMessage | undefined;
      if (d?.type === 'requestDataRefresh') {
        fetchMonitorPayloadRef.current({ silent: true });
        return;
      }
      if (d?.type === 'requestSnapshot') {
        const p = monitorSyncPayloadRef.current;
        const snap: MonitorMapBroadcastMessage = {
          type: 'snapshot',
          matchArrows: p.matchArrows,
          tradePins: p.tradePins,
          memberPins: p.memberPins,
          error: p.error,
        };
        bc.postMessage(snap);
      }
    };
    bc.addEventListener('message', onMsg);
    return () => {
      bc.removeEventListener('message', onMsg);
      bc.close();
      if (monitorBcRef.current === bc) monitorBcRef.current = null;
    };
  }, []);

  useEffect(() => {
    const bc = monitorBcRef.current;
    if (!bc) return;
    const snap: MonitorMapBroadcastMessage = {
      type: 'snapshot',
      matchArrows: monitorMatchArrows,
      tradePins: monitorTradePins,
      memberPins: monitorMemberPins,
      error: monitorMapError,
    };
    bc.postMessage(snap);
  }, [monitorMatchArrows, monitorTradePins, monitorMemberPins, monitorMapError]);

  /** 실시간 관제: 탭·분리 창 활성 시 주기 폴링 + SSE·목록 갱신 이벤트 */
  useEffect(() => {
    if (!monitorMapsLive) return;
    fetchMonitorPayloadRef.current({ silent: true });
    const unsub = subscribeAdminJobsListRefresh(() => {
      fetchMonitorPayloadRef.current({ silent: true });
    });
    const pollId = window.setInterval(() => {
      fetchMonitorPayloadRef.current({ silent: true });
    }, MONITOR_MAP_AUTO_SYNC_MS);
    return () => {
      unsub();
      window.clearInterval(pollId);
    };
  }, [monitorMapsLive]);

  useEffect(() => {
    const storeLeaseTabs = ['real_estate_info', 'real_estate_completed'];
    if (!storeLeaseTabs.includes(state.activeTab)) setRealEstateListingDetail(null);
  }, [state.activeTab]);

  // --- Drag Scroll Logic (Window Event Listeners) ---
  const handleMouseDown = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-map-area]')) return;
      if (target.matches('input, button, select, textarea, a, [role="button"]') || 
          target.closest('input, button, select, textarea, a, [role="button"]')) {
          return;
      }
      if (!scrollRef.current) return;
      
      setIsDragging(true);
      setStartY(e.pageY - scrollRef.current.offsetTop);
      setScrollTop(scrollRef.current.scrollTop);
  };

  useEffect(() => {
      const handleWindowMouseMove = (e: MouseEvent) => {
          if (!isDragging || !scrollRef.current) return;
          e.preventDefault();
          const y = e.pageY - scrollRef.current.offsetTop;
          const walk = (y - startY) * 1.5; // Drag speed multiplier
          scrollRef.current.scrollTop = scrollTop - walk;
      };

      const handleWindowMouseUp = () => {
          setIsDragging(false);
      };

      if (isDragging) {
          window.addEventListener('mousemove', handleWindowMouseMove);
          window.addEventListener('mouseup', handleWindowMouseUp);
          document.body.style.cursor = 'grabbing';
          document.body.style.userSelect = 'none';
      } else {
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
      }

      return () => {
          window.removeEventListener('mousemove', handleWindowMouseMove);
          window.removeEventListener('mouseup', handleWindowMouseUp);
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
      };
  }, [isDragging, startY, scrollTop]);

  const fetchDashboardData = useCallback(async (opts?: { background?: boolean }) => {
      const isBackground = opts?.background === true;
      if (!isBackground && !dashboardLoadedRef.current) setLoading(true);
      else setStatsLoading(true);
      try {
          const data = await statsRepo.getDashboardStats(statsRange);
          setDashboardData(data);
          dashboardLoadedRef.current = true;
      } catch (err) {
          console.error(err);
      } finally {
          if (!isBackground) setLoading(false);
          setStatsLoading(false);
      }
  }, [statsRange]);

  useEffect(() => {
    let cancelled = false;
    const tick = (background = false) => {
      void fetchDashboardData({ background }).catch(() => {});
    };
    tick(false);
    const id = window.setInterval(() => {
      if (cancelled) return;
      tick(true);
    }, ADMIN_API_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [fetchDashboardData]);

  const handleApproveMember = async (user: UserRegistrationData) => {
      let assignedMemberNo: string | undefined = user.memberNo;
      if (isMemberSignupApiEnabled()) {
        try {
          await approveSignupRemote(user);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          alert(`승인 API 연동 실패: ${msg}`);
          return;
        }
        /** 승인 직후 memberNo / 추가 프로필 보강. 서버는 memberNo 가 비어 있으면 자동 발번합니다.
         *  - 라우트가 없는 구버전 서버 → 사용자에게 명시 알림 (배포 순서 사고 방지)
         *  - 그 외 실패 → 콘솔만 남기고 승인 자체는 진행 (회원번호는 "미발급" 으로 표시됨)
         */
        try {
          const res = await updateMemberProfileRemote(user, { assignMemberNoIfMissing: true });
          if (res?.memberNo) assignedMemberNo = res.memberNo;
        } catch (e) {
          if (e instanceof MemberProfileEndpointMissingError) {
            alert(
              '⚠️ Node API 서버에 새 PATCH /api/admin/members/:loginId/profile 라우트가 없습니다.\n' +
              '서버(mobile/server) 를 먼저 재시작한 뒤 다시 시도해 주세요.\n' +
              '승인 자체는 완료되었지만 회원번호 자동 발번은 건너뛰었습니다.',
            );
          } else {
            console.warn('[approve] 회원 프로필 갱신 실패 — 회원번호 보강을 건너뜁니다.', e);
          }
        }
      }
      onUpdateUserStatus(user.id, 'Active');
      const activatedAt = new Date().toISOString();
      setDirectoryUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, ...user, memberNo: assignedMemberNo || u.memberNo, status: 'Active', activatedAt }
            : u,
        ),
      );
      setSelectedMember(null);
      void notifyMemberSignupApprovedPush();
      onMemberDirectoryChanged?.();
      alert(`${user.name} 님이 승인되어 전체 회원 목록으로 이동되었습니다.\n(이용자에게는 푸시 알림이 발송됩니다.)`);
  };

  /** 반려 시 신규가입 대기 목록에서 제거 — 동일 신청으로는 재심사 불가, 앱에서 가입 신청을 다시 해야 함 */
  const handleHoldMember = async (user: UserRegistrationData, reason: string) => {
      if (isMemberSignupApiEnabled()) {
        try {
          await rejectSignupRemote(user, reason);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          alert(`반려 API 연동 실패: ${msg}`);
          return;
        }
      }
      onUpdateUserStatus(user.id, 'Hold');
      setDirectoryUsers((prev) => prev.filter((u) => u.id !== user.id));
      setSelectedMember(null);
      void notifyMemberSignupRejectedPush(reason);
      onMemberDirectoryChanged?.();
      alert(
        `${user.name} 님이 반려(보류) 처리되었습니다.\n사유: ${reason}\n\n해당 신청은 목록에서 제외됩니다. 신청자는 가입 신청을 처음부터 다시 진행해야 합니다.\n(이용자에게는 푸시 알림이 발송됩니다.)`,
      );
  };

  const handlePersistMember = async (
    user: UserRegistrationData,
    options?: { keepOpen?: boolean },
  ): Promise<UserRegistrationData> => {
    let persistedUser = user;
    if (isMemberSignupApiEnabled() && user.status === 'Withdrawn' && !options?.keepOpen) {
      const reason = (user.withdrawReason || user.rejectReason || '').trim();
      const withdrawnAt = (user.withdrawnAt || new Date().toISOString()).trim();
      if (!reason) {
        alert('강제 탈퇴 사유가 없습니다. 다시 시도해 주세요.');
        throw new Error('강제 탈퇴 사유 없음');
      }
      try {
        await adminForceWithdrawMember(user.id, { reason, withdrawnAt });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        alert(`강제 탈퇴 API 실패: ${msg}`);
        throw e instanceof Error ? e : new Error(msg);
      }
    } else if (isMemberSignupApiEnabled() && user.status !== 'Pending') {
      /** 전체회원관리 편집 저장 — `registration_docs.accounts[loginId].profile` 갱신.
       *  회원번호가 비어 있으면 서버가 자동 발번해 응답으로 돌려줍니다 → 화면에 즉시 반영.
       *  구버전 서버(라우트 없음)일 때는 명시 메시지로 배포 순서 안내.
       */
      try {
        const res = await updateMemberProfileRemote(user, { assignMemberNoIfMissing: true });
        if (res?.memberNo) {
          persistedUser = { ...user, memberNo: res.memberNo };
        }
      } catch (e) {
        if (e instanceof MemberProfileEndpointMissingError) {
          alert(
            '⚠️ Node API 서버에 새 PATCH /api/admin/members/:loginId/profile 라우트가 없습니다.\n' +
            '서버(mobile/server) 를 먼저 재시작해 주세요. 저장이 서버에 반영되지 않았습니다.',
          );
          throw e;
        }
        const msg = e instanceof Error ? e.message : String(e);
        alert(`회원 정보 저장 API 실패: ${msg}`);
        throw e instanceof Error ? e : new Error(msg);
      }
    }
    setDirectoryUsers((prev) => prev.map((u) => (u.id === persistedUser.id ? persistedUser : u)));
    onUpdateUserStatus(persistedUser.id, persistedUser.status);
    if (persistedUser.status === 'Withdrawn' && !options?.keepOpen) {
      dispatch({ type: 'SET_TAB', tab: 'withdrawn_members' });
    }
    if (options?.keepOpen) {
      setAllMemberDetail(persistedUser);
    } else {
      setAllMemberDetail(null);
    }
    onMemberDirectoryChanged?.();
    return persistedUser;
  };

  /** 전체회원 상세 — 상단 삭제(활동중·탈퇴 모두). 확인 알림은 모달에서 처리 */
  const handleDeleteMember = async (user: UserRegistrationData): Promise<void> => {
    if (!canDeleteInUi) {
      await adminAlert('현재 등급(B·C)에서는 삭제할 수 없습니다.', 'error');
      throw new Error('삭제 권한 없음');
    }
    try {
      if (isMemberSignupApiEnabled()) {
        await adminDeleteWithdrawnMember(user.id);
      }
      setDirectoryUsers((prev) => prev.filter((u) => u.id !== user.id));
      if (allMemberDetail?.id === user.id) setAllMemberDetail(null);
      onMemberDirectoryChanged?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await adminAlert(`삭제 실패: ${msg}`, 'error');
      throw e instanceof Error ? e : new Error(msg);
    }
  };

  // --- Banner Management Handlers ---
  const handleShiftBannerOrder = (id: number, dir: 'up' | 'down') => {
    setBanners((prev) => normalizeMainBannerOrders(shiftMainBannerOrder(prev, id, dir)));
  };

  const handleBannerOrderInput = (id: number, orderStr: string) => {
    const n = parseInt(orderStr, 10);
    if (!Number.isFinite(n) || n <= 0) return;
    setBanners((prev) => setMainBannerOrder(prev, id, n));
  };

  const handleBannerUpdate = (id: number, field: keyof Banner, value: string | number) => {
    setBanners((prev) => {
      const next = prev.map((b) => (b.id === id ? { ...b, [field]: value } : b));
      return field === 'position' ? normalizeMainBannerOrders(next) : next;
    });
  };

  const handleImageUpload = async (id: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingBannerId(id);
    try {
      const dataUrl = await compressImageFileForBannerDataUrl(file);
      handleBannerUpdate(id, 'image', dataUrl);
    } finally {
      setCompressingBannerId(null);
    }
  };

  const handleAddBanner = () => {
      const today = localYmd(new Date());
      const endStr = addCalendarMonthsLocalYmd(today, 1);
      setBanners((prev) => {
        const topMax = prev
          .filter((b) => bannerAdminSlot(b) === 'top')
          .reduce((m, b) => {
            const o = Number(b.order);
            return Number.isFinite(o) ? Math.max(m, o) : m;
          }, 0);
      const newBanner: Banner = {
          id: generateDistinctBannerNumericId(),
          managementNo: generateBannerManagementNo(today),
          image: '',
          title: '',
          subtitle: '',
          linkUrl: '',
          startDate: today,
          endDate: endStr,
          cost: '',
          position: 'top',
          order: topMax + 1,
          adLandlineAreaCode: '02',
          adLandlineNumber: '',
          adManagerName: '',
          adManagerMobile: '',
          adManagerAddress: '',
          adManagerEmail: '',
        };
        return [...prev, newBanner];
      });
  };

  const handleDeleteBanner = async (id: number) => {
    if (!canDeleteInUi) {
      await adminAlert('현재 등급(B·C)에서는 배너를 삭제할 수 없습니다.', 'error');
      return;
    }
    if (!(await adminConfirm('정말로 삭제 하시겠습니까?'))) return;
    setBanners((prev) => {
      const updated = normalizeMainBannerOrders(prev.filter((b) => b.id !== id));
      queueMicrotask(() => {
        bannerRepo.saveAll(updated);
        const payload = updated.filter((b) => !isFullyEmptyBannerDraft(b));
        void saveMobileBannersMerged(payload).then(async (r) => {
          if (r.ok) await adminAlert('삭제되었으며 API에 반영되었습니다.', 'success');
          else await adminAlert(`로컬에서 삭제되었으나 API 동기화에 실패했습니다.\n${r.message}`, 'error');
        });
      });
      return updated;
    });
  };

  const handleResetBanner = async (_id: number) => {
      if (await adminConfirm('모든 변경사항을 초기화하시겠습니까? (저장된 데이터로 복구)')) {
          setBanners(bannerRepo.getAll());
      }
  };

  const handleSaveBanner = async (id: number) => {
    if (savingBannerId !== null) return;
    const rollback = banners.map((b) => ({ ...b }));
    const next = normalizeMainBannerOrders(banners);
    setBanners(next);

    const banner = next.find((b) => b.id === id);
    if (!banner?.title?.trim() || !banner?.image?.trim()) {
      setBanners(rollback);
      await adminAlert('이미지와 제목은 필수 항목입니다.', 'error');
      return;
    }

    const payload = next.filter((b) => !isFullyEmptyBannerDraft(b));
    if (!payload.some((b) => b.id === id)) {
      setBanners(rollback);
      await adminAlert('이미지와 제목은 필수 항목입니다.', 'error');
      return;
    }

    const skipped = next.filter(isFullyEmptyBannerDraft).length;

    const failMsg =
      '서버: VITE_ADMIN_API_BASE_URL·VITE_ADMIN_API_BEARER, Nginx·Node 본문 크기 제한을 확인해 주세요.';

    setSavingBannerId(id);
    try {
      const shrunkNext = await shrinkBannerImagesForUploadIfLarge(next);
      setBanners(shrunkNext);
      const shrunkPayload = shrunkNext.filter((b) => !isFullyEmptyBannerDraft(b));
      bannerRepo.saveAll(shrunkNext);
      const r = await saveMobileBannersMerged(shrunkPayload);
      if (r.ok) {
        await adminAlert(
          skipped > 0
            ? `저장되었습니다. 빈 카드(제목·이미지 미입력) ${skipped}건은 서버에 포함되지 않았습니다. 모바일 API에 반영되었습니다.`
            : '저장되었습니다. 모바일 API에 반영되었습니다.',
          'success',
        );
      } else {
        setBanners(rollback);
        bannerRepo.saveAll(rollback);
        await adminAlert(`API 저장에 실패했습니다.\n${r.message}\n\n${failMsg}`, 'error');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBanners(rollback);
      bannerRepo.saveAll(rollback);
      await adminAlert(`API 저장에 실패했습니다.\n${msg}\n\n${failMsg}`, 'error');
    } finally {
      setSavingBannerId(null);
    }
  };

  const handleMonthsChange = (id: number, monthsStr: string) => {
      const months = Math.min(999, parseInt(monthsStr, 10));
      if (!Number.isFinite(months) || months < 0) return;
      const banner = banners.find((b) => b.id === id);
      if (!banner?.startDate) return;
      const { extraDays } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      handleBannerUpdate(id, 'endDate', endDateFromStartMonthsAndExtraDays(banner.startDate, months, extraDays));
  };

  const handleDaysChange = (id: number, daysStr: string) => {
      const extraDays = Math.min(365, Math.max(0, parseInt(daysStr, 10) || 0));
      const banner = banners.find((b) => b.id === id);
      if (!banner?.startDate) return;
      const { months } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      handleBannerUpdate(id, 'endDate', endDateFromStartMonthsAndExtraDays(banner.startDate, months, extraDays));
  };

  const handleBannerEndDateChange = (id: number, end: string) => {
      const banner = banners.find((b) => b.id === id);
      if (!banner?.startDate || !end || end < banner.startDate) return;
      handleBannerUpdate(id, 'endDate', end);
  };

  const handleBannerStartDateChange = (id: number, start: string) => {
      const banner = banners.find((b) => b.id === id);
      if (!banner) return;
      const { months, extraDays } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      setBanners((prev) =>
          prev.map((b) =>
              b.id === id
                  ? {
                        ...b,
                        startDate: start,
                        endDate: endDateFromStartMonthsAndExtraDays(start, months, extraDays),
                    }
                  : b,
          ),
      );
  };

  const openTrackedLink = (url: string) => {
      if (!url) return;
      try {
          const urlObj = new URL(url);
          urlObj.searchParams.append('utm_source', 'ilkkun_admin');
          urlObj.searchParams.append('utm_medium', 'banner_preview');
          window.open(urlObj.toString(), '_blank');
      } catch {
          window.open(url, '_blank');
      }
  };

  const newMemberUsers = useMemo(
    () =>
      directoryUsers
        .filter((u) => u.status === 'Pending')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [directoryUsers],
  );

  const newMembersTotalPages = Math.max(1, Math.ceil(newMemberUsers.length / MEMBER_LIST_PAGE_SIZE));

  useEffect(() => {
    setNewMembersPage(1);
  }, [newMemberUsers.length]);

  useEffect(() => {
    setNewMembersPage((p) => Math.min(p, newMembersTotalPages));
  }, [newMembersTotalPages]);

  const paginatedNewMembers = useMemo(() => {
    const page = Math.min(Math.max(1, newMembersPage), newMembersTotalPages);
    const start = (page - 1) * MEMBER_LIST_PAGE_SIZE;
    return newMemberUsers.slice(start, start + MEMBER_LIST_PAGE_SIZE);
  }, [newMemberUsers, newMembersPage, newMembersTotalPages]);

  const allListedMembers = useMemo(
    () =>
      directoryUsers
        .filter((u) => u.status === 'Active' || u.status === 'Hold')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [directoryUsers],
  );
  const withdrawnListedMembers = useMemo(
    () =>
      directoryUsers
        .filter((u) => u.status === 'Withdrawn')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [directoryUsers],
  );
  const activeMemberList = state.activeTab === 'withdrawn_members' ? withdrawnListedMembers : allListedMembers;
  const filteredAllMembers = useMemo(() => {
    const q = allMembersSearch.trim().toLowerCase();
    if (!q) return activeMemberList;
    return activeMemberList.filter((u) => {
      const name = (u.name || '').toLowerCase();
      const trade = (u.tradeName || '').toLowerCase();
      const bizName = (u.business?.name || '').toLowerCase();
      return name.includes(q) || trade.includes(q) || bizName.includes(q);
    });
  }, [activeMemberList, allMembersSearch]);

  const allMembersTotalPages = Math.max(1, Math.ceil(filteredAllMembers.length / MEMBER_LIST_PAGE_SIZE));

  useEffect(() => {
    setAllMembersPage(1);
  }, [allMembersSearch]);

  useEffect(() => {
    setAllMembersPage((p) => Math.min(p, allMembersTotalPages));
  }, [allMembersTotalPages]);

  const paginatedAllMembers = useMemo(() => {
    const page = Math.min(Math.max(1, allMembersPage), allMembersTotalPages);
    const start = (page - 1) * MEMBER_LIST_PAGE_SIZE;
    return filteredAllMembers.slice(start, start + MEMBER_LIST_PAGE_SIZE);
  }, [filteredAllMembers, allMembersPage, allMembersTotalPages]);

  const liveMatchApiOn = isLiveMatchingAdminApiEnabled();

  const filterLiveRowsAfterDelete = useCallback((rows: MockUser[]) => {
    const suppressed = liveMatchDeletedIdsRef.current;
    if (!suppressed.size) return rows;
    return rows.filter((row) => {
      const routeId = resolveAdminJobDeleteRouteId(row);
      if (suppressed.has(routeId)) return false;
      const id = String(row.id || '').trim();
      if (id && suppressed.has(id)) return false;
      const mh = String(row.matchHistoryId || '').trim();
      if (mh && suppressed.has(mh)) return false;
      const oid = String(row.guinRealtimeCompleteOriginId || '').trim();
      if (oid && suppressed.has(oid)) return false;
      return true;
    });
  }, []);

  const noteLiveMatchDeleted = useCallback((deleteRouteId: string) => {
    const route = String(deleteRouteId || '').trim();
    if (!route) return;
    liveMatchDeletedIdsRef.current.add(route);
    for (const part of route.split('::')) {
      const p = String(part || '').trim();
      if (p) liveMatchDeletedIdsRef.current.add(p);
    }
    liveMatchSuppressReloadUntilRef.current = Date.now() + 5000;
  }, []);

  const reloadLiveMatchingApi = useCallback(async () => {
    if (!liveMatchApiOn) return;
    try {
      const data = await fetchLiveMatchingAdmin();
      const personal = filterLiveRowsAfterDelete(
        (data.personal || []).map(liveAdminRowToMockUser),
      );
      const corporate = filterLiveRowsAfterDelete(
        (data.corporate || []).map(liveAdminRowToMockUser),
      );
      setLivePersonalRows(personal);
      setLiveCorporateRows(corporate);
      setLiveMatchingError(null);
      setLiveMatchDemoFallback(false);
    } catch (e) {
      console.warn('[admin] live-matching fetch failed — 기존 목록 유지', e);
      setLiveMatchingError('실시간 매칭 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
      setLiveMatchDemoFallback(false);
    }
  }, [liveMatchApiOn, filterLiveRowsAfterDelete]);

  const guinRealtimeApiOn = isGuinRealtimeCompleteAdminApiEnabled();

  const reloadGuinRealtimeComplete = useCallback(async () => {
    if (!guinRealtimeApiOn) return;
    try {
      const data = await fetchGuinRealtimeCompleteAdmin(undefined, '구인');
      const next = (data.postings || []).map(guinArchiveRowToMockUser);
      setGuinRealtimeCompleteRows((prev) => mergeAdminRowsById(prev, next, { removeMissing: true }));
    } catch (e) {
      console.warn('[admin] guin realtime-complete fetch failed — 기존 목록 유지', e);
    }
  }, [guinRealtimeApiOn]);

  const onAdminJobsSse = useCallback(
    (name: string, _payload: Record<string, unknown>) => {
      if (name === 'jobs_list_refresh' || name === 'recruit_mh_sync') {
        dispatchAdminJobsListRefresh();
      }
      if (name !== 'jobs_list_refresh' && name !== 'recruit_mh_sync') return;
      if (Date.now() < liveMatchSuppressReloadUntilRef.current) return;
      if (liveMatchApiOn) void reloadLiveMatchingApi();
      if (guinRealtimeApiOn) void reloadGuinRealtimeComplete();
    },
    [liveMatchApiOn, guinRealtimeApiOn, reloadLiveMatchingApi, reloadGuinRealtimeComplete],
  );

  const adminJobsSseEnabled = liveMatchApiOn || monitorMapsLive;

  useAdminJobsEventsSse(adminJobsSseEnabled, onAdminJobsSse);

  const handleLiveMatchDetailSave = useCallback(
    async (id: string, patch: Record<string, unknown>) => {
      const jobPatch: Record<string, unknown> = { ...patch };
      // 회원 프로필 사진은 jobs 패치가 아닌 members profile API 로 저장됨
      delete jobPatch.images;
      if (Object.keys(jobPatch).length > 0) {
        await patchAdminJob(id, jobPatch);
      }
      await reloadLiveMatchingApi();
      setLiveMatchDetail((prev) => {
        if (!prev || prev.row.id !== id) return prev;
        const images =
          patch.images && typeof patch.images === 'object' && !Array.isArray(patch.images)
            ? (patch.images as MockUser['images'])
            : prev.row.images;
        const targetImages =
          patch.targetImages && typeof patch.targetImages === 'object' && !Array.isArray(patch.targetImages)
            ? (patch.targetImages as MockUser['images'])
            : prev.row.target?.images;
        const targetImage =
          typeof patch.targetImage === 'string' ? patch.targetImage : prev.row.target?.image;
        return {
          ...prev,
          row: {
            ...prev.row,
            ...(typeof patch.name === 'string' ? { name: patch.name } : {}),
            ...(typeof patch.status === 'string' ? { status: patch.status } : {}),
            ...(typeof patch.image === 'string' ? { image: patch.image } : {}),
            ...(images ? { images } : {}),
            ...(prev.row.target
              ? {
                  target: {
                    ...prev.row.target,
                    ...(targetImage != null ? { image: targetImage } : {}),
                    ...(targetImages ? { images: targetImages } : {}),
                  },
                }
              : {}),
          },
        };
      });
    },
    [reloadLiveMatchingApi],
  );

  const removeLiveMatchRowsLocally = useCallback((deleteRouteId: string) => {
    const route = String(deleteRouteId || '').trim();
    if (!route) return;
    const routeParts = route.includes('::')
      ? route.split('::').map((x) => String(x || '').trim()).filter(Boolean)
      : [route];
    const shouldKeep = (row: MockUser) => {
      const rid = resolveAdminJobDeleteRouteId(row);
      if (rid === route) return false;
      const rowId = String(row.id || '').trim();
      if (rowId === route || routeParts.includes(rowId)) return false;
      const mh = String(row.matchHistoryId || '').trim();
      if (mh && routeParts.includes(mh)) return false;
      const oid = String(row.guinRealtimeCompleteOriginId || '').trim();
      if (oid && routeParts.includes(oid)) return false;
      return true;
    };
    setLivePersonalRows((prev) => prev.filter(shouldKeep));
    setLiveCorporateRows((prev) => prev.filter(shouldKeep));
    setGuinRealtimeCompleteRows((prev) => prev.filter(shouldKeep));
  }, []);

  const handleLiveMatchDetailDelete = useCallback(
    async (id: string) => {
      const detail = liveMatchDetail?.row;
      const routeId = detail ? resolveAdminJobDeleteRouteId(detail) : id;
      const deleteKey = String(routeId || id || '').trim();
      if (!deleteKey) return;
      try {
        await deleteAdminJob(deleteKey);
        noteLiveMatchDeleted(deleteKey);
        removeLiveMatchRowsLocally(deleteKey);
        setLiveMatchDetail(null);
        await reloadLiveMatchingApi();
        await reloadGuinRealtimeComplete();
      } catch (e) {
        console.warn('[admin] job delete failed', e);
        const msg =
          e instanceof Error && e.message.trim()
            ? e.message.trim()
            : '삭제에 실패했습니다. 권한·로그인 상태를 확인해 주세요.';
        throw new Error(msg);
      }
    },
    [
      liveMatchDetail?.row,
      reloadLiveMatchingApi,
      reloadGuinRealtimeComplete,
      removeLiveMatchRowsLocally,
      noteLiveMatchDeleted,
    ],
  );

  const handleLiveMatchDetailCancel = useCallback(
    async (routeId: string) => {
      const cancelKey = String(routeId || '').trim();
      if (!cancelKey) return;
      try {
        await cancelAdminJobMatch(cancelKey);
        removeLiveMatchRowsLocally(cancelKey);
        setLiveMatchDetail(null);
        await reloadLiveMatchingApi();
        await reloadGuinRealtimeComplete();
      } catch (e) {
        console.warn('[admin] job match-cancel failed', e);
        const msg =
          e instanceof Error && e.message.trim()
            ? e.message.trim()
            : '매칭 취소에 실패했습니다. 권한·로그인 상태를 확인해 주세요.';
        throw new Error(msg);
      }
    },
    [reloadLiveMatchingApi, reloadGuinRealtimeComplete, removeLiveMatchRowsLocally],
  );

  /** 구인·구직·일당·아르바이트: 샘플 없이 실데이터만 표시 */
  const activeSeekers = useMemo(() => {
    if (!liveMatchApiOn) return [];
    return livePersonalRows;
  }, [liveMatchApiOn, livePersonalRows]);

  const activeEmployers = useMemo(() => {
    if (!liveMatchApiOn) return [];
    return liveCorporateRows;
  }, [liveMatchApiOn, liveCorporateRows]);

  liveSyncPayloadRef.current = {
    workers: activeSeekers,
    employers: activeEmployers,
    error: liveMatchingError,
  };

  useEffect(() => {
    const workerOpen = liveWorkerDetachedWindow !== null && !liveWorkerDetachedWindow.closed;
    const employerOpen = liveEmployerDetachedWindow !== null && !liveEmployerDetachedWindow.closed;
    const needPoll = liveMatchApiOn && (state.activeTab === 'live_matching' || workerOpen || employerOpen);
    if (!needPoll) return;
    let cancelled = false;
    const load = async () => {
      if (cancelled) return;
      try {
        const data = await fetchLiveMatchingAdmin();
        if (cancelled) return;
        const personal = filterLiveRowsAfterDelete(
          (data.personal || []).map(liveAdminRowToMockUser),
        );
        const corporate = filterLiveRowsAfterDelete(
          (data.corporate || []).map(liveAdminRowToMockUser),
        );
        setLivePersonalRows(personal);
        setLiveCorporateRows(corporate);
        setLiveMatchingError(null);
        setLiveMatchDemoFallback(false);
      } catch {
        if (cancelled) return;
        setLiveMatchingError(null);
        setLiveMatchDemoFallback(true);
        setLivePersonalRows([]);
        setLiveCorporateRows([]);
      }
    };
    void load();
    const fallbackMs = Math.max(ADMIN_API_POLL_MS * 3, 15_000);
    const id = window.setInterval(() => void load(), fallbackMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [state.activeTab, liveMatchApiOn, liveWorkerDetachedWindow, liveEmployerDetachedWindow, filterLiveRowsAfterDelete]);

  useEffect(() => {
    const bc = new BroadcastChannel(LIVE_MATCHING_BROADCAST_CHANNEL);
    liveBcRef.current = bc;
    const onMsg = (ev: MessageEvent<unknown>) => {
      const d = ev.data as LiveMatchingBroadcastMessage | undefined;
      if (d?.type === 'requestDataRefresh') {
        void reloadLiveMatchingApi();
        return;
      }
      if (d?.type === 'requestSnapshot') {
        const p = liveSyncPayloadRef.current;
        try {
          bc.postMessage({
            type: 'snapshot',
            workers: p.workers,
            employers: p.employers,
            error: p.error,
          } as LiveMatchingBroadcastMessage);
        } catch {
          /* ignore */
        }
      }
    };
    bc.addEventListener('message', onMsg);
    return () => {
      bc.removeEventListener('message', onMsg);
      bc.close();
      if (liveBcRef.current === bc) liveBcRef.current = null;
    };
  }, [reloadLiveMatchingApi]);

  useEffect(() => {
    const bc = liveBcRef.current;
    if (!bc) return;
    const workerOpen = liveWorkerDetachedWindow !== null && !liveWorkerDetachedWindow.closed;
    const employerOpen = liveEmployerDetachedWindow !== null && !liveEmployerDetachedWindow.closed;
    const shouldBroadcast =
      state.activeTab === 'live_matching' || workerOpen || employerOpen;
    if (!shouldBroadcast) return;
    try {
      bc.postMessage({
        type: 'snapshot',
        workers: activeSeekers,
        employers: activeEmployers,
        error: liveMatchingError,
      } as LiveMatchingBroadcastMessage);
    } catch {
      /* ignore */
    }
  }, [
    activeSeekers,
    activeEmployers,
    liveMatchingError,
    state.activeTab,
    liveWorkerDetachedWindow,
    liveEmployerDetachedWindow,
  ]);

  useEffect(() => {
    if (!guinRealtimeApiOn || state.activeTab !== 'live_completed') return;
    let cancelled = false;
    const load = async () => {
      if (cancelled) return;
      await reloadGuinRealtimeComplete();
    };
    void load();
    const fallbackMs = Math.max(ADMIN_API_POLL_MS * 3, 15_000);
    const id = window.setInterval(() => void load(), fallbackMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [state.activeTab, guinRealtimeApiOn, reloadGuinRealtimeComplete]);

  /** 실시간완료 탭 — 날짜 미지정 시 오늘(매칭완료 당일만)로 초기화 */
  useEffect(() => {
    if (state.activeTab !== 'live_completed') return;
    const today = localYmd(new Date());
    if (!String(state.matchFilters.startDate || '').trim() || !String(state.matchFilters.endDate || '').trim()) {
      dispatch({ type: 'SET_MATCH_FILTERS', filters: { startDate: today, endDate: today } });
    }
    if (
      !String(state.matchFiltersNoShow.startDate || '').trim() ||
      !String(state.matchFiltersNoShow.endDate || '').trim()
    ) {
      dispatch({ type: 'SET_MATCH_FILTERS_NO_SHOW', filters: { startDate: today, endDate: today } });
    }
  }, [state.activeTab, state.matchFilters.endDate, state.matchFilters.startDate, state.matchFiltersNoShow.endDate, state.matchFiltersNoShow.startDate]);

  const completedMatchRows = useMemo(
    () =>
      [...livePersonalRows, ...liveCorporateRows].filter((m) => {
        const status = String(m.status || '').trim();
        return status === '매칭완료';
      }),
    [livePersonalRows, liveCorporateRows],
  );

  const completedMatchesFiltered = useMemo(() => {
    const guinArchived = guinRealtimeCompleteRows.filter((m) =>
      matchesCompletedFilter(m, state.matchFilters, 'attended'),
    );
    const mhDone = completedMatchRows.filter((m) =>
      matchesCompletedFilter(m, state.matchFilters, 'attended'),
    );
    return [...guinArchived, ...mhDone].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [guinRealtimeCompleteRows, completedMatchRows, state.matchFilters]);

  const completedNoShowFiltered = useMemo(
    () =>
      completedMatchRows.filter((m) => matchesCompletedFilter(m, state.matchFiltersNoShow, 'no_show')).sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      ),
    [completedMatchRows, state.matchFiltersNoShow],
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-transparent text-white">
      <div className="absolute inset-0 bg-slate-900/20 pointer-events-none"></div>

      <div className="relative z-20 flex h-full">
        <Sidebar 
            activeTab={state.activeTab} 
            setActiveTab={handleSelectTab} 
            isUserMenuOpen={state.isUserMenuOpen} 
            setIsUserMenuOpen={(open) => dispatch({ type: 'TOGGLE_USER_MENU', open })} 
            isAdminMenuOpen={state.isAdminMenuOpen}
            setIsAdminMenuOpen={(open) => dispatch({ type: 'TOGGLE_ADMIN_MENU', open })}
            onLogout={onLogout} 
            showTerminal={state.showTerminal} 
            setShowTerminal={(open) => dispatch({ type: 'TOGGLE_TERMINAL', open })} 
            adminGrade={adminGrade} 
            memberStats={
                dashboardData
                    ? {
                          totalUsers: allListedMembers.length,
                          newUsersToday: dashboardData.summary.newUsers,
                          unmatched: dashboardData.summary.unmatched,
                          withdrawn: dashboardData.summary.withdrawn,
                      }
                    : null
            }
        />

        <main
            data-admin-tab={state.activeTab}
            className="flex min-w-0 flex-1 flex-col overflow-hidden relative"
        >
            <TopBar
                adminId={adminId}
                adminGrade={adminGrade}
                topBarCounts={mergedTopBarCounts}
                pendingApproval={newMemberUsers.length}
                approvedToday={signupApprovedToday}
                pendingSignupToday={pendingSignupToday}
                onNavigate={(tab) => dispatch({ type: 'SET_TAB', tab })}
            />

            <div 
                ref={scrollRef}
                onMouseDown={handleMouseDown}
                className="flex min-h-0 flex-1 flex-col overflow-y-auto p-8 space-y-8 relative custom-scrollbar cursor-default"
                style={{ cursor: isDragging ? 'grabbing' : 'default' }}
            >
                {/* Global Stats Cards */}
                {dashboardData && state.activeTab !== 'realtime_monitoring' && state.activeTab !== 'perf_dashboard' && (
                    <StatsCards 
                        totalUsers={allListedMembers.length} 
                        newUsersToday={dashboardData.summary.newUsers} 
                        pendingApproval={newMemberUsers.length} 
                        liveMatches={dashboardData.summary.liveMatches} 
                        unmatched={dashboardData.summary.unmatched} 
                        withdrawn={dashboardData.summary.withdrawn} 
                        showMemberMetrics={false}
                        showMatchStats={false}
                    />
                )}

                {perfAlertMessage && state.activeTab === 'perf_dashboard' && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 whitespace-pre-line">
                        {perfAlertMessage}
                    </div>
                )}

                {loading ? (
                    <div className="h-64 flex flex-col items-center justify-center gap-4 bg-slate-900/30 rounded-3xl border border-white/5">
                        <Loader2 size={40} className="text-cyan-400 animate-spin" />
                        <span className="text-white/40 font-bold">동기화 중...</span>
                    </div>
                ) : (
                    <>
                        {/* --- VIEW 1: DASHBOARD --- */}
                        {state.activeTab === 'dashboard' && (
                            <div className="admin-dashboard-page mt-6 space-y-6 animate-[fadeIn_0.5s_ease-out]">
                            <DashboardSystemOverview />
                            <div className="admin-view admin-view-dashboard">
                                <NexusAnalyticsDeck />
                                </div>
                            </div>
                        )}

                        {/* --- VIEW 2: LIVE MATCHING --- */}
                        {state.activeTab === 'live_matching' && (
                            <div className="admin-page admin-live_matching flex flex-col gap-6">
                                <div className="rounded-2xl border border-white/10 bg-slate-900/40 px-4 py-3 text-xs text-white/55">
                                    <span className="font-semibold text-cyan-200/90">구인 · 구직 · 일당 · 아르바이트</span>만 실시간
                                    매칭이 연동됩니다. 매칭 시도 후{' '}
                                    <span className="text-amber-200/90">30분 이내</span> 취소 또는 매칭 완료가 필요하며, 초과 시
                                    서버에서 자동 취소·재등록(대기) 처리됩니다.{' '}
                                    {liveMatchApiOn ? (
                                        <span className="text-emerald-200/80">
                                            (API 연동 · 약 6초마다 갱신
                                            {liveWorkerDetachedWindow && !liveWorkerDetachedWindow.closed ? ' · 개인 분리 창' : ''}
                                            {liveEmployerDetachedWindow && !liveEmployerDetachedWindow.closed ? ' · 기업 분리 창' : ''})
                                        </span>
                                    ) : (
                                        <span className="text-amber-200/70">(실데이터 대기)</span>
                                    )}
                                    {liveMatchDemoFallback ? (
                                        <span className="text-amber-200/90"> · 서버에 연결하지 못해 현재 목록이 비어 있습니다.</span>
                                    ) : null}
                                </div>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
                                    <TacticalHudPanel
                                        variant="worker"
                                        title={
                                            <>
                                                <span className="whitespace-nowrap">개인회원</span>
                                                <span className="inline-flex max-w-full items-center rounded-md border border-cyan-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-cyan-100/95 sm:text-[11px]">
                                                    등록 {activeSeekers.length}
                                                </span>
                                            </>
                                        }
                                        titleIcon={<HardHat size={22} strokeWidth={2.2} />}
                                        badge={
                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={openDetachedLiveWorker}
                                                    className="shrink-0 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-black text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.2)] hover:bg-cyan-500/25 sm:text-[11px]"
                                                >
                                                    개인회원분리
                                                </button>
                                                <TacHudLiveRecruitingMark className="shrink-0" />
                                        </div>
                                        }
                                        className="h-[600px]"
                                    >
                                        <LiveMatchingTacticalRows
                                            variant="worker"
                                            rows={activeSeekers}
                                            onSelectRow={(row) => setLiveMatchDetail({ row, context: 'live' })}
                                        />
                                    </TacticalHudPanel>

                                    <TacticalHudPanel
                                        variant="employer"
                                        title={
                                            <>
                                                <span className="whitespace-nowrap">기업회원</span>
                                                <span className="inline-flex max-w-full items-center rounded-md border border-purple-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-purple-100/95 sm:text-[11px]">
                                                    등록 {activeEmployers.length}
                                                </span>
                                            </>
                                        }
                                        titleIcon={<Briefcase size={22} strokeWidth={2.2} />}
                                        badge={
                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={openDetachedLiveEmployer}
                                                    className="shrink-0 whitespace-nowrap rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1 text-[10px] font-black text-purple-100 shadow-[0_0_12px_rgba(168,85,247,0.2)] hover:bg-purple-500/25 sm:text-[11px]"
                                                >
                                                    기업회원분리
                                                </button>
                                                <TacHudLiveRecruitingMark className="shrink-0" />
                                                        </div>
                                        }
                                        className="h-[600px]"
                                    >
                                        <LiveMatchingTacticalRows
                                            variant="employer"
                                            rows={activeEmployers}
                                            onSelectRow={(row) => setLiveMatchDetail({ row, context: 'live' })}
                                        />
                                    </TacticalHudPanel>
                                                            </div>
                                                            </div>
                                                        )}

                        {state.activeTab === 'live_completed' && (
                            <div className="admin-page admin-live_completed flex flex-col gap-4 animate-[fadeIn_0.5s_ease-out]">
                                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-4 py-3 space-y-2">
                                    <div className="flex min-w-0 items-center gap-2 text-[#e8f5e4]">
                                        <CheckCircle size={22} strokeWidth={2.2} className="shrink-0 text-emerald-400" aria-hidden />
                                        <span className="text-sm font-bold tracking-tight sm:text-base">
                                            일꾼
                                            <span className="inline-block w-[2.75rem]" aria-hidden />
                                            구인, 구직, 일당, 아르바이트
                                        </span>
                                    </div>
                                    <p className="text-[11px] leading-relaxed text-white/50">
                                        매칭완료 건은 기본적으로 <span className="text-emerald-200/90">오늘 완료</span>만
                                        표시됩니다. 지난 완료 건은 시작·종료일을 지정해 조회하세요.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-stretch">
                                    <TacticalHudPanel
                                        variant="completed"
                                        title="완료"
                                        titleIcon={<CheckCircle size={22} strokeWidth={2.2} />}
                                        badge={<span className="tac-hud-badge">Total: {completedMatchesFiltered.length}건</span>}
                                        className="flex min-h-[520px] flex-col xl:min-h-[560px]"
                                    >
                                        <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-emerald-500/20 pb-3">
                                            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                                                <Calendar size={14} className="shrink-0 text-white/45" aria-hidden />
                                                <input
                                                    type="date"
                                                    value={state.matchFilters.startDate}
                                                    onChange={(e) =>
                                                        dispatch({ type: 'SET_MATCH_FILTERS', filters: { startDate: e.target.value } })
                                                    }
                                                    className="w-[118px] border-0 bg-transparent text-xs text-white outline-none"
                                                    aria-label="시작일"
                                                />
                                                <span className="text-white/40">~</span>
                                                <input
                                                    type="date"
                                                    value={state.matchFilters.endDate}
                                                    onChange={(e) =>
                                                        dispatch({ type: 'SET_MATCH_FILTERS', filters: { endDate: e.target.value } })
                                                    }
                                                    className="w-[118px] border-0 bg-transparent text-xs text-white outline-none"
                                                    aria-label="종료일"
                                                />
                                        </div>
                                            <select
                                                value={state.matchFilters.employmentType}
                                                onChange={(e) =>
                                                    dispatch({
                                                        type: 'SET_MATCH_FILTERS',
                                                        filters: {
                                                            employmentType: e.target.value as AdminUiState['matchFilters']['employmentType'],
                                                        },
                                                    })
                                                }
                                                className="h-9 min-w-[7.5rem] rounded-lg border border-white/10 bg-black/40 px-2 text-xs font-bold text-white outline-none"
                                                aria-label="고용형태"
                                            >
                                                <option value="">고용형태 전체</option>
                                                <option value="구인">구인</option>
                                                <option value="구직">구직</option>
                                                <option value="일당">일당</option>
                                                <option value="아르바이트">아르바이트</option>
                                            </select>
                                            <div className="flex min-w-[10rem] max-w-xs flex-1 items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                                                <Search size={14} className="shrink-0 text-white/45" aria-hidden />
                                                <input
                                                    type="text"
                                                    placeholder="성명·상호명 검색"
                                                    value={state.matchFilters.searchText}
                                                    onChange={(e) =>
                                                        dispatch({ type: 'SET_MATCH_FILTERS', filters: { searchText: e.target.value } })
                                                    }
                                                    className="min-w-0 flex-1 border-0 bg-transparent text-xs text-white outline-none placeholder:text-white/35"
                                                />
                                    </div>
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'RESET_MATCH_FILTERS_COMPLETED' })}
                                                className="h-9 shrink-0 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-bold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                                            >
                                                초기화
                                            </button>
                                        </div>
                                        {completedMatchesFiltered.length > 0 ? (
                                            completedMatchesFiltered.map((match) => (
                                                <div
                                                    key={match.id}
                                                    onClick={() => setLiveMatchDetail({ row: match, context: 'completed' })}
                                                    className="tac-hud-inner-row tac-hud-inner-row--completed group mb-2 flex h-20 cursor-pointer items-center justify-between last:mb-0"
                                                >
                                                    <div className="flex min-w-0 flex-1 items-center gap-3">
                                                        <LiveMatchAvatar src={match.image} alt={match.name} />
                                                        <div className="min-w-0">
                                                            <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{match.name}</h4>
                                                            <div className="mt-1 flex items-center gap-2">
                                                                <span
                                                                    className={`max-w-[80px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${match.role === 'Worker' ? 'border-cyan-500/30 bg-cyan-500/20 text-cyan-300' : 'border-purple-500/30 bg-purple-500/20 text-purple-300'}`}
                                                                >
                                                                    {liveMatchMemberRoleLabel(match.role)}
                                                                </span>
                                                                {match.employmentType ? (
                                                                    <span className="max-w-[72px] truncate rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200/90">
                                                                        {match.employmentType}
                                                                    </span>
                                                                ) : null}
                                                                <span className="flex max-w-[100px] items-center gap-1 truncate text-[9px] text-white/50">
                                                                    <MapPin size={9} /> {match.loc}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex min-w-[200px] flex-col items-center justify-center gap-2 px-4">
                                                        <span className="whitespace-nowrap text-[10px] font-bold tracking-tight text-white/60">
                                                            {formatKoreanDetailedDateTime(match.date)}
                                                        </span>
                                                        <div className="flex w-full items-center justify-center gap-3">
                                                            <RoadArrow active chevronCount={3} color="amber" direction="right" variant="match" animated={false} />
                                                            <span className="whitespace-nowrap rounded-full border border-amber-300 bg-amber-600 px-3 py-1 text-[10px] font-bold text-amber-50 shadow-[0_0_10px_rgba(245,158,11,0.35)]">
                                                                매칭완료
                                                            </span>
                                                            <RoadArrow active chevronCount={3} color="amber" direction="left" variant="match" animated={false} />
                                                        </div>
                                                    </div>

                                                    <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
                                                        <div className="min-w-0">
                                                            <h4 className="truncate text-sm font-bold text-white">{match.target?.name || '알 수 없음'}</h4>
                                                            <div className="mt-1 flex items-center justify-end gap-2">
                                                                <span className="flex max-w-[100px] items-center gap-1 truncate text-[9px] text-white/50">
                                                                    {match.target?.loc} <MapPin size={9} />
                                                                </span>
                                                                <span
                                                                    className={`max-w-[80px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${match.target?.role === 'Worker' ? 'border-cyan-500/30 bg-cyan-500/20 text-cyan-300' : 'border-purple-500/30 bg-purple-500/20 text-purple-300'}`}
                                                                >
                                                                    {liveMatchMemberRoleLabel(match.target?.role)}
                                                                </span>
                                                                    </div>
                                                                </div>
                                                        <LiveMatchAvatar
                                                            src={match.target?.image}
                                                            alt={match.target?.name || 'target'}
                                                            frameClassName="border-emerald-500/30 shadow-lg"
                                                        />
                                                            </div>
                                                </div>
                                            ))
                                                        ) : (
                                            <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center text-[#7aab6a]/45">
                                                <CheckCircle size={32} className="mb-2 opacity-50" />
                                                <span className="text-xs">조건에 맞는 완료 매칭이 없습니다.</span>
                                                            </div>
                                                        )}
                                    </TacticalHudPanel>

                                    <TacticalHudPanel
                                        variant="completed"
                                        title="완료(미출근)"
                                        titleIcon={<CheckCircle size={22} strokeWidth={2.2} />}
                                        badge={<span className="tac-hud-badge">Total: {completedNoShowFiltered.length}건</span>}
                                        className="flex min-h-[520px] flex-col xl:min-h-[560px]"
                                    >
                                        <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-amber-500/25 pb-3">
                                            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                                                <Calendar size={14} className="shrink-0 text-white/45" aria-hidden />
                                                <input
                                                    type="date"
                                                    value={state.matchFiltersNoShow.startDate}
                                                    onChange={(e) =>
                                                        dispatch({
                                                            type: 'SET_MATCH_FILTERS_NO_SHOW',
                                                            filters: { startDate: e.target.value },
                                                        })
                                                    }
                                                    className="w-[118px] border-0 bg-transparent text-xs text-white outline-none"
                                                    aria-label="시작일"
                                                />
                                                <span className="text-white/40">~</span>
                                                <input
                                                    type="date"
                                                    value={state.matchFiltersNoShow.endDate}
                                                    onChange={(e) =>
                                                        dispatch({
                                                            type: 'SET_MATCH_FILTERS_NO_SHOW',
                                                            filters: { endDate: e.target.value },
                                                        })
                                                    }
                                                    className="w-[118px] border-0 bg-transparent text-xs text-white outline-none"
                                                    aria-label="종료일"
                                                />
                                                    </div>
                                            <select
                                                value={state.matchFiltersNoShow.employmentType}
                                                onChange={(e) =>
                                                    dispatch({
                                                        type: 'SET_MATCH_FILTERS_NO_SHOW',
                                                        filters: {
                                                            employmentType: e.target.value as AdminUiState['matchFilters']['employmentType'],
                                                        },
                                                    })
                                                }
                                                className="h-9 min-w-[7.5rem] rounded-lg border border-white/10 bg-black/40 px-2 text-xs font-bold text-white outline-none"
                                                aria-label="고용형태"
                                            >
                                                <option value="">고용형태 전체</option>
                                                <option value="구인">구인</option>
                                                <option value="구직">구직</option>
                                                <option value="일당">일당</option>
                                                <option value="아르바이트">아르바이트</option>
                                            </select>
                                            <div className="flex min-w-[10rem] max-w-xs flex-1 items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                                                <Search size={14} className="shrink-0 text-white/45" aria-hidden />
                                                <input
                                                    type="text"
                                                    placeholder="성명·상호명 검색"
                                                    value={state.matchFiltersNoShow.searchText}
                                                    onChange={(e) =>
                                                        dispatch({
                                                            type: 'SET_MATCH_FILTERS_NO_SHOW',
                                                            filters: { searchText: e.target.value },
                                                        })
                                                    }
                                                    className="min-w-0 flex-1 border-0 bg-transparent text-xs text-white outline-none placeholder:text-white/35"
                                                />
                                                </div>
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'RESET_MATCH_FILTERS_NO_SHOW' })}
                                                className="h-9 shrink-0 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-bold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                                            >
                                                초기화
                                            </button>
                                        </div>
                                        {completedNoShowFiltered.length > 0 ? (
                                            completedNoShowFiltered.map((match) => (
                                                <div
                                                    key={match.id}
                                                    onClick={() => setLiveMatchDetail({ row: match, context: 'completed_no_show' })}
                                                    className="tac-hud-inner-row tac-hud-inner-row--completed group mb-2 flex h-20 cursor-pointer items-center justify-between border-amber-500/20 last:mb-0"
                                                >
                                                    <div className="flex min-w-0 flex-1 items-center gap-3">
                                                        <LiveMatchAvatar src={match.image} alt={match.name} />
                                                    <div className="min-w-0">
                                                            <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{match.name}</h4>
                                                            <div className="mt-1 flex items-center gap-2">
                                                                <span
                                                                    className={`max-w-[80px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${match.role === 'Worker' ? 'border-cyan-500/30 bg-cyan-500/20 text-cyan-300' : 'border-purple-500/30 bg-purple-500/20 text-purple-300'}`}
                                                                >
                                                                {liveMatchMemberRoleLabel(match.role)}
                                                            </span>
                                                                {match.employmentType ? (
                                                                    <span className="max-w-[72px] truncate rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200/90">
                                                                        {match.employmentType}
                                                                    </span>
                                                                ) : null}
                                                                <span className="flex max-w-[100px] items-center gap-1 truncate text-[9px] text-white/50">
                                                                    <MapPin size={9} /> {match.loc}
                                                                </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                    <div className="flex min-w-[200px] flex-col items-center justify-center gap-2 px-4">
                                                        <span className="whitespace-nowrap text-[10px] font-bold tracking-tight text-white/60">
                                                            {formatKoreanDetailedDateTime(match.date)}
                                                    </span>
                                                        <div className="flex w-full items-center justify-center gap-3">
                                                            <RoadArrow active chevronCount={3} color="cyan" direction="right" variant="match" />
                                                            <span className="whitespace-nowrap rounded-full border border-amber-400/90 bg-amber-700/95 px-2.5 py-1 text-[10px] font-bold text-white shadow-md">
                                                                완료(미출근)
                                                            </span>
                                                            <RoadArrow active chevronCount={3} color="cyan" direction="left" variant="match" />
                                                    </div>
                                                </div>

                                                    <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
                                                    <div className="min-w-0">
                                                            <h4 className="truncate text-sm font-bold text-white">{match.target?.name || '알 수 없음'}</h4>
                                                            <div className="mt-1 flex items-center justify-end gap-2">
                                                                <span className="flex max-w-[100px] items-center gap-1 truncate text-[9px] text-white/50">
                                                                    {match.target?.loc} <MapPin size={9} />
                                                                </span>
                                                                <span
                                                                    className={`max-w-[80px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${match.target?.role === 'Worker' ? 'border-cyan-500/30 bg-cyan-500/20 text-cyan-300' : 'border-purple-500/30 bg-purple-500/20 text-purple-300'}`}
                                                                >
                                                                {match.target?.role === 'Worker' ? '개인회원' : '기업회원'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                        <LiveMatchAvatar
                                                            src={match.target?.image}
                                                            alt={match.target?.name || 'target'}
                                                            frameClassName="border-amber-500/40 shadow-lg"
                                                        />
                                                </div>
                                            </div>
                                            ))
                                        ) : (
                                            <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center text-[#7aab6a]/45">
                                                <CheckCircle size={32} className="mb-2 opacity-50" />
                                                <span className="text-xs">조건에 맞는 미출근 완료 건이 없습니다.</span>
                                            </div>
                                        )}
                                    </TacticalHudPanel>
                                    </div>
                                </div>
                        )}

                        {(state.activeTab === 'real_estate_info' || state.activeTab === 'real_estate_completed') && (
                            <div className="relative animate-[fadeIn_0.5s_ease-out]">
                                {realEstateListingsError ? (
                                    <div className="mb-3 rounded-xl border border-amber-500/35 bg-amber-950/40 px-4 py-3 text-xs text-amber-100">
                                        <p>
                                            {state.activeTab === 'real_estate_completed' ? '부동산완료' : '부동산등록'}
                                            (목록) API 연결 실패 — 목록을 불러오지 못했습니다. ({realEstateListingsError})
                                        </p>
                                        {/\b404\b/i.test(realEstateListingsError) ? (
                                            <p className="mt-2 text-[10px] leading-relaxed text-amber-100/75">
                                                HTTP 404이면 모바일 Node(`server/index.mjs`) 최신 배포·재시작 여부를 확인하세요. 클라이언트는
                                                (설정된 API 호스트와 동일할 때만 추가로) 현재 페이지 origin까지 베이스를 바꿔 가며
                                                `/api/jobs/admin-real-estate` → `/api/admin/real-estate/listings` → `/api/admin/listings/real-estate`
                                                를 시도합니다. Nginx로 Spring과 API를 나눈 경우 `deploy/nginx-api-split.example.conf` 의 Node
                                                전용 location 예시를 참고하세요.
                                            </p>
                                        ) : null}
                                    </div>
                                ) : null}
                                <RealEstateAdminPanel
                                    listings={realEstateListings}
                                    mode={state.activeTab === 'real_estate_completed' ? 'completed' : 'progress'}
                                    onOpenListing={(listing) => setRealEstateListingDetail(listing)}
                                    onHideListing={async (listing) => {
                                      if (onHideRealEstateListing) {
                                        await onHideRealEstateListing(listing);
                                        if (realEstateListingDetail?.id === listing.id) {
                                          setRealEstateListingDetail(null);
                                        }
                                      }
                                    }}
                                />
                                {realEstateListingDetail ? (
                                    <RealEstateListingDetailModal
                                        listing={realEstateListingDetail}
                                        onClose={() => setRealEstateListingDetail(null)}
                                        context={state.activeTab === 'real_estate_completed' ? 'completed' : 'progress'}
                                    />
                                ) : null}
                            </div>
                        )}

                        {state.activeTab === 'product_auction' && <ProductAuctionAdminPanel mode="progress" />}

                        {state.activeTab === 'product_auction_completed' && (
                            <ProductAuctionAdminPanel mode="completed" />
                        )}

                        {state.activeTab === 'errand_info' && (
                            <ErrandAdminPanel mode="progress" adminGrade={adminGrade} />
                        )}

                        {state.activeTab === 'errand_completed' && (
                            <ErrandAdminPanel mode="completed" adminGrade={adminGrade} />
                        )}
                        {state.activeTab === 'errand_unfilled' && (
                            <ErrandAdminPanel mode="unfilled" adminGrade={adminGrade} />
                        )}

                        {state.activeTab === 'community_info' && (
                            <CommunityInfoAdminPanel />
                        )}

                        {(state.activeTab === 'chat_info' ||
                          state.activeTab === 'chat_info_operator') && (
                          <ChatInfoAdminPanel mode="operator" />
                        )}
                        {state.activeTab === 'chat_info_member' && <ChatInfoAdminPanel mode="member" />}

                        {state.activeTab === 'perf_dashboard' && (
                            <PerfDashboardView
                              onPerfAlert={(msg) => setPerfAlertMessage(msg)}
                            />
                        )}

                        {/* --- VIEW 2-2: 실시간관제 — 지도 컨테이너 + 지도 분리(별도 창, BroadcastChannel 동기화) --- */}
                        {state.activeTab === 'realtime_monitoring' && (
                            <div className="admin-page admin-realtime_monitoring -mt-8 flex min-h-[min(78vh,820px)] flex-1 animate-[fadeIn_0.5s_ease-out] flex-col">
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/55 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
                                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-4 py-3">
                                        <div className="min-w-0">
                                            <h3 className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold text-emerald-200 sm:text-base">
                                                <MapPin size={20} className="shrink-0 text-emerald-400" aria-hidden />
                                                <span className="truncate">실시간관제지도</span>
                                                <TacHudLiveRecruitingMark className="shrink-0" />
                                        </h3>
                                            <p className="mt-0.5 truncate text-[10px] text-white/45 sm:text-[11px]">
                                                메인과 동일 데이터 · &quot;지도 분리&quot; 시 새 창과 동기화 · 목록 변경 시 이벤트 갱신 · 매칭{' '}
                                                {monitorMatchArrows.length} · 거래/임대 {monitorTradePins.length} · 회원핀 {monitorMemberPins.length}
                                                {monitorDetachedWindow && !monitorDetachedWindow.closed ? (
                                                    <span className="text-cyan-300/90"> · 분리 창 연결됨</span>
                                                ) : null}
                                            </p>
                                    </div>
                                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={openDetachedMonitorMap}
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-500/20"
                                            >
                                                <ExternalLink size={16} aria-hidden />
                                                지도 분리
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => fetchMonitorPayload()}
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white/85 hover:bg-white/10"
                                                aria-label="데이터 새로고침"
                                            >
                                                <RefreshCw
                                                    size={16}
                                                    className={
                                                        monitorMapLoading || monitorSilentRefreshing ? 'animate-spin' : ''
                                                    }
                                                />
                                                새로고침
                                            </button>
                                        </div>
                                    </div>
                                    {monitorMapError ? (
                                        <p className="shrink-0 border-b border-rose-500/20 bg-rose-950/35 px-4 py-2 text-xs text-rose-300/95 whitespace-pre-wrap sm:text-sm">
                                            {monitorMapError}
                                        </p>
                                    ) : null}
                                    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col">
                                        <div className="relative min-h-[min(56vh,560px)] w-full flex-1">
                                        <RealtimeMonitoringMap
                                            key={monitorMapMountKey}
                                            matchArrows={monitorMatchArrows}
                                            tradePins={monitorTradePins}
                                            memberPins={monitorMemberPins}
                                            dataLoading={false}
                                            dataError={monitorMapError}
                                            frameless
                                        />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- VIEW 3: MEMBER MANAGEMENT --- */}
                        {(state.activeTab === 'new_members' || state.activeTab === 'all_members' || state.activeTab === 'withdrawn_members') && (
                            <div className="sticky top-0 z-[8] flex max-h-[min(72vh,860px)] min-h-[22rem] flex-col overflow-hidden rounded-2xl border border-white/5 bg-slate-900/95 shadow-xl shadow-black/20 backdrop-blur-md animate-[fadeIn_0.5s_ease-out]">
                                <div className="flex shrink-0 flex-col gap-4 border-b border-white/10 p-6 sm:flex-row sm:items-center sm:justify-between">
                                    <h3 className="flex shrink-0 items-center gap-3 text-xl font-bold text-white">
                                        <Users size={24} className="text-cyan-400" />{' '}
                                        {state.activeTab === 'new_members' ? '신규 가입 신청' : state.activeTab === 'withdrawn_members' ? '탈퇴 회원 목록' : '전체 회원 목록'}
                                    </h3>
                                    {(state.activeTab === 'all_members' || state.activeTab === 'withdrawn_members') && (
                                        <div className="flex w-full max-w-md items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                                            <Search size={16} className="shrink-0 text-white/35" />
                                            <input
                                                type="search"
                                                value={allMembersSearch}
                                                onChange={(e) => setAllMembersSearch(e.target.value)}
                                                placeholder={state.activeTab === 'withdrawn_members' ? '탈퇴회원 성명 · 상호명 검색' : '성명 · 상호명 검색'}
                                                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/35"
                                            />
                                    </div>
                                    )}
                                </div>
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                                    {state.activeTab === 'new_members' ? (
                                        <>
                                            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
                                                {newMemberUsers.length > 0 ? (
                                                    <div className="flex w-full min-w-0 flex-col gap-4">
                                                        {paginatedNewMembers.map((user) => {
                                                        const isW = user.role === 'Worker';
                                                        const thumb =
                                                            user.images?.profile ||
                                                            user.images?.storePhoto ||
                                                            user.images?.businessReg;
                                                        const headline = isW ? user.name : signupListCardTitle(user);
                                                        const rolePillClass = isW
                                                            ? 'border-cyan-500/25 bg-cyan-500/10 text-cyan-200'
                                                            : 'border-violet-500/25 bg-violet-500/10 text-violet-200';
                                                        const photoClass = isW
                                                            ? 'border-cyan-500/30 bg-cyan-500/10'
                                                            : 'border-violet-500/30 bg-violet-500/10';
                                                        return (
                                                            <div
                                                                key={user.id}
                                                                className="rounded-2xl border border-white/10 bg-slate-950/55 p-3 shadow-lg transition hover:border-amber-500/40 hover:bg-slate-900/65 sm:p-4"
                                                            >
                                                                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:justify-between">
                                                                    <div className="flex min-w-0 flex-1 gap-3">
                                                                        <div className={`${ADMIN_SQUARE_THUMB_BOX} border ${photoClass}`}>
                                                                            {thumb ? (
                                                                                <img
                                                                                    src={thumb}
                                                                                    alt=""
                                                                                    className={ADMIN_SQUARE_THUMB_IMG}
                                                                                />
                                                                            ) : isW ? (
                                                                                <User className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-cyan-300/50" />
                                                                            ) : (
                                                                                <Briefcase className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-violet-300/50" />
                                                                            )}
                                                            </div>
                                                                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                                                                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3">
                                                                                <span className="shrink-0 text-xl font-bold text-white">
                                                                                    {headline}
                                                                                </span>
                                                                                <span
                                                                                    className={`inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${rolePillClass}`}
                                                                                >
                                                                                    {isW ? '개인회원' : '기업회원'}
                                                                                </span>
                                                                                <span className="inline-flex items-center gap-1 text-[13px] text-white/75">
                                                                                    <Phone size={12} className="shrink-0 text-white/35" />
                                                                                    {user.phone}
                                                                                </span>
                                                            </div>
                                                                            <div className="text-xs text-white/55">
                                                                                ID {user.id}
                                                                                {user.memberNo ? ` · ${user.memberNo}` : ''}
                                                        </div>
                                                                            <div className="text-sm text-white/65">
                                                                                신청 {formatFullDateTime(user.date)}
                                                                            </div>
                                                                            <div className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-emerald-300/95">
                                                                                <DollarSign size={14} className="shrink-0 text-emerald-400/80" />
                                                                                잔여 {formatMemberPointBalanceWon(user.pointBalanceWon)}원
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex w-full shrink-0 flex-col items-center justify-center gap-2 rounded-b-xl border-t border-white/10 bg-black/20 px-3 py-3 text-center sm:w-auto sm:min-w-[9.5rem] sm:rounded-b-none sm:rounded-r-xl sm:border-l sm:border-t-0 sm:border-white/10 sm:bg-slate-950/40 sm:px-3">
                                                                        <span className="text-[10px] font-bold uppercase leading-snug tracking-wide text-amber-400/95">
                                                                            승인 대기
                                                        </span>
                                                            <button 
                                                                            type="button"
                                                                onClick={() => setSelectedMember(user)}
                                                                            className="min-h-[36px] w-full max-w-[220px] rounded-xl bg-amber-500/90 px-5 py-2 text-sm font-bold text-slate-950 shadow-md transition hover:bg-amber-400 sm:w-full sm:max-w-none"
                                                            >
                                                                심사하기
                                                            </button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div className="py-16 text-center text-sm text-white/30">데이터가 없습니다.</div>
                                            )}
                                            </div>
                                            {newMemberUsers.length > 0 ? (
                                                <div className="flex shrink-0 flex-col items-center gap-3 border-t border-white/10 bg-slate-950/40 px-4 py-3 sm:flex-row sm:justify-center sm:gap-6">
                                                    <p className="text-center text-xs text-white/55 tabular-nums">
                                                        총 {newMemberUsers.length}명 · 페이지당 {MEMBER_LIST_PAGE_SIZE}명
                                                        {newMembersTotalPages > 1
                                                            ? ` · ${Math.min(newMembersPage, newMembersTotalPages)} / ${newMembersTotalPages} 페이지`
                                                            : ''}
                                                    </p>
                                                    {newMembersTotalPages > 1 ? (
                                                        <div className="flex flex-wrap items-center justify-center gap-2">
                                                            <button
                                                                type="button"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/85 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/5"
                                                                disabled={newMembersPage <= 1}
                                                                onClick={() => setNewMembersPage((p) => Math.max(1, p - 1))}
                                                            >
                                                                <ChevronLeft size={16} strokeWidth={2.5} />
                                                                이전
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/85 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/5"
                                                                disabled={newMembersPage >= newMembersTotalPages}
                                                                onClick={() => setNewMembersPage((p) => Math.min(newMembersTotalPages, p + 1))}
                                                            >
                                                                다음
                                                                <ChevronRight size={16} strokeWidth={2.5} />
                                                            </button>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </>
                                    ) : (
                                        <>
                                            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
                                            {filteredAllMembers.length > 0 ? (
                                                <div className="flex w-full min-w-0 flex-col gap-4">
                                                    {paginatedAllMembers.map((user) => {
                                                        const isW = user.role === 'Worker';
                                                        const thumb =
                                                            user.images?.profile ||
                                                            user.images?.storePhoto ||
                                                            user.images?.businessReg;
                                                        const docCount = countSubmittedSignupImages(user.images);
                                                        const active = user.status === 'Active';
                                                        const isWithdrawn = user.status === 'Withdrawn';
                                                        const headline = isW ? user.name : signupListCardTitle(user);
                                                        const rolePillClass = isW
                                                            ? 'border-cyan-500/25 bg-cyan-500/10 text-cyan-200'
                                                            : 'border-violet-500/25 bg-violet-500/10 text-violet-200';
                                                        const photoClass = isW
                                                            ? 'border-cyan-500/30 bg-cyan-500/10'
                                                            : 'border-violet-500/30 bg-violet-500/10';
                                                        return (
                                                            <div
                                                                key={user.id}
                                                                role="button"
                                                                tabIndex={0}
                                                                onClick={() => setAllMemberDetail(user)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                                        e.preventDefault();
                                                                        setAllMemberDetail(user);
                                                                    }
                                                                }}
                                                                className="cursor-pointer rounded-2xl border border-white/10 bg-slate-950/55 p-3 shadow-lg transition hover:border-cyan-500/35 hover:bg-slate-900/65 sm:p-4"
                                                            >
                                                                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:justify-between">
                                                                    <div className="flex min-w-0 flex-1 gap-3">
                                                                        <div className={`${ADMIN_SQUARE_THUMB_BOX} border ${photoClass}`}>
                                                                            {thumb ? (
                                                                                <img
                                                                                    src={thumb}
                                                                                    alt=""
                                                                                    className={ADMIN_SQUARE_THUMB_IMG}
                                                                                />
                                                                            ) : isW ? (
                                                                                <User className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-cyan-300/50" />
                                                                            ) : (
                                                                                <Briefcase className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-violet-300/50" />
                                                                            )}
                                                                        </div>
                                                                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                                                                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3">
                                                                                <span className="shrink-0 text-xl font-bold text-white">
                                                                                    {headline}
                                                                                </span>
                                                                                <span
                                                                                    className={`inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${rolePillClass}`}
                                                                                >
                                                                                    {isW ? '개인회원' : '기업회원'}
                                                                                </span>
                                                                                {user.status === 'Hold' ? (
                                                                                    <span className="inline-flex shrink-0 items-center rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-200">
                                                                                        계정정지
                                                                                    </span>
                                                                                ) : null}
                                                                                {user.status === 'Withdrawn' ? (
                                                                                    <span className="inline-flex shrink-0 items-center rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
                                                                                        계정탈퇴
                                                                                    </span>
                                                                                ) : null}
                                                                                <span className="inline-flex min-w-0 items-center gap-1 text-[13px] text-white/75">
                                                                                    <Mail size={12} className="shrink-0 text-white/35" />
                                                                                    <span className="truncate">{formatSignupEmailPreview(user)}</span>
                                                                                </span>
                                                                                <span className="inline-flex items-center gap-1 text-[13px] text-white/75">
                                                                                    <Phone size={12} className="shrink-0 text-white/35" />
                                                                                    {user.phone}
                                                                                </span>
                                                                                <span className="inline-flex items-center gap-1 text-[13px] text-white/75">
                                                                                    <Images size={12} className="shrink-0 text-white/35" />
                                                                                    서류 {docCount}건
                                                                                </span>
                                                                            </div>
                                                                            <div className="text-xs text-white/55">
                                                                                ID {user.id}
                                                                                {user.memberNo ? ` · ${user.memberNo}` : ''}
                                                                            </div>
                                                                            <div className="flex items-start gap-1.5 text-[13px] text-white/70">
                                                                                <MapPin size={12} className="mt-0.5 shrink-0 text-white/35" />
                                                                                <span className="line-clamp-2" title={user.address}>
                                                                                    {user.address || '—'}
                                                                                </span>
                                                                            </div>
                                                                            <div className="text-sm text-white/65">
                                                                                가입 {formatFullDateTime(user.date)}
                                                                            </div>
                                                                            <div className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-emerald-300/95">
                                                                                <DollarSign size={14} className="shrink-0 text-emerald-400/80" />
                                                                                잔여 {formatMemberPointBalanceWon(user.pointBalanceWon)}원
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex w-full shrink-0 flex-col items-center justify-center gap-2 rounded-b-xl border-t border-white/10 bg-black/20 px-3 py-3 text-center sm:w-auto sm:min-w-[9.5rem] sm:rounded-b-none sm:rounded-r-xl sm:border-l sm:border-t-0 sm:border-white/10 sm:bg-slate-950/40 sm:px-3">
                                                                        {isWithdrawn ? (
                                                                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-wide text-amber-300/95">
                                                                                <UserMinus size={14} strokeWidth={2.5} />
                                                                                탈퇴
                                                                            </span>
                                                                        ) : active ? (
                                                                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-wide text-emerald-400/95">
                                                                                <CheckCircle size={14} strokeWidth={2.5} />
                                                                                활동중
                                                                            </span>
                                                                        ) : (
                                                                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-wide text-rose-400/95">
                                                                                <Ban size={14} strokeWidth={2.5} />
                                                                                정지
                                                            </span>
                                                        )}
                                                                        <div className="flex w-full max-w-[220px] flex-col gap-2 sm:max-w-none">
                                                                            {state.activeTab === 'withdrawn_members' &&
                                                                            user.status === 'Withdrawn' &&
                                                                            canDeleteInUi ? (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        void (async () => {
                                                                                          if (
                                                                                            !(await adminConfirm('정말로 삭제하시겠습니까?', {
                                                                                              confirmLabel: 'Yes',
                                                                                              cancelLabel: 'No',
                                                                                            }))
                                                                                          ) {
                                                                                            return;
                                                                                          }
                                                                                          try {
                                                                                            await handleDeleteMember(user);
                                                                                            await adminAlert('삭제 되었습니다', 'success');
                                                                                          } catch {
                                                                                            /* handleDeleteMember 알림 */
                                                                                          }
                                                                                        })();
                                                                                    }}
                                                                                    className="min-h-[36px] w-full rounded-xl border border-red-500/40 bg-red-500/15 px-5 py-2 text-sm font-bold text-red-100 shadow-md transition hover:bg-red-500/25"
                                                                                >
                                                                                    영구 삭제
                                                                                </button>
                                                                            ) : null}
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setAllMemberDetail(user);
                                                                                }}
                                                                                className="min-h-[36px] w-full rounded-xl border border-white/15 bg-white/10 px-5 py-2 text-sm font-bold text-white shadow-md transition hover:bg-white/15"
                                                                            >
                                                                                상세보기
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div className="py-16 text-center text-sm text-white/30">
                                                    {state.activeTab === 'withdrawn_members' ? '탈퇴 회원이 없습니다.' : '검색 결과가 없습니다.'}
                                                </div>
                                            )}
                                </div>
                                            {filteredAllMembers.length > 0 ? (
                                                <div className="flex shrink-0 flex-col items-center gap-3 border-t border-white/10 bg-slate-950/40 px-4 py-3 sm:flex-row sm:justify-center sm:gap-6">
                                                    <p className="text-center text-xs text-white/55 tabular-nums">
                                                        총 {filteredAllMembers.length}명 · 페이지당 {MEMBER_LIST_PAGE_SIZE}명
                                                        {allMembersTotalPages > 1
                                                            ? ` · ${Math.min(allMembersPage, allMembersTotalPages)} / ${allMembersTotalPages} 페이지`
                                                            : ''}
                                                    </p>
                                                    {allMembersTotalPages > 1 ? (
                                                        <div className="flex flex-wrap items-center justify-center gap-2">
                                                            <button
                                                                type="button"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/85 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/5"
                                                                disabled={allMembersPage <= 1}
                                                                onClick={() => setAllMembersPage((p) => Math.max(1, p - 1))}
                                                            >
                                                                <ChevronLeft size={16} strokeWidth={2.5} />
                                                                이전
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/85 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/5"
                                                                disabled={allMembersPage >= allMembersTotalPages}
                                                                onClick={() => setAllMembersPage((p) => Math.min(allMembersTotalPages, p + 1))}
                                                            >
                                                                다음
                                                                <ChevronRight size={16} strokeWidth={2.5} />
                                                            </button>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* --- VIEW 4: ADVERTISEMENT MANAGEMENT (구 환경설정) --- */}
                        {state.activeTab === 'env_settings' && (
                            <div className="admin-page admin-env_settings animate-[fadeIn_0.5s_ease-out] w-full max-w-none pb-16">
                                {/* Header */}
                                <div className="banner-admin-page-header mb-8 flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                        <h3 className="text-3xl font-bold text-white flex items-center gap-3">
                                            <Settings size={32} className="text-cyan-400" /> 광고관리메인
                                        </h3>
                                        <p className="text-white/40 text-sm mt-1">메인 배너 광고 등록 · 관리 · 미리보기</p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button 
                                            onClick={() => setAdsEnabled(!adsEnabled)}
                                            className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold transition-all ${adsEnabled ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-white/10 text-white/40 border border-white/10'}`}
                                        >
                                            {adsEnabled ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                                            {adsEnabled ? '광고 노출중' : '광고 숨김'}
                                        </button>
                                    </div>
                                </div>

                                {/* Banner Cards - Full Width Premium */}
                                <div className="banner-admin-stack space-y-6" data-skip-global-save-toast="true">
                                    {banners.map((banner) => (
                                        <div key={banner.id} className="banner-admin-card bg-gradient-to-br from-slate-800/80 to-slate-900/90 rounded-2xl border border-white/10 overflow-hidden shadow-2xl shadow-black/40 group hover:border-cyan-500/40 transition-all duration-300">
                                            
                                            {/* Card Header with Badges */}
                                            <div className="banner-admin-card__header px-6 py-4 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                                                <BannerAdminPreviewBadges
                                                  banner={banner}
                                                  slotBadge={banner.position === 'top' ? '상단배너' : '하단배너'}
                                                  slotBadgeClassName={
                                                    banner.position === 'top'
                                                      ? 'bg-blue-500/20 text-white border-blue-500/30'
                                                      : 'bg-purple-500/20 text-white border-purple-500/30'
                                                  }
                                                  canDelete={canDeleteInUi}
                                                  onDelete={() => void handleDeleteBanner(banner.id)}
                                                />
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-white/30 font-mono">ID:{banner.id}</span>
                                                </div>
                                            </div>
                                            
                                            <BannerAdminMixedCardBody
                                                banner={banner}
                                                variant="main"
                                                showBottomLabel={false}
                                                sizeHint="1200×600 (2:1) 권장"
                                                uploadInputId={`upload-${banner.id}`}
                                                isCompressing={compressingBannerId === banner.id}
                                                onImageUpload={(e) => void handleImageUpload(banner.id, e)}
                                                headline={
                                                    <BannerAdminCompactMetaFields
                                                        banner={banner}
                                                        layoutSection="headline"
                                                        periodMode="months"
                                                        onUpdate={(field, value) => handleBannerUpdate(banner.id, field, value)}
                                                    />
                                                }
                                                body={
                                                    <>
                                                        <div className="banner-admin-form-section banner-admin-form-section--plain">
                                                            <div className="banner-admin-form-section__grid">
                                                                <BannerAdminCompactMetaFields
                                                                    banner={banner}
                                                                    layoutSection="details"
                                                                    spread
                                                                    periodMode="months"
                                                                    onUpdate={(field, value) => handleBannerUpdate(banner.id, field, value)}
                                                                    onMonthsChange={(v) => handleMonthsChange(banner.id, v)}
                                                                    onDaysChange={(v) => handleDaysChange(banner.id, v)}
                                                                    onStartDateChange={(start) =>
                                                                        handleBannerStartDateChange(banner.id, start)
                                                                    }
                                                                    onEndDateChange={(end) =>
                                                                        handleBannerEndDateChange(banner.id, end)
                                                                    }
                                                                    showPosition
                                                                    showOrderControls
                                                                    slotOrderSize={
                                                                        mainBannerOrderBounds(banners, banner.id)?.slotSize ?? 1
                                                                    }
                                                                    orderCanUp={mainBannerOrderBounds(banners, banner.id)?.canUp ?? false}
                                                                    orderCanDown={
                                                                        mainBannerOrderBounds(banners, banner.id)?.canDown ?? false
                                                                    }
                                                                    onShiftOrder={(dir) => handleShiftBannerOrder(banner.id, dir)}
                                                                    onOrderChange={(v) => handleBannerOrderInput(banner.id, v)}
                                                                    onOpenLink={() => openTrackedLink(banner.linkUrl)}
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="banner-admin-form-section">
                                                            <div className="banner-admin-form-section__grid">
                                                                <BannerAdManagerFields
                                                                    banner={banner}
                                                                    spread
                                                                    onUpdate={(field, value) => handleBannerUpdate(banner.id, field, value)}
                                                                />
                                                            </div>
                                                        </div>
                                                    </>
                                                }
                                            />

                                            {/* Footer Actions */}
                                            <div className="banner-admin-card__footer px-6 py-4 border-t border-white/5 bg-white/[0.02] flex justify-end gap-3">
                                                <button onClick={() => handleResetBanner(banner.id)} className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-white text-sm font-bold transition-colors flex items-center gap-2 border border-white/5 hover:border-white/20">
                                                    <RefreshCw size={14} /> 초기화
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleSaveBanner(banner.id)}
                                                    disabled={savingBannerId !== null || compressingBannerId !== null}
                                                    className="px-6 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-bold shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50 disabled:pointer-events-none hover:shadow-cyan-500/30"
                                                >
                                                    {savingBannerId === banner.id ? (
                                                        <Loader2 size={16} className="animate-spin shrink-0" aria-hidden />
                                                    ) : (
                                                        <Save size={16} className="shrink-0" />
                                                    )}
                                                    {savingBannerId === banner.id ? '저장 중…' : '저장하기'}
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    
                                    <button onClick={handleAddBanner} className="w-full py-4 rounded-2xl border-2 border-dashed border-white/10 hover:border-cyan-500/50 hover:bg-cyan-500/5 flex items-center justify-center gap-3 text-white/30 hover:text-cyan-400 transition-all group cursor-pointer">
                                        <div className="w-10 h-10 rounded-full bg-white/5 group-hover:bg-cyan-500/20 flex items-center justify-center transition-colors border border-white/5 group-hover:border-cyan-500/30"><Plus size={20} /></div>
                                        <span className="text-sm font-bold tracking-wide">새 배너 추가하기</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {state.activeTab === 'env_page_ads' && (
                          <PageAdsAdminPanel onAdsSaved={refetchMainMobileBanners} adminGrade={adminGrade} />
                        )}

                        {state.activeTab === 'page_notices' && <PageNoticeAdminPanel adminGrade={adminGrade} />}

                        {state.activeTab === 'registration_fee_mgmt' && <RegistrationFeeAdminPanel />}

                        {(state.activeTab === 'worker_rating_mgmt' || state.activeTab === 'worker_review_mgmt') && (
                          <RatingAdminPanel />
                        )}

                        {state.activeTab === 'admin_settings' && <AdminSettingsPanel adminGrade={adminGrade} />}

                        {state.activeTab === 'branch_mgmt' && (
                             <div className="mt-6 bg-slate-900/50 rounded-2xl border border-white/5 p-12 flex flex-col items-center justify-center text-center animate-[fadeIn_0.5s_ease-out]">
                                <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-6">
                                    <ShieldCheck size={32} className="text-white/40" />
                                </div>
                                <h3 className="text-xl font-bold text-white mb-2">지점 관리</h3>
                                <p className="text-white/50 max-w-md">
                                    현재 이 기능은 준비 중입니다.<br/>
                                    (지점 관리 기능)
                                </p>
                             </div>
                        )}

                        {(state.activeTab === 'worker_point_inout' || state.activeTab === 'worker_settlement') && (
                          <WorkerPointInOutView />
                        )}
                        {state.activeTab === 'worker_point_history' && <WorkerPointHistoryView />}
                    </>
                )}
            </div>
            
            {/* Fix Error in file components/admin/views/AdminDashboard.tsx on line 883: Passed handleDeleteUser to UserDetailModal */}
            {state.selectedUser && <UserDetailModal user={state.selectedUser} onClose={() => dispatch({ type: 'SELECT_USER', user: null })} onDelete={handleDeleteUser} adminGrade={adminGrade} />}
            <LiveMatchDetailModal
                row={liveMatchDetail?.row ?? null}
                context={liveMatchDetail?.context ?? 'live'}
                onClose={() => setLiveMatchDetail(null)}
                adminGrade={adminGrade}
                onSave={liveMatchApiOn ? handleLiveMatchDetailSave : undefined}
                onDelete={
                  liveMatchApiOn || guinRealtimeApiOn ? handleLiveMatchDetailDelete : undefined
                }
                onCancelMatch={
                  liveMatchApiOn ? handleLiveMatchDetailCancel : undefined
                }
            />
            {selectedMember?.status === 'Pending' && (
                <MemberApprovalModal
                    user={selectedMember}
                    onClose={() => setSelectedMember(null)}
                    onApprove={handleApproveMember}
                    onHold={handleHoldMember}
                />
            )}
            {allMemberDetail && (
                <AllMemberDetailModal
                    user={allMemberDetail}
                    onClose={() => setAllMemberDetail(null)}
                    onSave={handlePersistMember}
                    onDeleteMember={handleDeleteMember}
                />
            )}
        </main>
      </div>

      <AdminMultiChatLauncher />
      <AdInquiryLauncher />
      
      {/* Ensure animations styles are injected */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes arrowFlash {
            0% { opacity: 0.1; transform: scale(0.8); }
            50% { opacity: 1; transform: scale(1.1); filter: brightness(1.5); }
            100% { opacity: 0.1; transform: scale(0.8); }
        }
      `}} />
    </div>
  );
};

export default AdminDashboard;