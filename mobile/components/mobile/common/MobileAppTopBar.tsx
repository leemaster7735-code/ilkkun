import React, { memo } from 'react';
import { Menu } from 'lucide-react';
import { AppView } from '../../../types';
import Logo from './Logo';
import BrandLogo from '../../common/BrandLogo';
import MobilePageTitleBar from './MobilePageTitleBar';
import {
  MOBILE_APP_TOPBAR_BRAND_CLUSTER,
  MOBILE_APP_TOPBAR_HEADER_DEFAULT_BG,
  MOBILE_APP_TOPBAR_HEADER_ROW,
  MOBILE_APP_TOPBAR_LOGIN_NAME_CLASS,
  MOBILE_APP_TOPBAR_MENU_ICON_SIZE,
} from '../constants/mobileTopBarLayout';
import { sanitizeDisplayLoginName } from '../../../services/auth/loggedOutNavigation';

export interface MobileAppTopBarProps {
  pageTitle: string;
  pageSubtitle?: string;
  displayLoginName: string;
  setCurrentView: (view: AppView) => void;
  onOpenMenu: () => void;
  /** false면 스크롤과 함께 이동(구인 등 통합 스크롤 레이아웃) */
  stickyHeader?: boolean;
  /** 상단 바 전체 (높이·배경·sticky 등) */
  className?: string;
  /** 1행 헤더 배경·테두리 (채팅 탭 등 메뉴별 구분) */
  headerBarClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  userClassName?: string;
  logoClassName?: string;
  /** 로켓 앞에 배치 (뒤로가기 등) */
  leading?: React.ReactNode;
  /** true면 로켓·워드마크 로고 숨김 (예: 커뮤니티 글 작성 화면) */
  hideBranding?: boolean;
  /** true면 우측 로그인명·메뉴(햄버거) 숨김 */
  hideTrailingActions?: boolean;
  menuButtonClassName?: string;
  menuIconSize?: number;
  /** 헤더 바로 아래의 풀폭 제목바를 끄고 싶을 때 (기본: pageTitle 있으면 자동 표시) */
  hidePageTitleBar?: boolean;
  /** 풀폭 제목바에서만 사용할 다른 제목(헤더 텍스트와 분리하고 싶을 때) */
  pageTitleBarTitle?: string;
  /** 풀폭 제목바 우측 보조 슬롯 (선택) */
  pageTitleBarTrailing?: React.ReactNode;
  /** 상단 로켓 아이콘 톤 (기본 login — 다크 헤더용) */
  logoVariant?: 'dark' | 'light' | 'emblem' | 'login';
  /** 「일꾼」 워드마크 variant (lightTopBar = 밝은 배경) */
  brandLogoVariant?: 'login' | 'header' | 'sidebar' | 'mark' | 'pcAdmin' | 'lightTopBar';
  /** 로고 버튼 포커스 링 (밝은 헤더용) */
  logoFocusRingClassName?: string;
}

/**
 * 앱 공통 상단:
 *   1행 — [선행] (옵션) 로켓 | 일꾼 워드마크 | 페이지 제목 | … | 로그인명 | 메뉴
 *   2행 — 풀폭 제목바(중앙 제목, 메뉴별 톤). pageTitle 있으면 자동 표시.
 */
