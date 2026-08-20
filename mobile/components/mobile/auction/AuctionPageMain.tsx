/**
 * AuctionPageMain.tsx
 * ??/????/?? ????? ????????.
 */
import React, { useState, useEffect, Suspense, lazy, useCallback, useMemo } from 'react';

const ProductAuctionDetailModal = lazy(() => import('../modals/ProductAuctionDetailModal'));

import { isClosureAuctionSubPageTitle } from '../../../utils/closureAuctionPage';
import {
  auctionRepo,
  peekAuctionListForInstantUI,
} from '../../../services/auction/auctionRepoAccess';
import { filterOutDeletedJobs } from '../../../services/auction/auctionDeletedJobs';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileAppTopBar from '../common/MobileAppTopBar';
import MenuThreeTabBar from '../common/MenuThreeTabBar';
import AuctionMatchTab from './AuctionMatchTab';
import AuctionChatTab from './AuctionChatTab';
import { getMenuThreeTabDefs } from '../common/menuThreeTabPresets';
import type { MenuThreeTabId } from '../common/menuThreeTabNav';
import { useTabSlideTransition } from '../common/useTabSlideTransition';
import { MOBILE_CHAT_PAGE_BG } from '../common/kakaoChatRoomListUi';
import { useMenuChatTabFromPush } from '../../../hooks/useMenuChatTabFromPush';
import { useMenuChatConversationOpen } from '../../../hooks/useMenuChatConversationOpen';
import { useMenuChatUnread } from '../../../hooks/useMenuChatUnread';
import {
  guardMenuChatTabChange,
  useMenuChatPageEnabled,
  useMenuChatPageTabGuard,
} from '../../../hooks/useMenuChatPageEnabled';
import { listAuctionTradeRoomsForUser } from '../../../services/auction/auctionChatStore';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';
import { Plus } from 'lucide-react';
import DraggableFixedButton from '../common/DraggableFixedButton';
import PageNoticeBanner from '../common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../../services/pageAds/pageAdSlotMap';
import { KOREA_ADDRESS_DATA } from '../../../services/mock/addressData';
import { getPageAccentClasses } from '../../../utils/pageTheme';
import {
  AUCTION_HEADER_CONTAINER,
  AUCTION_HEADER_THEME,
} from './theme/auctionPageTheme';
import LegacyProductAuctionListingCard from './ui/LegacyProductAuctionListingCard';
import ListPageAddressFilterRow from '../common/ListPageAddressFilterRow';
import { useAuctionJobsLiveSync } from '../../../services/auction/auctionJobsLiveSync';
import { isMyListingRow } from '../../../services/menuIsolation/menuHomeBadgeListing';
import {
  MOBILE_LISTING_LIST_STACK,
  MOBILE_LIST_PAGE_FILTER_INNER,
  MOBILE_LIST_PAGE_LIST_AREA,
  MOBILE_LIST_PAGE_TAB_PANEL,
} from '../common/mobileListingCardShell';
const AuctionRegisterModal = lazy(() => import('./AuctionRegisterModal'));

export interface AuctionPageMainProps {
  [key: string]: any;
}

