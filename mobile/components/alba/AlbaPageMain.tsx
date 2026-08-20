import { ALBA_HEADER_CONTAINER, ALBA_HEADER_THEME } from './theme/albaPageTheme';
import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import CalmLuxuryLayout from '../mobile/layout/CalmLuxuryLayout';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import PageNoticeBanner from '../mobile/common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../mobile/common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../services/pageAds/pageAdSlotMap';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import { UserRole } from '../../types';
import AlbaContainer from './AlbaContainer';
import AlbaTabBar from './AlbaTabBar';
import AlbaDetailTitleBar from './ui/AlbaDetailTitleBar';
import { useAlbaTabSwipe } from './useAlbaTabSwipe';
import { albaTabIndex } from './albaTabNav';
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
import { listAlbaTradeRoomsForUser } from '../../services/alba/albaChatStore';
import { AlbaPageProvider, useAlbaPageContext } from './context/AlbaPageContext';

const AlbaMatchTab = lazy(() => import('./AlbaMatchTab'));
const AlbaChatTab = lazy(() => import('./AlbaChatTab'));

export interface AlbaPageMainProps {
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

function AlbaPageMainBody(props: AlbaPageMainProps) {
  const {
    userName,
    userRole,
    authUserId,
    onMenuClick,
    setCurrentView,
    toggleMenu,
  } = props;

  const {
    albaTab,
    setGuinTab,
    detailOpen,
    setDetailOpen,
    matchDetailOpen,
    closeMatchDetail,
    matchDetailPageTitle,
    matchTabRefresh,
    onAlbaMatchConfirmed,
  } = useAlbaPageContext();

  const title = '아르바이트';
  const chatPageEnabled = useMenuChatPageEnabled({ pageTitle: title, authUserId, userName });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: albaTab,
    setActiveTab: setGuinTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });
  const handleGuinTabChange = useCallback(
    (tab: typeof albaTab) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setGuinTab(next);
    },
    [chatPageEnabled, setGuinTab],
  );
  useMenuChatTabFromPush('아르바이트', () => {
    if (chatPageEnabled) setGuinTab('chat');
  });
  const { onTouchStart, onTouchEnd } = useAlbaTabSwipe({
    activeTab: albaTab,
    onChange: handleGuinTabChange,
    enabled: !detailOpen && !matchDetailOpen,
  });
  const tabSlide = useTabSlideTransition(albaTabIndex(albaTab));
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listAlbaTradeRoomsForUser,
    authUserId,
    '아르바이트',
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar =
    matchDetailOpen || (albaTab === 'chat' && chatConversationOpen);

  const headerShellClassName: string =
    props.headerShellClassName ?? ALBA_HEADER_CONTAINER ?? '';
  const headerTitleClassName: string = props.headerTitleClassName ?? ALBA_HEADER_THEME?.title ?? '';
  const headerUserClassName: string = props.headerUserClassName ?? ALBA_HEADER_THEME?.user ?? '';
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
            <AlbaTabBar
              activeTab={albaTab}
              onChange={handleGuinTabChange}
              chatBadge={chatUnread}
              chatTabEnabled={chatPageEnabled}
            />
          ) : null}
          {!hideMenuTabBar && albaTab === 'list' ? (
            <PageUnderNoticeAdStrip
              pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined}
            />
          ) : null}
          {matchDetailOpen && matchDetailPageTitle ? (
            <AlbaDetailTitleBar title={matchDetailPageTitle} onBack={closeMatchDetail} />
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
        {!detailOpen && albaTab === 'list' ? <PageNoticeBanner pageTitle={title} /> : null}
        {albaTab === 'list' ? (
          <div className={detailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : tabPanelClass}>
            <AlbaContainer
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
              onAlbaTabChange={handleGuinTabChange}
              onAlbaMatchConfirmed={onAlbaMatchConfirmed}
            />
          </div>
        ) : null}

        {albaTab === 'match' ? (
          <div className={matchDetailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : matchTabPanelClass}>
            <Suspense fallback={null}>
              <AlbaMatchTab
                userName={userName}
                userRole={userRole ?? null}
                authUserId={authUserId}
                active
                refreshToken={matchTabRefresh}
              />
            </Suspense>
          </div>
        ) : null}

        {albaTab === 'chat' ? (
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG}`}>
            <Suspense fallback={null}>
              <AlbaChatTab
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

export default function AlbaPageMain(props: AlbaPageMainProps) {
  useEffect(() => {
    void import('../../styles/alba.css');
    void import('../../styles/recruit-shared.css');
  }, []);

  return (
    <AlbaPageProvider
      userName={props.userName}
      authUserId={props.authUserId}
      userRole={props.userRole}
    >
      <AlbaPageMainBody {...props} />
    </AlbaPageProvider>
  );
}
