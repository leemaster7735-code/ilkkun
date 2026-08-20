import { GUJIK_HEADER_CONTAINER, GUJIK_HEADER_THEME } from './theme/gujikPageTheme';
import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import CalmLuxuryLayout from '../mobile/layout/CalmLuxuryLayout';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import PageNoticeBanner from '../mobile/common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../mobile/common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../services/pageAds/pageAdSlotMap';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import { UserRole } from '../../types';
import GujikContainer from './GujikContainer';
import GujikTabBar from './GujikTabBar';
import GujikDetailTitleBar from './ui/GujikDetailTitleBar';
import { useGujikTabSwipe } from './useGujikTabSwipe';
import { gujikTabIndex } from './gujikTabNav';
import { useTabSlideTransition } from '../mobile/common/useTabSlideTransition';
import { MOBILE_LIST_PAGE_TAB_PANEL } from '../mobile/common/mobileListingCardShell';
import { MOBILE_CHAT_PAGE_BG } from '../mobile/common/kakaoChatRoomListUi';
import { useMenuChatTabFromPush } from '../../hooks/useMenuChatTabFromPush';
import { useMenuChatConversationOpen } from '../../hooks/useMenuChatConversationOpen';
import { useMenuChatUnread } from '../../hooks/useMenuChatUnread';
import {
  guardMenuChatTabChange,
  useMenuChatPageEnabled,
  useMenuChatPageTabGuard,
} from '../../hooks/useMenuChatPageEnabled';
import { listGujikTradeRoomsForUser } from '../../services/gujik/gujikChatStore';
import { GujikPageProvider, useGujikPageContext } from './context/GujikPageContext';

const GujikMatchTab = lazy(() => import('./GujikMatchTab'));
const GujikChatTab = lazy(() => import('./GujikChatTab'));

export interface GujikPageMainProps {
  userName?: string;
  userRole?: UserRole | null;
  authUserId?: string;
  onMenuClick?: (menu: string) => void;
  setCurrentView?: (view: unknown) => void;
  toggleMenu?: (open: boolean) => void;
  headerShellClassName?: string;
  headerTitleClassName?: string;
  headerUserClassName?: string;
  displayLoginName?: string;
  scrollFilterAndListUnified?: boolean;
}

