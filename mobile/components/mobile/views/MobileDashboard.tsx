
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { UserPlus, Search, Banknote, Clock, Building2, Archive, MessageCircle, MessagesSquare, UtensilsCrossed } from 'lucide-react';
import { AppView, UserRole, Banner, isSuperAdmin } from '../../../types';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import AdBanner from '../common/AdBanner';
import MobileAppTopBar from '../common/MobileAppTopBar';
import { MOBILE_MENU_TOPBAR_PROPS } from '../constants/mobileTopBarLayout';
import ErrandTileGlyph from '../common/ErrandTileGlyph';
import {
    bannerRepo,
    describeMainBannerSlotForDebug,
    extractMobileBannerImageRaw,
    getHomeBottomBannersForDisplay,
    getHomeTopBannersForDisplay,
    isMobileBannerSyncInFlight,
    syncMobileBannersFromServer,
} from '../../../services/repositories/bannerRepo';
import { isBannerDebugEnabled, logBannerDebug, logBannerDebugWarn } from '../../../services/debug/bannerDebug';
import { useAuth, readStoredAuthUser } from '../../../context/AuthContext';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { loadMemberProfile } from '../../../services/profile/memberProfileStore';
import { isErrandCategoryRow, ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';
import { OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import {
  prefetchViewForMenuLabel,
} from '../../../utils/prefetchMobileViews';
import {
    MOBILE_CONTENT_HORIZONTAL_PAD,
    MOBILE_HOME_AD_FRAME_CLASS,
    MOBILE_HOME_AD_FRAME_STYLE,
    MOBILE_HOME_BODY_STYLE,
    MOBILE_HOME_BODY_CLASS,
    MOBILE_HOME_MENU_AREA_CLASS,
    MOBILE_HOME_MENU_AREA_STYLE,
} from '../constants/mobileContentLayout';

/** 동일 배너면 setState 생략 — 외부 링크 후 복귀 시 불필요한 리렌더·캐러셀 튐 방지 */
function bannerListSig(banners: Banner[]): string {
    if (banners.length === 0) return '';
    return banners
        .map((b) =>
            [
                b.id,
                b.position,
                b.order ?? 0,
                extractMobileBannerImageRaw(b),
                b.linkUrl,
                b.startDate,
                b.endDate,
                b.title,
                b.subtitle,
                b.imageObjectPosition ?? '',
                b.enableInquiryForm ? '1' : '0',
            ].join('\u001f'),
        )
        .join('\u001e');
}

interface MobileDashboardProps {
  currentView?: AppView;
  setCurrentView: (view: AppView) => void;
  userName: string;
  onMenuClick: (title: string) => void;
  userRole: UserRole | null;
  /** 홈 메뉴 — 매칭내역 진행·내 등록 글 건수(라벨별) */
  homeMenuCounts?: Record<string, number>;
  showNotice: boolean;
  showMenu: boolean;
  toggleNotice: (open: boolean) => void;
  toggleMenu: (open: boolean) => void;
  onSystemLogout?: () => void;
  /**
   * false 이면 상·하단 캐러셀 타이머 정지(메뉴 등에서 홈 셸 유지 시 발열 방지).
   * 다시 true 가 되면 현재 인덱스부터 슬라이드 재개(첫 장으로 강제 리셋하지 않음).
   */
  adsActive?: boolean;
}

const MobileDashboard: React.FC<MobileDashboardProps> = ({ 
  setCurrentView, 
  userName, 
  onMenuClick, 
  userRole,
  homeMenuCounts = {},
  showNotice,
  showMenu,
  toggleNotice,
  toggleMenu,
  onSystemLogout,
  adsActive = true,
}) => {
    const auth = useAuth();
    const superAdmin = isSuperAdmin(userRole, userName);
    const [topBanners, setTopBanners] = useState<Banner[]>(() => getHomeTopBannersForDisplay());
    const [bottomBanners, setBottomBanners] = useState<Banner[]>(() => getHomeBottomBannersForDisplay());
    const normalizeDisplayName = (raw: string) => {
        const cleaned = String(raw || '')
            .replace(/\(테스트\)/g, '')
            .replace(/개인회원|기업회원/g, '')
            .trim();
        return cleaned || (userRole === UserRole.EMPLOYER ? '상호명' : '성명');
    };
    /** 기업회원 헤더: 상표/상호 우선 — 로그인 직후 userName 만 대표 성명일 때 로컬·세션 값으로 교정 */
    const displayLoginName = useMemo(() => {
        if (userRole !== UserRole.EMPLOYER) {
            return normalizeDisplayName(userName);
        }
        const fromAuth = String(auth.user?.tradeName || '').trim();
        if (fromAuth) return normalizeDisplayName(fromAuth);
        try {
            const lid = String(auth.user?.id || '').trim();
            if (lid) {
                const p = loadMemberProfile(lid);
                const trade =
                    String(p?.tradeName || '').trim() || String(p?.business?.name || '').trim();
                if (trade) return normalizeDisplayName(trade);
            }
        } catch {
            /* ignore */
        }
        return normalizeDisplayName(userName);
    }, [userRole, userName, auth.user?.id, auth.user?.tradeName]);

    const bannerEventsDebounceRef = useRef<number | null>(null);
    /** 동시 sync 호출 직렬화 (visibility/focus/banner-update 가 동시에 발사되어도 한 번만 실행) */
    const syncDebounceRef = useRef<number | null>(null);
    const adsActiveRef = useRef(adsActive);
    adsActiveRef.current = adsActive;

    const loadBannersFromRepo = useCallback((reason = 'unknown') => {
        const nextTop = getHomeTopBannersForDisplay();
        const nextBottom = getHomeBottomBannersForDisplay();
        logBannerDebug('MobileDashboard.repo', `loadBannersFromRepo (${reason})`, {
            topRenderableCount: nextTop.length,
            bottomRenderableCount: nextBottom.length,
            bottomSlot: describeMainBannerSlotForDebug('bottom'),
            topSlot: describeMainBannerSlotForDebug('top'),
        });
        /** sync 블립으로 빈 배열이 오면 이전 목록 유지 — 상·하단 깜빡임·단장 고착 방지 */
        setTopBanners((prev) => {
            if (nextTop.length === 0 && prev.length > 0) return prev;
            return bannerListSig(prev) === bannerListSig(nextTop) ? prev : nextTop;
        });
        setBottomBanners((prev) => {
            if (nextBottom.length === 0 && prev.length > 0) return prev;
            return bannerListSig(prev) === bannerListSig(nextBottom) ? prev : nextBottom;
        });
    }, []);

    /** 홈 메인 배너 서버 sync — in-flight 중복·abort 없이 한 경로만 */
    const lastHomeSyncAtRef = useRef(0);
    const scheduleServerSync = useCallback((delayMs = 0) => {
        if (syncDebounceRef.current != null) {
            window.clearTimeout(syncDebounceRef.current);
            syncDebounceRef.current = null;
        }
        syncDebounceRef.current = window.setTimeout(() => {
            syncDebounceRef.current = null;
            const visibility = document.visibilityState;
            if (visibility !== 'visible') {
                logBannerDebugWarn('MobileDashboard.sync', 'scheduleServerSync 스킵 — 탭 비가시', {
                    delayMs,
                    visibility,
                    hidden: document.hidden,
                });
                return;
            }
            if (isMobileBannerSyncInFlight()) {
                logBannerDebug('MobileDashboard.sync', 'scheduleServerSync 스킵 — 이미 동기화 중');
                return;
            }
            /** focus/visibility 연속 발사·메뉴 왕복 시 과다 sync 발열 완화 */
            const now = Date.now();
            if (delayMs > 0 && now - lastHomeSyncAtRef.current < 45_000) {
                logBannerDebug('MobileDashboard.sync', 'scheduleServerSync 스킵 — 45s 스로틀');
                return;
            }
            lastHomeSyncAtRef.current = now;
            logBannerDebug('MobileDashboard.sync', 'scheduleServerSync → syncMobileBannersFromServer', {
                delayMs,
                visibility,
            });
            void syncMobileBannersFromServer().finally(() => {
                loadBannersFromRepo('after-sync');
            });
            /** 홈 진입 때마다 page force sync 제거 — 메뉴 스트립이 자체 sync, 중복 발열 */
            void import('../../../services/repositories/pageBannerRepo')
              .then(({ syncPageBannersFromServer }) => syncPageBannersFromServer())
              .catch(() => {});
        }, Math.max(0, delayMs));
    }, [loadBannersFromRepo]);

    /**
     * 단일 효과 — 마운트 + storage/banner-update + visibility + focus 를 한 곳에서 처리.
     * (이전엔 3개 useEffect 가 거의 동시에 sync 를 발사해 응답 race 로 “돌아오면 좌표 변동”
     *  현상이 났음 → 단일 큐로 직렬화)
     */
    useEffect(() => {
        logBannerDebug('MobileDashboard', '마운트 — 홈 배너·동기화 effect 시작', {
            debugEnabled: isBannerDebugEnabled(),
            visibility: document.visibilityState,
            initialTop: getHomeTopBannersForDisplay().length,
            initialBottom: bannerRepo.getByPosition('bottom').length,
        });
        loadBannersFromRepo('mount');
        scheduleServerSync(0);

        const handleBannerUpdate = () => {
            loadBannersFromRepo('banner-update');
        };
        const scheduleLoadFromStorage = () => {
            if (bannerEventsDebounceRef.current != null) window.clearTimeout(bannerEventsDebounceRef.current);
            bannerEventsDebounceRef.current = window.setTimeout(() => {
                bannerEventsDebounceRef.current = null;
                loadBannersFromRepo('storage-event');
            }, 220);
        };
        const handleVisOrFocus = () => {
            if (!adsActiveRef.current) return;
            if (document.visibilityState !== 'visible') return;
            scheduleServerSync(220);
        };

        window.addEventListener('banner-update', handleBannerUpdate);
        window.addEventListener('storage', scheduleLoadFromStorage);
        document.addEventListener('visibilitychange', handleVisOrFocus);
        window.addEventListener('focus', handleVisOrFocus);

        return () => {
            logBannerDebug('MobileDashboard', '언마운트 — 배너 effect cleanup (in-flight sync 유지)');
            window.removeEventListener('banner-update', handleBannerUpdate);
            window.removeEventListener('storage', scheduleLoadFromStorage);
            document.removeEventListener('visibilitychange', handleVisOrFocus);
            window.removeEventListener('focus', handleVisOrFocus);
            if (bannerEventsDebounceRef.current != null) window.clearTimeout(bannerEventsDebounceRef.current);
            bannerEventsDebounceRef.current = null;
            if (syncDebounceRef.current != null) window.clearTimeout(syncDebounceRef.current);
            syncDebounceRef.current = null;
        };
    }, [loadBannersFromRepo, scheduleServerSync]);

    /** 메뉴→홈 복귀 시 캐시 재조회(언마운트 없이) — 첫 장 리셋은 AdBanner 가 하지 않음 */
    useEffect(() => {
        if (!adsActive) return;
        loadBannersFromRepo('ads-active');
    }, [adsActive, loadBannersFromRepo]);

    /** 조건부 렌더링 게이트 — bottomBanners.length > 0 여부 추적 */
    useEffect(() => {
        const showTopAd = topBanners.length > 0;
        const showBottomAd = bottomBanners.length > 0;
        logBannerDebug('MobileDashboard.render', '배너 조건부 렌더링 상태', {
            showTopAd,
            showBottomAd,
            topBannersLength: topBanners.length,
            bottomBannersLength: bottomBanners.length,
            bottomGate: showBottomAd
                ? 'AdBanner 마운트 (bottomBanners.length > 0 = true)'
                : 'placeholder div (bottomBanners.length > 0 = false)',
            bottomDebug: describeMainBannerSlotForDebug('bottom'),
        });
    }, [topBanners, bottomBanners]);

    useEffect(() => {
        const onHwBack = (e: Event) => {
            if (showMenu) {
                toggleMenu(false);
                e.preventDefault();
                return;
            }
            if (showNotice) {
                toggleNotice(false);
                e.preventDefault();
            }
        };
        window.addEventListener('ilkkun-android-back', onHwBack);
        return () => window.removeEventListener('ilkkun-android-back', onHwBack);
    }, [showMenu, showNotice, toggleMenu, toggleNotice]);

    /**
     * 메뉴 셀 테두리는 *주간 가시성* 을 위해 알파를 한 단계 강화 (`/30~40` → `/60~70`).
     * 야간 톤은 그대로 유지되고 주간/햇빛 환경에서 카드 윤곽이 선명히 보임.
     */
    const MENU_ITEMS = [
        { label: '구인', icon: UserPlus, color: 'text-blue-400', border: 'border-blue-500/60', bg: 'bg-blue-500/10' },
        { label: '구직', icon: Search, color: 'text-cyan-400', border: 'border-cyan-500/60', bg: 'bg-cyan-500/10' },
        { label: '일당', icon: Banknote, color: 'text-emerald-400', border: 'border-emerald-500/60', bg: 'bg-emerald-500/10' },
        { label: '아르바이트', icon: Clock, color: 'text-orange-400', border: 'border-orange-500/60', bg: 'bg-orange-500/10' },
        { label: '부동산', icon: Building2, color: 'text-purple-400', border: 'border-purple-500/60', bg: 'bg-purple-500/10' },
        { label: '상품판매', icon: Archive, color: 'text-rose-400', border: 'border-rose-500/60', bg: 'bg-rose-500/10' },
        { label: ERRAND_SUBPAGE_OR_LIST_CONTEXT, icon: UtensilsCrossed, color: 'text-amber-300', border: 'border-amber-400/70', bg: 'bg-amber-500/15' },
        { label: '커뮤니티', icon: MessageCircle, color: 'text-indigo-400', border: 'border-indigo-500/60', bg: 'bg-indigo-500/10' },
        { label: OPERATOR_CHAT_PAGE_TITLE, icon: MessagesSquare, color: 'text-sky-400', border: 'border-sky-500/60', bg: 'bg-sky-500/10' },
        { label: '맛대맛', icon: UtensilsCrossed, color: 'text-teal-300', border: 'border-teal-400/70', bg: 'bg-teal-500/15' },
    ];

    const getIconMotionClass = (_idx: number, _isComing: boolean) => '';

    return (
        <CalmLuxuryLayout plainBackground className="bg-gradient-to-b from-slate-800 via-slate-900 to-[#020617]">
            <MobileAppTopBar
              pageTitle="홈"
              displayLoginName={displayLoginName}
              setCurrentView={setCurrentView}
              onOpenMenu={() => toggleMenu(true)}
              {...MOBILE_MENU_TOPBAR_PROPS}
            />

            {/**
             * 홈 본문 레이아웃 — *3-구역 (top / middle-flex / bottom)* 트랙.
             *
             *  parent: `flex flex-col` (justify-* 없음 — 자연 흐름)
             *      pt-2  (상단바 ↔ 상단광고 약간의 간격)
             *    ├─ 상단광고 (1200×600, 2:1, shrink-0)   ← *최상단* 고정
             *    ├─ 중앙 메뉴 영역 (flex-1, justify-evenly):
             *    │   ↕ 자동 4등분 간격
             *    │   ├─ 메뉴 행 1 (4×1, shrink-0)
             *    │   ↕ 자동 4등분 간격
             *    │   ├─ 메뉴 행 2 (4×1, shrink-0)
             *    │   ↕ 자동 4등분 간격
             *    │   └─ 메뉴 행 3 (4×1, shrink-0)
             *    │   ↕ 자동 4등분 간격
             *    └─ 하단광고 (1200×600, 2:1, shrink-0)   ← *최하단* 고정
             *      pb-[safe-area]  (하단광고 ↔ 시스템 하단 간격, 0.5rem 버퍼 없음)
             *
             *  핵심:
             *  - 상단광고·하단광고는 outer 의 직접 자식이므로 *순서대로* 위/아래에 고정.
             *  - 중앙 영역은 `flex-1` 으로 *상단·하단 광고 사이 모든 세로공간* 흡수,
             *    내부 `justify-evenly` 가 메뉴 3행을 *균등 분배* (4개 간격 동일).
             *  - 모든 자식 `shrink-0` + `aspect-[…]` 비율 → 가로폭만으로 높이 결정 →
             *    배너 sync, 이미지 onload, dvh/--vh 변동 등 후속 reflow 영향 없음.
             *  - 광고 박스 1200×600 (2:1). 업로드도 동일 비율 권장.
             *  - `pb` 는 *순수 안전영역* 만 (Capacitor Android 가 0 으로 보고하는 기기에서
             *    하단광고가 화면 진짜 최하단에 닿도록).
             */}
            <div
              className={`${MOBILE_HOME_BODY_CLASS} bg-gradient-to-b from-slate-800/20 to-black/20`}
              style={MOBILE_HOME_BODY_STYLE}
            >
                {/* 상단광고 — 하단과 동일 프레임(2:1)·cover 채움 */}
                <div className={`w-full shrink-0 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
                    <div className={MOBILE_HOME_AD_FRAME_CLASS} style={MOBILE_HOME_AD_FRAME_STYLE}>
                        {topBanners.length > 0 ? (
                            <AdBanner
                              banners={topBanners}
                              adSlot="top"
                              inflowSource="home_top"
                              bannerDisplayKind="home"
                              imageObjectFit="cover"
                              autoPlay={adsActive}
                              className="absolute inset-0 h-full w-full"
                              debugMountLabel="MobileDashboard.home_top"
                            />
                        ) : (
                            <div className="h-full w-full bg-slate-800" aria-hidden />
                        )}
                    </div>
                </div>

                {/*
                  중앙 메뉴 영역 — *상단광고 ↔ 하단광고 사이 남는 세로공간 전체* 차지.
                    parent: `flex-1 + flex-col + justify-evenly + min-h-0`
                      ├─ 메뉴 행 1                 ↑
                      │   ↕ 남는 공간 4등분 자동 ┐
                      ├─ 메뉴 행 2                ├─ 균등 분배 (justify-evenly)
                      │   ↕ 남는 공간 4등분 자동 ┘
                      └─ 메뉴 행 3                 ↓

                    핵심:
                      - 부모 div 가 `flex-1` 으로 *상단광고·하단광고 사이 모든 세로공간* 흡수.
                      - 자식 (메뉴 3행) 은 `shrink-0` 이라 자기 높이 유지.
                      - `justify-evenly` 가 *행 위/아래 + 행 사이* 4개 간격을 동일 분배 →
                        viewport 가 짧아져도 메뉴는 *균등 간격* 으로 정렬.
                      - 하단광고는 이 div 의 sibling 이라 *별도로 최하단* 에 고정 됨.
                */}
                <div
                  className={MOBILE_HOME_MENU_AREA_CLASS}
                  style={MOBILE_HOME_MENU_AREA_STYLE}
                >
                {[0, 1, 2].map((rowIdx) => (
                    <div key={`menu-row-${rowIdx}`} className={`w-full shrink-0 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
                        <div className="grid w-full max-w-full grid-cols-4 gap-2 sm:gap-2.5">
                            {MENU_ITEMS.slice(rowIdx * 4, rowIdx * 4 + 4).map((item: any, idxInRow) => {
                                /**
                                 * 채팅·심부름·맛대맛 간헐 비활성화 근본 수정:
                                 *   원인 — `auth.isAuthenticated` 가 React state 라
                                 *   401 처리(`ilkkun-auth-session-stale`)·로그인 직후 setState 사이
                                 *   짧은 구간에 false 로 떨어지고, 동시에 localStorage/sessionStorage
                                 *   토큰까지 비워지는 경우(401 stale) `readStoredAuthUser()` 도 null →
                                 *   메뉴 카드가 회색으로 비활성화되어 사용자가 못 누르는 현상이 났음.
                                 *
                                 *   해결 — 메뉴 버튼은 *시각적으로 항상 활성화* 로 두고,
                                 *   클릭 시점에 인증을 검사해 비로그인이면 안내 + 로그인 화면으로 이동.
                                 *   화면 깜빡임/타이밍과 무관하게 메뉴는 항상 클릭 가능합니다.
                                 */
                                const idx = rowIdx * 4 + idxInRow;
                                const requiresAuth =
                                  item.label === '맛대맛' ||
                                  item.label === OPERATOR_CHAT_PAGE_TITLE ||
                                  item.label === OPERATOR_CHAT_PAGE_TITLE_LEGACY ||
                                  isErrandCategoryRow({ category: item.label });
                                const menuLabel = item.label;
                                const handleClick = () => {
                                  if (requiresAuth && !superAdmin) {
                                    const authed =
                                      auth.isAuthenticated || readStoredAuthUser() !== null;
                                    if (!authed) {
                                      showAppAlert('로그인 후 이용해 주세요.');
                                      setCurrentView(AppView.MOBILE_LOGIN);
                                      return;
                                    }
                                  }
                                  onMenuClick(menuLabel);
                                };
                                return (
                                <div
                                    key={idx}
                                    onClick={handleClick}
                                    onTouchStart={() => prefetchViewForMenuLabel(menuLabel)}
                                    onMouseEnter={() => prefetchViewForMenuLabel(menuLabel)}
                                    className={`group flex aspect-[6/5] w-full min-h-0 cursor-pointer flex-col items-center justify-center rounded-2xl border bg-slate-800/55 p-1 shadow-xl transition-colors active:scale-95 ${item.border}`}
                                >
                                    <div className={`relative flex h-8 w-8 items-center justify-center rounded-lg ${item.bg} ${item.color} shadow-inner ${getIconMotionClass(idx, !!item.rotate)}`}>
                                        {isErrandCategoryRow({ category: item.label }) ? (
                                          <ErrandTileGlyph
                                            className="h-6 w-6 select-none drop-shadow-[0_3px_12px_rgba(251,191,36,0.4)]"
                                            size={24}
                                          />
                                        ) : (item as { emoji?: string }).emoji ? (
                                          <span className="text-[22px] leading-none select-none" role="img" aria-label="">
                                            {(item as { emoji?: string }).emoji}
                                          </span>
                                        ) : (
                                          <item.icon size={16} />
                                        )}
                                        {(() => {
                                          const n = homeMenuCounts[item.label] ?? 0;
                                          if (n <= 0) return null;
                                          return (
                                            <span className="absolute -right-1 -top-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black leading-none text-white shadow-md ring-2 ring-slate-900">
                                              {n > 99 ? '99+' : n}
                                            </span>
                                          );
                                        })()}
                                    </div>
                                    <span className="mt-1 text-center text-[9px] font-bold tracking-tighter text-white/80">
                                        {item.label}
                                    </span>
                                </div>
                            ); })}
                        </div>
                    </div>
                ))}
                </div>

                {/* 하단광고 — 상단과 동일 프레임(2:1)·cover 채움 */}
                <div className={`w-full shrink-0 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
                    <div className={MOBILE_HOME_AD_FRAME_CLASS} style={MOBILE_HOME_AD_FRAME_STYLE}>
                        {bottomBanners.length > 0 ? (
                            <AdBanner
                              banners={bottomBanners}
                              adSlot="bottom"
                              inflowSource="home_bottom"
                              bannerDisplayKind="home"
                              imageObjectFit="cover"
                              autoPlay={adsActive}
                              className="absolute inset-0 h-full w-full"
                              debugMountLabel="MobileDashboard.home_bottom"
                            />
                        ) : (
                            <div
                              className="h-full w-full bg-slate-800"
                              aria-hidden
                              data-banner-placeholder="home_bottom"
                              data-banner-debug-reason="bottomBanners.length is 0"
                            />
                        )}
                    </div>
                </div>
            </div>
            
        </CalmLuxuryLayout>
    );
};

export default MobileDashboard;