export default function AuctionPageMain(props: AuctionPageMainProps) {
  const { title, userName, userRole, authUserId, onMenuClick, setCurrentView, toggleMenu } = props;

  useEffect(() => {
    void import('../../../styles/auction.css');
  }, []);

  const isAuction = isClosureAuctionSubPageTitle(title);

  // ??React Hooks Rule: ???? ?? Early Return?? ??????????? ?????
  const displayLoginName = useMemo(() => {
    const cleaned = String(userName || '')
      .replace(/\(\ud14c\uc2a4\ud2b8\)/g, '')
      .replace(/\uac1c\uc778\ud68c\uc6d0|\uae30\uc5c5\ud68c\uc6d0/g, '')
      .trim();
    return cleaned || '\uC774\uC6A9\uC790';
  }, [userName]);

  const pageAccent = getPageAccentClasses(title);

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailItem, setDetailItem] = useState<any | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [editInitialData, setEditInitialData] = useState<any | null>(null);
  const [menuTab, setMenuTab] = useState<MenuThreeTabId>('list');
  const chatPageEnabled = useMenuChatPageEnabled({ pageTitle: title, authUserId, userName });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: menuTab,
    setActiveTab: setMenuTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });
  const handleMenuTabChange = useCallback(
    (tab: MenuThreeTabId) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setMenuTab(next);
    },
    [chatPageEnabled],
  );
  useMenuChatTabFromPush('\uC0C1\uD488\uACBD\uB300', () => {
    if (chatPageEnabled) setMenuTab('chat');
  });
  const tabSlide = useTabSlideTransition(
    Math.max(0, ['list', 'match', 'chat'].indexOf(String(menuTab))),
  );
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listAuctionTradeRoomsForUser,
    authUserId,
    title,
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar = menuTab === 'chat' && chatConversationOpen;

  // ???? ?????? ??? ????
  const [addrSido, setAddrSido] = useState('\uC804\uAD6D');
  const [addrGungu, setAddrGungu] = useState('\uC804\uCCB4');

  const gunguOptions = useMemo(() => {
    if (addrSido === '\uC804\uAD6D') return [];
    const sidoNode = KOREA_ADDRESS_DATA.find(n => n.label === addrSido);
    return sidoNode?.children?.map((c: any) => c.label) ?? [];
  }, [addrSido]);

  // ???????????
  const filteredItems = useMemo(() => {
    if (addrSido === '\uC804\uAD6D') return items;
    return items.filter((it: any) => {
      const addr = String(it.address || it.addr || it.location || '');
      if (!addr.includes(addrSido)) return false;
      if (addrGungu !== '\uC804\uCCB4' && !addr.includes(addrGungu)) return false;
      return true;
    });
  }, [items, addrSido, addrGungu]);

  // Data loading — 목록 API 만. 진행 건수는 서버 recruitCurrent/isMatching.
  useEffect(() => {
    let cancelled = false;
    async function load(bust?: boolean) {
      setLoading(true);
      try {
        const cached = peekAuctionListForInstantUI();
        if (cached?.length && !cancelled && !bust) {
          setItems(filterOutDeletedJobs(cached as Record<string, unknown>[]) as any[]);
        }
        const data = await auctionRepo.getAuctionList({ bustLiveCache: bust });
        if (!cancelled) {
          setItems(filterOutDeletedJobs(data as Record<string, unknown>[]) as any[]);
        }
      } catch (e) {
        console.error('[Auction] load error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [title]);

  useAuctionJobsLiveSync({
    pageTitle: title,
    onRefresh: () => {
      void (async () => {
        try {
          const data = await auctionRepo.getAuctionList({ bustLiveCache: true });
          setItems(filterOutDeletedJobs(data as Record<string, unknown>[]) as any[]);
        } catch (e) {
          console.error('[Auction] live refresh failed', e);
        }
      })();
    },
  });

  const closeRegisterModal = useCallback(() => {
    setShowRegisterModal(false);
    setEditInitialData(null);
  }, []);

  const closeDetail = useCallback(() => {
    setDetailItem(null);
  }, []);

  const handleCardClick = useCallback(async (item: any) => {
    setDetailItem(item);
    const id = String(item?.id || item?._id || '').trim();
    if (!id) return;
    try {
      const full = await auctionRepo.getAuctionDetail(id);
      setDetailItem(full);
    } catch (e) {
      console.error('[Auction] detail load failed', e);
    }
  }, []);

  const handleEdit = useCallback(() => {
    if (!detailItem) return;
    setEditInitialData(detailItem);
    setDetailItem(null);
    setShowRegisterModal(true);
  }, [detailItem]);

  const handleDelete = useCallback(async () => {
    if (!detailItem) return;
    const id = String(detailItem.id || detailItem._id || '').trim();
    if (!id) return;
    if (!window.confirm('?�록????��?�시겠습?�까?')) return;
    try {
      await auctionRepo.deleteAuctionListing(id);
      setDetailItem(null);
    } catch (e) {
      console.error('[Auction] delete failed', e);
      alert('??��???�패?�습?�다.');
    }
  }, [detailItem]);

  const isMyPost = useMemo(() => {
    if (!detailItem) return false;
    if (
      isMyListingRow(detailItem as Record<string, unknown>, {
        userName: userName || '',
        authUserId,
      })
    ) {
      return true;
    }
    const me = String(userName || '')
      .trim()
      .replace(/\s+/g, ' ');
    const seller = String(
      detailItem.sellerStoreName || detailItem.storeName || detailItem.businessName || '',
    )
      .trim()
      .replace(/\s+/g, ' ');
    return !!(me && seller && me === seller);
  }, [detailItem, userName, authUserId]);

  if (!isAuction) {
    return null;
  }

  return (
    <CalmLuxuryLayout plainBackground={safeCapacitorIsNativeAppShell()} className="flex min-h-0 flex-col bg-[#020617]">
      <MobileAppTopBar
        pageTitle={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu?.(true)}
        stickyHeader={false}
        className={`z-[60] shrink-0 ${AUCTION_HEADER_CONTAINER}`}
        titleClassName={AUCTION_HEADER_THEME.title}
        userClassName={AUCTION_HEADER_THEME.user}
        hidePageTitleBar
      />
      {!detailItem && !hideMenuTabBar ? (
      <div className="shrink-0">
        <MenuThreeTabBar
          tabs={getMenuThreeTabDefs(title)}
          activeTab={menuTab}
          onChange={handleMenuTabChange}
          chatBadge={chatUnread}
          chatTabEnabled={chatPageEnabled}
        />
        {menuTab === 'list' ? (
          <PageUnderNoticeAdStrip pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined} />
        ) : null}
      </div>
      ) : null}

      {menuTab === 'match' ? (
        <div className={`flex min-h-0 flex-1 flex-col pt-1 ${tabSlide.className}`}>
          <AuctionMatchTab
            userName={userName}
            userRole={userRole}
            authUserId={authUserId}
            active
          />
        </div>
      ) : null}

      {menuTab === 'chat' ? (
        <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG} ${tabSlide.className}`}>
          <AuctionChatTab
            userName={userName}
            userRole={userRole}
            authUserId={authUserId}
            active
            onConversationOpenChange={onConversationOpenChange}
          />
        </div>
      ) : null}

      {menuTab === 'list' ? (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden touch-pan-y">
        <div className={`flex min-h-0 flex-1 flex-col overflow-x-hidden touch-pan-y [-webkit-overflow-scrolling:touch] overflow-y-auto overscroll-none scrollbar-hide ${tabSlide.className}`}>
          <PageNoticeBanner pageTitle={title} />

          <div className={MOBILE_LIST_PAGE_TAB_PANEL}>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className={MOBILE_LIST_PAGE_FILTER_INNER}>
                <ListPageAddressFilterRow
                  addrSido={addrSido}
                  addrGungu={addrGungu}
                  onAddrSidoChange={setAddrSido}
                  onAddrGunguChange={setAddrGungu}
                  selectBorderClass={pageAccent.selectBorder}
                  selectIconClass={pageAccent.icon}
                  sidoPlaceholder={'\uC804\uAD6D'}
                />
              </div>

              <div className={MOBILE_LIST_PAGE_LIST_AREA}>
                {loading ? (
                  <div className="flex items-center justify-center py-20">
                    <div className="text-sm text-white/60">{'로딩 중...'}</div>
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm text-white/40">{'등록된 상품경매 목록이 없습니다'}</p>
                  </div>
                ) : (
                  <div className={MOBILE_LISTING_LIST_STACK}>
                    {filteredItems.map((item: any) => (
                      <button
                        key={String(item.id || item._id || item.listingReceiptNo || item.name)}
                        type="button"
                        onClick={() => handleCardClick(item)}
                        className="relative w-full min-w-0 text-left [content-visibility:auto] [contain-intrinsic-size:auto_280px]"
                      >
                        <LegacyProductAuctionListingCard
                          item={item as Record<string, unknown>}
                          highlightProgress={
                            Number(item?.recruitCurrent || 0) > 0 || item?.isMatching === true
                          }
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      {!showRegisterModal && typeof window !== 'undefined' && (
          <DraggableFixedButton
              storageKey="auction_register_fab"
              fabWidth={56}
              fabHeight={56}
              defaultLeft={Math.min(window.innerWidth - 56 - 6, 16 + 56 + 10)}
              defaultBottom={72}
              zIndex={222}
              title={'??'}
              ariaLabel={`${title} ??`}
              className="pointer-events-auto flex select-none items-center justify-center rounded-2xl border-2 border-rose-500 bg-gradient-to-br from-slate-950/98 via-slate-900/95 to-black shadow-[0_10px_32px_rgba(0,0,0,0.5),0_0_0_1px_rgba(244,63,94,0.25)_inset] backdrop-blur-md text-rose-50 active:scale-[0.97] transition-transform"
              onClick={() => {
                setEditInitialData(null);
                setShowRegisterModal(true);
              }}
          >
              <Plus
                  size={26}
                  strokeWidth={2.25}
                  className="text-rose-100/95 drop-shadow-[0_0_10px_rgba(244,63,94,0.35)]"
              />
          </DraggableFixedButton>
      )}

      <Suspense fallback={null}>
        <AuctionRegisterModal
            isOpen={showRegisterModal}
            onClose={closeRegisterModal}
            userRole={userRole as any}
            userName={userName || ''}
            pageTitle={title}
            initialData={editInitialData ?? undefined}
            onRegister={async (data) => {
              try {
                if (data.id) {
                  await auctionRepo.updateAuctionListing(data);
                } else {
                  await auctionRepo.createAuctionListing(data);
                }
                closeRegisterModal();
              } catch (e) {
                console.error(e);
                alert('?�록???�패?�습?�다.');
              }
            }}
        />
      </Suspense>

      <Suspense fallback={null}>
        <ProductAuctionDetailModal
          isOpen={!!detailItem}
          onClose={closeDetail}
          item={detailItem}
          listPageTitle={title}
          userName={userName || ''}
          isMyPost={isMyPost}
          isAuthenticated={!!authUserId}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </Suspense>
      </div>
      ) : null}
    </CalmLuxuryLayout>
  );
}
