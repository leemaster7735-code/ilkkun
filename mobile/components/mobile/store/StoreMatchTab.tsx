/**
 * 부동산 전용 진행(매칭) 탭 — MenuPageProgressTab·SubPageView 미사용.
 */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getItemId } from '../utils/itemHelpers';
import {
  fetchStoreTransferMatchHistories,
  peekStoreTransferMatchHistoriesForMatchTab,
} from '../../../services/storeTransfer/storeTransferMatchTabApi';
import { prepareStoreTransferMatchTabRows } from '../../../services/storeTransfer/storeTransferMatchTabPrep';
import {
  mergeStoreTransferMhDisplaySnapshotsFromPrev,
  resolveOriginListingForStoreTransferMatch,
  STORE_TRANSFER_MATCH_TAB_PAGE_TITLE,
} from '../../../services/storeTransfer/storeTransferMatchHelpers';
import { storeTransferMatchTabPassesDateFilter } from '../../../services/storeTransfer/storeTransferMatchTabDateFilter';
import {
  buildStoreTransferChatOpenPayload,
  ensureStoreTransferMatchTradeRoomFromPayload,
} from '../../../services/storeTransfer/storeTransferChatPayload';
import type { StoreTransferChatOpenPayload } from '../../../services/storeTransfer/storeTransferChatTypes';
import { filterRowsByRemovedJobIds, useStoreTransferJobsLiveSync } from '../../../services/storeTransfer/storeTransferJobsLiveSync';
import {
  peekStoreMatchReviewInvite,
  saveStoreMatchReview,
} from '../../../services/storeTransfer/storeTransferMatchReviewStore';
import { isStoreTransferMhRowClickable } from '../../../services/storeTransfer/storeTransferMhStatus';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import StoreMatchTabDateFilter from './StoreMatchTabDateFilter';
import { useStoreMatchTabDateSearch } from './useStoreMatchTabDateSearch';
import StoreMatchHistoryListRow from './StoreMatchHistoryListRow';
import StoreMatchReviewModal from './ui/StoreMatchReviewModal';
import { MOBILE_LISTING_LIST_STACK } from '../common/mobileListingCardShell';

const StoreMatchHistoryDetailModal = lazy(() => import('./modals/StoreMatchHistoryDetailModal'));
const StoreChatShell = lazy(() => import('./StoreChatShell'));

export type StoreMatchTabProps = {
  userName?: string;
  userRole?: unknown;
  authUserId?: string;
  active?: boolean;
};

export default function StoreMatchTab({
  userName,
  userRole,
  authUserId,
  active = true,
}: StoreMatchTabProps) {
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [chatPayload, setChatPayload] = useState<StoreTransferChatOpenPayload | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const invite = useMemo(
    () => peekStoreMatchReviewInvite(String(authUserId || '').trim()),
    [authUserId, items, inviteOpen],
  );

  useEffect(() => {
    if (!active) return;
    if (invite) setInviteOpen(true);
  }, [active, invite]);

  const reload = useCallback(
    async (opts?: { bustLiveCache?: boolean; silent?: boolean }) => {
      if (!active) return;
      const silent = opts?.silent === true || itemsRef.current.length > 0;
      if (!silent) setLoading(true);
      try {
        const cached = peekStoreTransferMatchHistoriesForMatchTab();
        if (cached?.length) {
          setItems(prepareStoreTransferMatchTabRows(cached));
        }
        const data = await fetchStoreTransferMatchHistories({ bustLiveCache: opts?.bustLiveCache });
        const painted = prepareStoreTransferMatchTabRows(data);
        setItems((prev) => mergeStoreTransferMhDisplaySnapshotsFromPrev(prev, painted));
      } catch (e) {
        console.error('[StoreMatchTab] load error', e);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [active],
  );

  useEffect(() => {
    if (!active) return;
    void reload({ bustLiveCache: false });
  }, [active, reload]);

  useStoreTransferJobsLiveSync({
    pageTitle: STORE_TRANSFER_MATCH_TAB_PAGE_TITLE,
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
    const originRow = resolveOriginListingForStoreTransferMatch(detailRow, items);
    const payload = buildStoreTransferChatOpenPayload({
      matchRow: detailRow,
      originRow,
      allItems: items,
      userName: userName || '',
      authUserId,
      userRole: userRole ? String(userRole) : undefined,
    });
    if (payload) {
      try {
        ensureStoreTransferMatchTradeRoomFromPayload(payload);
      } catch {
        /* ignore */
      }
      setDetailRow(null);
      setChatPayload(payload);
    }
  }, [detailRow, items, userName, authUserId, userRole]);

  const dateSearch = useStoreMatchTabDateSearch();
  const visibleItems = useMemo(
    () =>
      items.filter((item) =>
        storeTransferMatchTabPassesDateFilter(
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
        <StoreChatShell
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
      <StoreMatchTabDateFilter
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
          <div className="w-full min-w-0 max-w-full py-3">
            <div className={MOBILE_LISTING_LIST_STACK}>
              {visibleItems.map((item, index) => (
                <StoreMatchHistoryListRow
                  key={String(getItemId(item) || index)}
                  item={item}
                  items={items}
                  onClick={() => {
                    if (!isStoreTransferMhRowClickable(item)) {
                      showAppAlert('타완료된 진행 건은 열 수 없습니다.');
                      return;
                    }
                    setDetailRow(item);
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <Suspense fallback={null}>
        <StoreMatchHistoryDetailModal
          isOpen={!!detailRow}
          onClose={() => setDetailRow(null)}
          matchRow={detailRow}
          allItems={items}
          onOpenMatchChat={handleOpenMatchChat}
        />
      </Suspense>

      {invite ? (
        <StoreMatchReviewModal
          open={inviteOpen}
          title="상대방 리뷰 · 평점 작성"
          kind={invite.kind}
          subjectDisplayName={invite.subjectDisplayName}
          confirmLabel="리뷰 등록"
          pending={inviteBusy}
          onClose={() => setInviteOpen(false)}
          onConfirm={(v) => {
            const lid = String(authUserId || '').trim();
            if (!lid) {
              showAppAlert('로그인 정보가 없습니다.');
              return;
            }
            setInviteBusy(true);
            try {
              saveStoreMatchReview({
                matchHistoryId: invite.matchHistoryId,
                reviewerLoginId: lid,
                reviewerRole: invite.inviteeRole,
                subjectLoginId: invite.subjectLoginId,
                subjectDisplayName: invite.subjectDisplayName,
                rating: v.rating,
                comment: v.comment,
                kind: invite.kind,
              });
              setInviteOpen(false);
              showAppAlert('리뷰·평점이 등록되었습니다.');
            } finally {
              setInviteBusy(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}