function GujikPageMainBody(props: GujikPageMainProps) {
  const {
    userName,
    userRole,
    authUserId,
    onMenuClick,
    setCurrentView,
    toggleMenu,
  } = props;

  const {
    gujikTab,
    setGuinTab,
    detailOpen,
    setDetailOpen,
    matchDetailOpen,
    closeMatchDetail,
    matchDetailPageTitle,
    matchTabRefresh,
    onGujikMatchConfirmed,
  } = useGujikPageContext();

  const title = '구직';
  const chatPageEnabled = useMenuChatPageEnabled({ pageTitle: title, authUserId, userName });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: gujikTab,
    setActiveTab: setGuinTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });
  const handleGuinTabChange = useCallback(
    (tab: typeof gujikTab) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setGuinTab(next);
    },
    [chatPageEnabled, setGuinTab],
  );
  useMenuChatTabFromPush('구직', () => {
    if (chatPageEnabled) setGuinTab('chat');
  });
  const { onTouchStart, onTouchEnd } = useGujikTabSwipe({
    activeTab: gujikTab,
    onChange: handleGuinTabChange,
    enabled: !detailOpen && !matchDetailOpen,
  });
  const tabSlide = useTabSlideTransition(gujikTabIndex(gujikTab));
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listGujikTradeRoomsForUser,
    authUserId,
    '구직',
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar =
    matchDetailOpen || (gujikTab === 'chat' && chatConversationOpen);

  const headerShellClassName: string =
    props.headerShellClassName ?? GUJIK_HEADER_CONTAINER ?? '';
  const headerTitleClassName: string = props.headerTitleClassName ?? GUJIK_HEADER_THEME?.title ?? '';
  const headerUserClassName: string = props.headerUserClassName ?? GUJIK_HEADER_THEME?.user ?? '';
  const displayLoginName: string =
    props.displayLoginName ??
    (String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim() ||
      '이용자');
  const scrollFilterAndListUnified: boolean = props.scrollFilterAndListUnified ?? true;

  const tabPanelClass =
    scrollFilterAndListUnified
      ? MOBILE_LIST_PAGE_TAB_PANEL
      : 'relative flex min-h-0 flex-1 flex-col overflow-hidden';
  const matchTabPanelClass = 'flex min-h-0 flex-1 flex-col pt-1 pb-24';

  return (
    <CalmLuxuryLayout
      plainBackground={safeCapacitorIsNativeAppShell()}
      className="flex min-h-0 flex-col bg-[#020617]"
    >
      <MobileAppTopBar
        pageTitle={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu?.(true)}
        stickyHeader={!scrollFilterAndListUnified}
        className={`z-[60] shrink-0 ${headerShellClassName}`}
        titleClassName={headerTitleClassName}
        userClassName={headerUserClassName}
        hidePageTitleBar
      />

      {!detailOpen ? (
        <div className="shrink-0">
          {!hideMenuTabBar ? (
            <GujikTabBar
              activeTab={gujikTab}
              onChange={handleGuinTabChange}
              chatBadge={chatUnread}
              chatTabEnabled={chatPageEnabled}
            />
          ) : null}
          {!hideMenuTabBar && gujikTab === 'list' ? (
            <PageUnderNoticeAdStrip
              pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined}
            />
          ) : null}
          {matchDetailOpen && matchDetailPageTitle ? (
            <GujikDetailTitleBar title={matchDetailPageTitle} onBack={closeMatchDetail} />
          ) : null}
        </div>
      ) : null}

      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden touch-pan-y"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          key={tabSlide.slideKey}
          className={`flex min-h-0 flex-1 flex-col overflow-x-hidden touch-pan-y [-webkit-overflow-scrolling:touch] ${
            detailOpen || matchDetailOpen
              ? 'overflow-hidden overscroll-none'
              : `overflow-y-auto overscroll-none ${tabSlide.className}`
          }`}
        >
        {!detailOpen && gujikTab === 'list' ? <PageNoticeBanner pageTitle={title} /> : null}
        {gujikTab === 'list' ? (
          <div className={detailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : tabPanelClass}>
            <GujikContainer
              userName={userName ?? ''}
              userRole={userRole ?? null}
              authUserId={authUserId}
              displayLoginName={displayLoginName}
              onMenuClick={onMenuClick}
              setCurrentView={setCurrentView!}
              onOpenMenu={() => toggleMenu?.(true)}
              headerShellClassName={headerShellClassName}
              headerTitleClassName={headerTitleClassName}
              headerUserClassName={headerUserClassName}
              stickyDetailTopBar={!scrollFilterAndListUnified}
              pageActive={!detailOpen}
              detailLayoutMode="belowAppTopBar"
              onDetailOpenChange={setDetailOpen}
              onGujikTabChange={handleGuinTabChange}
              onGujikMatchConfirmed={onGujikMatchConfirmed}
            />
          </div>
        ) : null}

        {gujikTab === 'match' ? (
          <div className={matchDetailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : matchTabPanelClass}>
            <Suspense fallback={null}>
              <GujikMatchTab
                userName={userName}
                userRole={userRole ?? null}
                authUserId={authUserId}
                active
                refreshToken={matchTabRefresh}
              />
            </Suspense>
          </div>
        ) : null}

        {gujikTab === 'chat' ? (
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG}`}>
            <Suspense fallback={null}>
              <GujikChatTab
                userName={userName}
                userRole={userRole ?? null}
                authUserId={authUserId}
                active
                onConversationOpenChange={onConversationOpenChange}
              />
            </Suspense>
          </div>
        ) : null}
        </div>
      </div>
    </CalmLuxuryLayout>
  );
}

export default function GujikPageMain(props: GujikPageMainProps) {
  useEffect(() => {
    void import('../../styles/gujik.css');
    void import('../../styles/recruit-shared.css');
  }, []);

  return (
    <GujikPageProvider
      userName={props.userName}
      authUserId={props.authUserId}
      userRole={props.userRole}
    >
      <GujikPageMainBody {...props} />
    </GujikPageProvider>
  );
}
