import { DAILY_HEADER_CONTAINER, DAILY_HEADER_THEME } from './theme/dailyPageTheme';
import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import CalmLuxuryLayout from '../mobile/layout/CalmLuxuryLayout';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import PageNoticeBanner from '../mobile/common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../mobile/common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../services/pageAds/pageAdSlotMap';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import { UserRole } from '../../types';
import DailyContainer from './DailyContainer';
import DailyTabBar from './DailyTabBar';
import DailyDetailTitleBar from './ui/DailyDetailTitleBar';
import { useDailyTabSwipe } from './useDailyTabSwipe';
import { dailyTabIndex } from './dailyTabNav';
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
import { listDailyTradeRoomsForUser } from '../../services/daily/dailyChatStore';
import { DailyPageProvider, useDailyPageContext } from './context/DailyPageContext';

const DailyMatchTab = lazy(() => import('./DailyMatchTab'));
const DailyChatTab = lazy(() => import('./DailyChatTab'));

export interface DailyPageMainProps {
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

function DailyPageMainBody(props: DailyPageMainProps) {
  const {
    userName,
    userRole,
    authUserId,
    onMenuClick,
    setCurrentView,
    toggleMenu,
  } = props;

  const {
    dailyTab,
    setGuinTab,
    detailOpen,
    setDetailOpen,
    matchDetailOpen,
    closeMatchDetail,
    matchDetailPageTitle,
    matchTabRefresh,
    onDailyMatchConfirmed,
  } = useDailyPageContext();

  const title = '일당';
  const chatPageEnabled = useMenuChatPageEnabled({ pageTitle: title, authUserId, userName });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: dailyTab,
    setActiveTab: setGuinTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });
  const handleGuinTabChange = useCallback(
    (tab: typeof dailyTab) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setGuinTab(next);
    },
    [chatPageEnabled, setGuinTab],
  );
  useMenuChatTabFromPush('일당', () => {
    if (chatPageEnabled) setGuinTab('chat');
  });
  const { onTouchStart, onTouchEnd } = useDailyTabSwipe({
    activeTab: dailyTab,
    onChange: handleGuinTabChange,
    enabled: !detailOpen && !matchDetailOpen,
  });
  const tabSlide = useTabSlideTransition(dailyTabIndex(dailyTab));
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listDailyTradeRoomsForUser,
    authUserId,
    '일당',
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar =
    matchDetailOpen || (dailyTab === 'chat' && chatConversationOpen);

  const headerShellClassName: string =
    props.headerShellClassName ?? DAILY_HEADER_CONTAINER ?? '';
  const headerTitleClassName: string = props.headerTitleClassName ?? DAILY_HEADER_THEME?.title ?? '';
  const headerUserClassName: string = props.headerUserClassName ?? DAILY_HEADER_THEME?.user ?? '';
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
            <DailyTabBar
              activeTab={dailyTab}
              onChange={handleGuinTabChange}
              chatBadge={chatUnread}
              chatTabEnabled={chatPageEnabled}
            />
          ) : null}
          {!hideMenuTabBar && dailyTab === 'list' ? (
            <PageUnderNoticeAdStrip
              pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined}
            />
          ) : null}
          {matchDetailOpen && matchDetailPageTitle ? (
            <DailyDetailTitleBar title={matchDetailPageTitle} onBack={closeMatchDetail} />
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
        {!detailOpen && dailyTab === 'list' ? <PageNoticeBanner pageTitle={title} /> : null}
        {dailyTab === 'list' ? (
          <div className={detailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : tabPanelClass}>
            <DailyContainer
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
              onDailyTabChange={handleGuinTabChange}
              onDailyMatchConfirmed={onDailyMatchConfirmed}
            />
          </div>
        ) : null}

        {dailyTab === 'match' ? (
          <div className={matchDetailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : matchTabPanelClass}>
            <Suspense fallback={null}>
              <DailyMatchTab
                userName={userName}
                userRole={userRole ?? null}
                authUserId={authUserId}
                active
                refreshToken={matchTabRefresh}
              />
            </Suspense>
          </div>
        ) : null}

        {dailyTab === 'chat' ? (
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG}`}>
            <Suspense fallback={null}>
              <DailyChatTab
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

export default function DailyPageMain(props: DailyPageMainProps) {
  useEffect(() => {
    void import('../../styles/daily.css');
    void import('../../styles/recruit-shared.css');
  }, []);

  return (
    <DailyPageProvider
      userName={props.userName}
      authUserId={props.authUserId}
      userRole={props.userRole}
    >
      <DailyPageMainBody {...props} />
    </DailyPageProvider>
  );
}
