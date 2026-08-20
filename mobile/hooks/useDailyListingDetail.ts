/**
 * 일당 상세 — `GET /api/daily/:id` 단건 API 전용 (목록 행과 분리).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getItemId } from '../components/mobile/utils/itemHelpers';
import { MOBILE_MATCH_HISTORY_DETAIL_POLL_MS } from '../constants/mobileTiming';
import { useVisibilityAwareInterval } from './useVisibilityAwareInterval';
import {
  isJobDeletedLocally,
  isListingReceiptDeletedLocally,
} from '../services/daily/dailyDeletedJobs';
import {
  dailyListingDetailListContextKey,
  fetchDailyListingDetail,
} from '../services/daily/dailyListingDetail';
import { normalizeDailyPostingRow } from '../services/daily/normalizeDailyPosting';
import type { DailyPostingRow } from '../services/daily/dailyTypes';
import { showAppAlert } from '../services/ui/appAlertStore';

export function useDailyListingDetail(postings: DailyPostingRow[]) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<DailyPostingRow | null>(null);
  const [detailPreview, setDetailPreview] = useState<DailyPostingRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const fetchGenRef = useRef(0);
  const staleNotifiedRef = useRef('');
  const listContextKeyRef = useRef('');

  const loadDetail = useCallback(
    async (id: string, opts?: { silent?: boolean; listPool?: DailyPostingRow[] }) => {
      const gen = ++fetchGenRef.current;
      if (!opts?.silent) {
        setDetailLoading(true);
        setDetailError(null);
      }
      try {
        const full = await fetchDailyListingDetail(id, {
          listPool: opts?.listPool ?? postings,
        });
        if (fetchGenRef.current !== gen) return;
        setDetailRecord(full);
        setDetailError(null);
      } catch (e) {
        if (fetchGenRef.current !== gen) return;
        const msg =
          e instanceof Error && e.message ? e.message : '상세를 불러오지 못했습니다.';
        setDetailError(msg);
      } finally {
        if (fetchGenRef.current === gen && !opts?.silent) {
          setDetailLoading(false);
        }
      }
    },
    [postings],
  );

  const openDetail = useCallback(
    (job: DailyPostingRow) => {
      const id = String(getItemId(job)).trim();
      if (!id) return;
      staleNotifiedRef.current = '';
      listContextKeyRef.current = dailyListingDetailListContextKey(id, postings);
      setDetailId(id);
      setDetailPreview(normalizeDailyPostingRow(job));
      setDetailRecord(null);
      setDetailError(null);
      void loadDetail(id);
    },
    [loadDetail, postings],
  );

  const closeDetail = useCallback(() => {
    fetchGenRef.current += 1;
    setDetailId(null);
    setDetailRecord(null);
    setDetailPreview(null);
    setDetailLoading(false);
    setDetailError(null);
    staleNotifiedRef.current = '';
    listContextKeyRef.current = '';
  }, []);

  /** 삭제·목록 제거 시 상세 닫기 */
  useEffect(() => {
    if (!detailId) return;
    const receipt = String(
      (detailRecord as Record<string, unknown> | null)?.listingReceiptNo ||
        (detailPreview as Record<string, unknown> | null)?.listingReceiptNo ||
        '',
    ).trim();
    const stale =
      isJobDeletedLocally(detailId) ||
      (receipt && isListingReceiptDeletedLocally(receipt)) ||
      !postings.some((p) => String(getItemId(p)) === detailId);
    if (!stale) return;
    if (staleNotifiedRef.current !== detailId) {
      staleNotifiedRef.current = detailId;
      showAppAlert('존재하지 않거나 변경된 게시물입니다.');
    }
    closeDetail();
  }, [detailId, detailRecord, detailPreview, postings, closeDetail]);

  /** 목록 갱신(폴링) 시 상세 단건 API 재조회 — 목록 행 병합 없음 */
  useEffect(() => {
    if (!detailId) return;
    const nextKey = dailyListingDetailListContextKey(detailId, postings);
    if (nextKey === listContextKeyRef.current) return;
    listContextKeyRef.current = nextKey;
    if (nextKey === 'missing') return;
    void loadDetail(detailId, { silent: true });
  }, [detailId, postings, loadDetail]);

  /** 상세 열림 동안 주기적 단건 API 동기화 — 백그라운드 중지 */
  useVisibilityAwareInterval(
    () => {
      if (detailId) void loadDetail(detailId, { silent: true });
    },
    MOBILE_MATCH_HISTORY_DETAIL_POLL_MS,
    !!detailId,
  );

  const detailItem = detailRecord ?? detailPreview;

  return {
    detailId,
    detailItem,
    detailRecord,
    detailLoading,
    detailError,
    isDetailOpen: !!detailId,
    openDetail,
    closeDetail,
    reloadDetail: () => {
      if (detailId) void loadDetail(detailId);
    },
  };
}
