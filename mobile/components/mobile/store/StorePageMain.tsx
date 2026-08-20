/**
 * Store transfer page main.
 */
import React, { useState, useEffect, Suspense, lazy, useCallback, useMemo } from 'react';

const StorePropertyDetailModal = lazy(() => import('./StorePropertyDetailModal'));
const StoreRegisterModal = lazy(() => import('./StoreRegisterModal'));
const StoreChatShell = lazy(() => import('./StoreChatShell'));

import {
  storeTransferRepo,
  peekStoreTransferListForInstantUI,
} from '../../../services/storeTransfer/storeTransferRepoAccess';
import {
  filterOutDeletedJobs,
  reconcileLocalDeleteBlocklistWithServerRows,
  markJobDeletedLocally,
  markListingReceiptDeletedLocally,
} from '../../../services/storeTransfer/storeTransferDeletedJobs';
import {
  applyStoreTransferListingAfterProgressCancel,
} from '../../../services/storeTransfer/storeTransferMatchCancel';
import { useStoreTransferJobsLiveSync } from '../../../services/storeTransfer/storeTransferJobsLiveSync';
import { getItemId } from '../utils/itemHelpers';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileAppTopBar from '../common/MobileAppTopBar';
import MenuThreeTabBar from '../common/MenuThreeTabBar';
import StoreMatchTab from './StoreMatchTab';
import StoreChatTab from './StoreChatTab';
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
import { listStoreTransferTradeRoomsForUser } from '../../../services/storeTransfer/storeTransferChatStore';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';
import { Plus } from 'lucide-react';
import DraggableFixedButton from '../common/DraggableFixedButton';
import PageNoticeBanner from '../common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../../services/pageAds/pageAdSlotMap';
import { KOREA_ADDRESS_DATA } from '../../../services/mock/addressData';
import { getPageAccentClasses } from '../../../utils/pageTheme';
import {
  STORE_HEADER_CONTAINER,
  STORE_HEADER_THEME,
} from './theme/storePageTheme';
import StoreListingCard from '../common/StoreListingCard';
import { enrichItemForStoreListingCard } from '../common/storePropertyListingDisplay';
import ListPageAddressFilterRow from '../common/ListPageAddressFilterRow';
import {
  MOBILE_LISTING_LIST_STACK,
  MOBILE_LIST_PAGE_FILTER_INNER,
  MOBILE_LIST_PAGE_LIST_AREA,
  MOBILE_LIST_PAGE_TAB_PANEL,
} from '../common/mobileListingCardShell';
import type { StoreTransferChatOpenPayload } from '../../../services/storeTransfer/storeTransferChatTypes';
import { isMyListingRow } from '../../../services/menuIsolation/menuHomeBadgeListing';
import { showAppAlert, showAppConfirm } from '../../../services/ui/appAlertStore';

export interface StorePageMainProps {
  [key: string]: any;
}

