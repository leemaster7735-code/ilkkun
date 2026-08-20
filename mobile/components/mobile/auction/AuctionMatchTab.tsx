/**
 * 상품경매 전용 진행(매칭) 탭 — MenuPageProgressTab·SubPageView 미사용.
 */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getItemId } from '../utils/itemHelpers';
import {
  fetchAuctionMatchHistories,
  peekAuctionMatchHistoriesForMatchTab,
} from '../../../services/auction/auctionMatchTabApi';
import { prepareAuctionMatchTabRows } from '../../../services/auction/auctionMatchTabPrep';
import {
  mergeAuctionMhDisplaySnapshotsFromPrev,
  resolveOriginListingForAuctionMatch,
  AUCTION_MATCH_TAB_PAGE_TITLE,
} from '../../../services/auction/auctionMatchHelpers';
import { auctionMatchTabPassesDateFilter } from '../../../services/auction/auctionMatchTabDateFilter';
import { buildAuctionChatOpenPayload } from '../../../services/auction/auctionChatPayload';
import type { AuctionChatOpenPayload } from '../../../services/auction/auctionChatTypes';
import { filterRowsByRemovedJobIds, useAuctionJobsLiveSync } from '../../../services/auction/auctionJobsLiveSync';
import AuctionMatchTabDateFilter from './AuctionMatchTabDateFilter';
import { useAuctionMatchTabDateSearch } from './useAuctionMatchTabDateSearch';
import AuctionMatchHistoryListRow from './AuctionMatchHistoryListRow';
import { getPageAccentClasses } from '../../../utils/pageTheme';

const AuctionMatchHistoryDetailModal = lazy(() => import('./modals/AuctionMatchHistoryDetailModal'));
const AuctionChatShell = lazy(() => import('./AuctionChatShell'));

export type AuctionMatchTabProps = {
  userName?: string;
  userRole?: unknown;
  authUserId?: string;
  active?: boolean;
};

export default function AuctionMatchTab({
  userName,
  userRole,
  authUserId,
  active = true,
}: AuctionMatchTabProps) {
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [chatPayload, setChatPayload] = useState<AuctionChatOpenPayload | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const reload = useCallback(
    async (opts?: { bustLiveCache?: boolean; silent?: boolean }) => {
      if (!active) return;
      const silent = opts?.silent === true || itemsRef.current.length > 0;
      if (!silent) setLoading(true);
      try {
        const cached = peekAuctionMatchHistoriesForMatchTab();
        if (cached?.length) {
          setItems(prepareAuctionMatchTabRows(cached, userName || ''));
        }
        const data = await fetchAuctionMatchHistories({ bustLiveCache: opts?.bustLiveCache });
        const painted = prepareAuctionMatchTabRows(data, userName || '');
        setItems((prev) => mergeAuctionMhDisplaySnapshotsFromPrev(prev, painted));
      } catch (e) {
        console.error('[AuctionMatchTab] load error', e);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [active, userName],
  );

  useEffect(() => {
    if (!active) return;
    void reload({ bustLiveCache: false });
  }, [active, reload]);

  useAuctionJobsLiveSync({
    pageTitle: AUCTION_MATCH_TAB_PAGE_TITLE,
    onRemoveIds: (ids) => {
      setItems((prev) => filterRowsByRemovedJobIds(prev, ids));
      setDetailRow((cur) => (cur && ids.includes(String(getItemId(cur))) ? null : cur));
    },
    onRefresh: (opts) => {
      void reload({ bustLiveCache: opts?.bustLiveCache ?? true, silent: true });
    },
  });

  const handleOpenMatchChat = useCallback(() => {
    if (!detailRow) return;
    const originRow = resolveOriginListingForAuctionMatch(detailRow, items);
    const payload = buildAuctionChatOpenPayload({
      matchRow: detailRow,
      originRow,
      allItems: items,
      userName: userName || '',
      authUserId,
      userRole: userRole ? String(userRole) : undefined,
    });
    if (payload) {
      setDetailRow(null);
      setChatPayload(payload);
    }
  }, [detailRow, items, userName, authUserId, userRole]);

  const dateSearch = useAuctionMatchTabDateSearch();
  const pageAccent = useMemo(
    () => getPageAccentClasses(AUCTION_MATCH_TAB_PAGE_TITLE),
    [],
  );
  const visibleItems = useMemo(
    () =>
      items.filter((item) =>
        auctionMatchTabPassesDateFilter(
          item,
          dateSearch.appliedStartDate,
          dateSearch.appliedEndDate,
        ),
      ),
    [items, dateSearch.appliedStartDate, dateSearch.appliedEndDate],
  );

  if (chatPayload) {
    return (
      <Suspense fallback={null}>
        <AuctionChatShell
          payload={chatPayload}
          onBack={() => setChatPayload(null)}
          backLabel="진행"
          variant="embedded"
          usePortal={false}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <AuctionMatchTabDateFilter
        startDate={dateSearch.draftStartDate}
        endDate={dateSearch.draftEndDate}
        onStartDateChange={dateSearch.setDraftStartDate}
        onEndDateChange={dateSearch.setDraftEndDate}
        onSearch={dateSearch.applySearch}
      />
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-24 scrollbar-hide">
        {loading && items.length === 0 ? (
          <div className="flex items-center justify-center py-24 text-sm text-white/50">불러오는 중…</div>
        ) : visibleItems.length === 0 ? (
          <div className="flex items-center justify-center py-24 text-sm text-white/40">
            {items.length === 0 ? '진행 내역이 없습니다' : '조건에 맞는 내역이 없습니다'}
          </div>
        ) : (
          <div className="space-y-3 px-3 pb-8 pt-1">
            {visibleItems.map((item, index) => (
              <AuctionMatchHistoryListRow
                key={String(getItemId(item) || index)}
                item={item}
                items={items}
                onClick={() => setDetailRow(item)}
              />
            ))}
          </div>
        )}
      </div>
      <Suspense fallback={null}>
        <AuctionMatchHistoryDetailModal
          isOpen={!!detailRow}
          onClose={() => setDetailRow(null)}
          matchRow={detailRow}
          allItems={items}
          onOpenMatchChat={handleOpenMatchChat}
        />
      </Suspense>
    </div>
  );
}
