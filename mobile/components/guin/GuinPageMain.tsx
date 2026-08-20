import { GUIN_HEADER_CONTAINER, GUIN_HEADER_THEME } from './theme/guinPageTheme';
import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import CalmLuxuryLayout from '../mobile/layout/CalmLuxuryLayout';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import PageNoticeBanner from '../mobile/common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../mobile/common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../services/pageAds/pageAdSlotMap';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import { UserRole } from '../../types';
import GuinContainer from './GuinContainer';
import GuinTabBar from './GuinTabBar';
import GuinDetailTitleBar from './ui/GuinDetailTitleBar';
import { useGuinTabSwipe } from './useGuinTabSwipe';
import { guinTabIndex } from './guinTabNav';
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
import { listGuinTradeRoomsForUser } from '../../services/guin/guinChatStore';
import { subscribeGuinMhSync } from '../../services/guin/guinMhSync';
import {
  consumeGuinPendingMatchTab,
  isGuinMatchConfirmSync,
} from '../../services/guin/guinMhSyncEvents';
import { playGuinMatchLookingMp3AfterUiCommit } from '../../services/guin/guinMatchSound';
import { GuinPageProvider, useGuinPageContext } from './context/GuinPageContext';

const GuinMatchTab = lazy(() => import('./GuinMatchTab'));
const GuinChatTab = lazy(() => import('./GuinChatTab'));

export interface GuinPageMainProps {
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

function GuinPageMainBody(props: GuinPageMainProps) {
  const {
    userName,
    userRole,
    authUserId,
    onMenuClick,
    setCurrentView,
    toggleMenu,
  } = props;

  const {
    guinTab,
    setGuinTab,
    detailOpen,
    setDetailOpen,
    matchDetailOpen,
    closeMatchDetail,
    matchDetailPageTitle,
    matchTabRefresh,
    onRecruitMatchConfirmed,
  } = useGuinPageContext();

  const title = '\uad6c\uc778';
  const chatPageEnabled = useMenuChatPageEnabled({ pageTitle: title, authUserId, userName });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: guinTab,
    setActiveTab: setGuinTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });
  const handleGuinTabChange = useCallback(
    (tab: typeof guinTab) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setGuinTab(next);
    },
    [chatPageEnabled, setGuinTab],
  );
  const switchToChatTabFromPush = useCallback(() => {
    if (chatPageEnabled) setGuinTab('chat');
  }, [chatPageEnabled, setGuinTab]);
  useMenuChatTabFromPush('구인', switchToChatTabFromPush);
  useEffect(() => {
    return subscribeGuinMhSync((detail) => {
      if (!isGuinMatchConfirmSync(detail)) return;
      if (!detail?.matchHistory && !detail?.ownerMatchHistory) return;
      consumeGuinPendingMatchTab();
      setGuinTab('match');
      playGuinMatchLookingMp3AfterUiCommit();
    });
  }, [setGuinTab]);
  const { onTouchStart, onTouchEnd } = useGuinTabSwipe({
    activeTab: guinTab,
    onChange: handleGuinTabChange,
    enabled: !detailOpen && !matchDetailOpen,
  });
  const tabSlide = useTabSlideTransition(guinTabIndex(guinTab));
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listGuinTradeRoomsForUser,
    authUserId,
    '구인',
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar =
    matchDetailOpen || (guinTab === 'chat' && chatConversationOpen);

  const headerShellClassName: string =
    props.headerShellClassName ?? GUIN_HEADER_CONTAINER ?? '';
  const headerTitleClassName: string = props.headerTitleClassName ?? GUIN_HEADER_THEME?.title ?? '';
  const headerUserClassName: string = props.headerUserClassName ?? GUIN_HEADER_THEME?.user ?? '';
  const displayLoginName: string =
    props.displayLoginName ??
    (String(userName || '')
      .replace(/\(\ud14c\uc2a4\ud2b8\)/g, '')
      .replace(/\uac1c\uc778\ud68c\uc6d0|\uae30\uc5c5\ud68c\uc6d0/g, '')
      .trim() ||
      '\uc774\uc6a9\uc790');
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
            <GuinTabBar
              activeTab={guinTab}
              onChange={handleGuinTabChange}
              chatBadge={chatUnread}
              chatTabEnabled={chatPageEnabled}
            />
          ) : null}
          {!hideMenuTabBar && guinTab === 'list' ? (
            <PageUnderNoticeAdStrip
              pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined}
            />
          ) : null}
          {matchDetailOpen && matchDetailPageTitle ? (
            <GuinDetailTitleBar title={matchDetailPageTitle} onBack={closeMatchDetail} />
          ) : null}
        </div>
      ) : null}

      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden touch-pan-y"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-x-hidden touch-pan-y [-webkit-overflow-scrolling:touch] ${
            detailOpen || matchDetailOpen
              ? 'overflow-hidden overscroll-none'
              : `overflow-y-auto overscroll-none ${tabSlide.className}`
          }`}
        >
        {!detailOpen && guinTab === 'list' ? <PageNoticeBanner pageTitle={title} /> : null}
        <div className={guinTab === 'list' ? (detailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : tabPanelClass) : 'hidden'}>
            <GuinContainer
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
              onGuinTabChange={handleGuinTabChange}
              onRecruitMatchConfirmed={onRecruitMatchConfirmed}
            />
        </div>

        <div className={guinTab === 'match' ? (matchDetailOpen ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : matchTabPanelClass) : 'hidden'}>
            <Suspense fallback={null}>
              <GuinMatchTab
                userName={userName}
                userRole={userRole ?? null}
                authUserId={authUserId}
                active
                refreshToken={matchTabRefresh}
              />
            </Suspense>
        </div>

        {guinTab === 'chat' ? (
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG}`}>
            <Suspense fallback={null}>
              <GuinChatTab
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

export default function GuinPageMain(props: GuinPageMainProps) {
  useEffect(() => {
    void import('../../styles/guin.css');
    void import('../../styles/recruit-shared.css');
  }, []);

  return (
    <GuinPageProvider
      userName={props.userName}
      authUserId={props.authUserId}
      userRole={props.userRole}
      initialTab={consumeGuinPendingMatchTab() ? 'match' : 'list'}
    >
      <GuinPageMainBody {...props} />
    </GuinPageProvider>
  );
}