export default function StorePageMain(props: StorePageMainProps) {
  const { title, userName, userRole, authUserId, onMenuClick, setCurrentView, toggleMenu } = props;

  const isStoreTransfer =
    title === '부동산' ||
    title === '매장 양도양수' ||
    title === '점포임대' ||
    title === '상점임대' ||
    title === '상가임대' ||
    title === '상점승계';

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
  useMenuChatTabFromPush('\uC0C1\uC810\uC2B9\uACC4', () => {
    if (chatPageEnabled) setMenuTab('chat');
  });
  const tabSlide = useTabSlideTransition(
    Math.max(0, ['list', 'match', 'chat'].indexOf(String(menuTab))),
  );
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listStoreTransferTradeRoomsForUser,
    authUserId,
    title,
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar = menuTab === 'chat' && chatConversationOpen;
  const [addrSido, setAddrSido] = useState('\uC804\uAD6D');
  const [addrGungu, setAddrGungu] = useState('\uC804\uCCB4');
  const [storeChatPayload, setStoreChatPayload] = useState<StoreTransferChatOpenPayload | null>(null);

  const gunguOptions = useMemo(() => {
    if (addrSido === '\uC804\uAD6D') return [];
    const sidoNode = KOREA_ADDRESS_DATA.find((n) => n.label === addrSido);
    return sidoNode?.children?.map((c: any) => c.label) ?? [];
  }, [addrSido]);

  const filteredItems = useMemo(() => {
    if (addrSido === '\uC804\uAD6D') return items;
    return items.filter((it: any) => {
      const addr = String(it.address || it.addr || it.location || '');
      if (!addr.includes(addrSido)) return false;
      if (addrGungu !== '\uC804\uCCB4' && !addr.includes(addrGungu)) return false;
      return true;
    });
  }, [items, addrSido, addrGungu]);

  useEffect(() => {
    let cancelled = false;
    async function load(bust?: boolean) {
      setLoading(true);
      try {
        const cached = peekStoreTransferListForInstantUI();
        if (cached?.length && !cancelled && !bust) {
          setItems(filterOutDeletedJobs(cached as Record<string, unknown>[]) as any[]);
        }
        const data = await storeTransferRepo.getStoreTransferList({ bustLiveCache: bust });
        if (!cancelled) {
          reconcileLocalDeleteBlocklistWithServerRows(data as Record<string, unknown>[]);
          setItems(filterOutDeletedJobs(data as Record<string, unknown>[]) as any[]);
        }
      } catch (e) {
        console.error('[StoreTransfer] load error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [title]);

  const handleProgressCancelled = useCallback(
    (originId: string, serverOrigin?: Record<string, unknown> | null) => {
      setItems((prev) =>
        applyStoreTransferListingAfterProgressCancel(
          prev as Record<string, unknown>[],
          originId,
          serverOrigin,
        ) as typeof prev,
      );
    },
    [],
  );

  useStoreTransferJobsLiveSync({
    pageTitle: title,
    onRemoveIds: (ids) => {
      const blocked = new Set(ids.map((x) => String(x || '').trim()).filter(Boolean));
      if (!blocked.size) return;
      setItems((prev) =>
        filterOutDeletedJobs(
          (prev as Record<string, unknown>[]).filter(
            (row) => !blocked.has(String(getItemId(row) ?? '').trim()),
          ),
        ) as typeof prev,
      );
    },
    onRefresh: () => {
      void (async () => {
        try {
          const data = await storeTransferRepo.getStoreTransferList({ bustLiveCache: true });
          reconcileLocalDeleteBlocklistWithServerRows(data as Record<string, unknown>[]);
          setItems(filterOutDeletedJobs(data as Record<string, unknown>[]) as any[]);
        } catch (e) {
          console.error('[StoreTransfer] live refresh failed', e);
        }
      })();
    },
  });

  const closeRegisterModal = useCallback(() => {
    setShowRegisterModal(false);
    setEditInitialData(null);
  }, []);

  const closeDetail = useCallback(() => setDetailItem(null), []);
  const handleCardClick = useCallback(async (item: any) => {
    setDetailItem(enrichItemForStoreListingCard(item as Record<string, unknown>));
    const id = String(item?.id || item?._id || '').trim();
    if (!id) return;
    try {
      const full = await storeTransferRepo.getStoreTransferDetail(id);
      setDetailItem(enrichItemForStoreListingCard(full as Record<string, unknown>));
    } catch (e) {
      console.error('[StoreTransfer] detail load failed', e);
      showAppAlert('상세 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }, []);
  const handleEdit = useCallback(() => {
    if (!detailItem) return;
    setEditInitialData(detailItem);
    setDetailItem(null);
    setShowRegisterModal(true);
  }, [detailItem]);
  const handleDelete = useCallback(() => {
    if (!detailItem) return;
    const id = String(detailItem.id || detailItem._id || '').trim();
    if (!id) return;
    showAppConfirm('등록을 삭제하시겠습니까?', {
      onYes: async () => {
        try {
          await storeTransferRepo.deleteStoreTransferListing(id);
          markJobDeletedLocally(id);
          const receipt = String(detailItem.listingReceiptNo || '').trim();
          if (receipt) markListingReceiptDeletedLocally(receipt);
          setItems((prev) =>
            filterOutDeletedJobs(
              prev.filter((it) => String(it?.id || it?._id || '').trim() !== id),
            ) as typeof prev,
          );
          setDetailItem(null);
          showAppAlert('삭제 되었습니다.');
        } catch (e) {
          console.error('[StoreTransfer] delete failed', e);
          showAppAlert('삭제에 실패했습니다.');
        }
      },
    });
  }, [detailItem]);

  const isMyPost = useMemo(() => {
    if (!detailItem) return false;
    return isMyListingRow(detailItem as Record<string, unknown>, {
      userName: userName || '',
      authUserId,
    });
  }, [detailItem, userName, authUserId]);

  if (!isStoreTransfer) return null;

  return (
    <CalmLuxuryLayout plainBackground={safeCapacitorIsNativeAppShell()} className="flex min-h-0 flex-col bg-[#020617]">
      <MobileAppTopBar
        pageTitle={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu?.(true)}
        stickyHeader={false}
        className={`z-[60] shrink-0 ${STORE_HEADER_CONTAINER}`}
        titleClassName={STORE_HEADER_THEME.title}
        userClassName={STORE_HEADER_THEME.user}
        hidePageTitleBar
      />
      {!detailItem && !hideMenuTabBar ? (
        <div className="shrink-0">
          <MenuThreeTabBar tabs={getMenuThreeTabDefs(title)} activeTab={menuTab} onChange={handleMenuTabChange} chatBadge={chatUnread} chatTabEnabled={chatPageEnabled} />
          {menuTab === 'list' ? (
            <PageUnderNoticeAdStrip pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined} />
          ) : null}
        </div>
      ) : null}

      {storeChatPayload ? (
        <Suspense fallback={null}>
          <StoreChatShell
            payload={storeChatPayload}
            onBack={() => setStoreChatPayload(null)}
            backLabel="상세"
          />
        </Suspense>
      ) : null}

      {menuTab === 'match' ? (
        <div className={`flex min-h-0 flex-1 flex-col pt-1 ${tabSlide.className}`}>
          <StoreMatchTab
            userName={userName}
            userRole={userRole}
            authUserId={authUserId}
            active
          />
        </div>
      ) : null}

      {menuTab === 'chat' ? (
        <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG} ${tabSlide.className}`}>
          <StoreChatTab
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
                      <p className="text-sm text-white/40">{'등록된 부동산 목록이 없습니다'}</p>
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
                          <StoreListingCard
                            item={enrichItemForStoreListingCard(item as Record<string, unknown>)}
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

          {!showRegisterModal && typeof window !== 'undefined' ? (
            <DraggableFixedButton
              storageKey="store_transfer_register_fab"
              fabWidth={56}
              fabHeight={56}
              defaultLeft={Math.min(window.innerWidth - 56 - 6, 16 + 56 + 10)}
              defaultBottom={72}
              zIndex={222}
              title={'등록'}
              ariaLabel={`${title} 등록`}
              className="pointer-events-auto flex select-none items-center justify-center rounded-2xl border-2 border-violet-500 bg-gradient-to-br from-slate-950/98 via-slate-900/95 to-black text-violet-50 shadow-[0_10px_32px_rgba(0,0,0,0.5),0_0_0_1px_rgba(139,92,246,0.25)_inset] backdrop-blur-md transition-transform active:scale-[0.97]"
              onClick={() => {
                setEditInitialData(null);
                setShowRegisterModal(true);
              }}
            >
              <Plus
                size={26}
                strokeWidth={2.25}
                className="text-violet-100/95 drop-shadow-[0_0_10px_rgba(139,92,246,0.35)]"
              />
            </DraggableFixedButton>
          ) : null}

          <Suspense fallback={null}>
            <StoreRegisterModal
              isOpen={showRegisterModal}
              onClose={closeRegisterModal}
              userRole={userRole as any}
              userName={userName || ''}
              pageTitle={title}
              initialData={editInitialData ?? undefined}
              onRegister={async (data) => {
                try {
                  if (data.id) {
                    const updated = await storeTransferRepo.patchStoreTransferListing(String(data.id), data);
                    setItems((prev) =>
                      prev.map((it) =>
                        String(it?.id || it?._id || '') === String(updated.id || '')
                          ? updated
                          : it,
                      ),
                    );
                  } else {
                    const created = await storeTransferRepo.createStoreTransferListing(data);
                    setItems((prev) =>
                      filterOutDeletedJobs([created, ...prev] as Record<string, unknown>[]) as typeof prev,
                    );
                  }
                  closeRegisterModal();
                } catch (e) {
                  console.error(e);
                  alert('등록에 실패했습니다.');
                }
              }}
            />
          </Suspense>

          <Suspense fallback={null}>
            <StorePropertyDetailModal
              isOpen={!!detailItem}
              onClose={closeDetail}
              item={detailItem}
              listPageTitle={title}
              userName={userName || ''}
              authUserId={authUserId}
              userRole={userRole}
              isMyPost={isMyPost}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onOpenProgressMessage={() => {
                setDetailItem(null);
                setMenuTab('chat');
              }}
              onOpenApplicantChat={(payload) => {
                setDetailItem(null);
                setStoreChatPayload(payload as StoreTransferChatOpenPayload);
              }}
              onProgressCancelled={handleProgressCancelled}
            />
          </Suspense>
        </div>
      ) : null}
    </CalmLuxuryLayout>
  );
}