const MobileAppTopBar: React.FC<MobileAppTopBarProps> = ({
  pageTitle,
  pageSubtitle,
  displayLoginName,
  setCurrentView,
  onOpenMenu,
  stickyHeader = true,
  className = '',
  headerBarClassName = '',
  /** 헤더 1행 안 제목 텍스트는 더 이상 출력하지 않음 (풀폭 제목바로 통일). prop은 호환을 위해 받기만 함. */
  titleClassName: _titleClassName = 'text-white/92',
  subtitleClassName = 'text-white/35',
  userClassName = 'text-cyan-400',
  logoClassName = 'shrink-0',
  leading,
  hideBranding = false,
  hideTrailingActions = false,
  menuButtonClassName = 'shrink-0 rounded-full p-2 text-white/50 transition-colors hover:bg-white/10 hover:text-white/80',
  menuIconSize = MOBILE_APP_TOPBAR_MENU_ICON_SIZE,
  hidePageTitleBar = false,
  pageTitleBarTitle,
  pageTitleBarTrailing,
  logoVariant = 'login',
  brandLogoVariant = 'pcAdmin',
  logoFocusRingClassName = 'focus-visible:ring-white/30',
}) => {
  const sub = pageSubtitle?.trim() ?? '';
  const tit = pageTitle?.trim() ?? '';
  /**
   * 헤더 1행 내부의 작은 페이지명 텍스트는 출력하지 않습니다.
   * (페이지명은 헤더 바로 아래의 풀폭 제목바에서만 출력 — 중복 제거).
   */
  const showHeading = sub.length > 0;
  const positionShell = stickyHeader ? 'sticky top-0' : 'relative';
  /** 외곽 wrapper — sticky·z·배경/외곽 className 모두 적용. 헤더와 제목바가 함께 sticky 로 따라감 */
  const wrapperShell = `${positionShell} z-30 box-border w-full shrink-0`;
  /** 1행 헤더 — 구인 페이지와 동일 높이·로고 기준 */
  const headerInner = [
    MOBILE_APP_TOPBAR_HEADER_ROW,
    headerBarClassName || MOBILE_APP_TOPBAR_HEADER_DEFAULT_BG,
  ].join(' ');

  const titleBarTitle = (pageTitleBarTitle ?? tit).trim();
  const showTitleBar = !hidePageTitleBar && titleBarTitle.length > 0;
  const headerLoginName = sanitizeDisplayLoginName(displayLoginName);

  return (
    <div className={['mobile-app-topbar', wrapperShell, className].filter(Boolean).join(' ')}>
      <header className={headerInner}>
        <div className={MOBILE_APP_TOPBAR_BRAND_CLUSTER} data-ilkkun-topbar-brand-cluster>
          {leading}
          {!hideBranding && (
            <>
              <button
                type="button"
                className={`isolate shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 ${logoFocusRingClassName}`}
                onClick={() => setCurrentView(AppView.MOBILE_DASHBOARD)}
                aria-label="홈으로"
              >
                <Logo size="sm" variant={logoVariant} className={logoClassName} />
              </button>
              <BrandLogo variant={brandLogoVariant} className="shrink-0" />
            </>
          )}
          {showHeading ? (
            <>
              <div className="h-3 w-px shrink-0 self-center bg-white/20" aria-hidden />
              <div className="min-w-0 flex flex-1 flex-col gap-0.5">
                <span
                  className={`truncate text-[10px] font-medium uppercase tracking-[0.18em] ${subtitleClassName}`}
                >
                  {pageSubtitle}
                </span>
              </div>
            </>
          ) : (
            <div className="min-w-0 flex-1" aria-hidden />
          )}
        </div>
        {!hideTrailingActions ? (
          <div 
            className="flex shrink-0 items-center gap-2 cursor-pointer" 
            onClick={onOpenMenu}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if(e.key==='Enter'||e.key===' ') onOpenMenu(); }}
          >
            <span
              className={`${MOBILE_APP_TOPBAR_LOGIN_NAME_CLASS} ${userClassName}`}
              style={{ fontSize: '11px', fontWeight: 500, lineHeight: 1.25 }}
              title={headerLoginName}
            >
              {headerLoginName}
            </span>
            <button type="button" className={menuButtonClassName} aria-label="메뉴">
              <Menu size={menuIconSize} strokeWidth={1.75} />
            </button>
          </div>
        ) : null}
      </header>

      {showTitleBar ? (
        <MobilePageTitleBar pageTitle={titleBarTitle} trailing={pageTitleBarTrailing} />
      ) : null}
    </div>
  );
};

export default memo(MobileAppTopBar);
