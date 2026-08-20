/**
 * 구인 상세 — `GET /api/guin/:id` 단건 API (404 시 목록 행 폴백, 폴백 중엔 폴링 중지).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getItemId } from '../components/mobile/utils/itemHelpers';
import { MOBILE_MATCH_HISTORY_DETAIL_POLL_MS } from '../constants/mobileTiming';
import { useVisibilityAwareInterval } from './useVisibilityAwareInterval';
import {
  isJobDeletedLocally,
  isListingReceiptDeletedLocally,
} from '../services/guin/guinDeletedJobs';
import {
  fetchGuinListingDetailWithMeta,
  guinListingDetailListContextKey,
} from '../services/guin/guinListingDetail';
import { normalizeGuinPostingRow } from '../services/guin/normalizeGuinPosting';
import type { GuinPostingRow } from '../services/guin/guinTypes';
import { showAppAlert } from '../services/ui/appAlertStore';

export type UseGuinListingDetailOpts = {
  /** 카드 상태·매칭중 표시용 풀 (미지정 시 `postings`) */
  detailListPool?: ReadonlyArray<GuinPostingRow>;
};

export function useGuinListingDetail(
  postings: GuinPostingRow[],
  opts?: UseGuinListingDetailOpts,
) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<GuinPostingRow | null>(null);
  const [detailPreview, setDetailPreview] = useState<GuinPostingRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailFromListFallback, setDetailFromListFallback] = useState(false);
  const fetchGenRef = useRef(0);
  const staleNotifiedRef = useRef('');
  const listContextKeyRef = useRef('');

  const detailListPool = opts?.detailListPool ?? postings;

  const loadDetail = useCallback(
    async (id: string, loadOpts?: { silent?: boolean; listPool?: GuinPostingRow[] }) => {
      const gen = ++fetchGenRef.current;
      if (!loadOpts?.silent) {
        setDetailLoading(true);
        setDetailError(null);
      }
      try {
        const result = await fetchGuinListingDetailWithMeta(id, {
          listPool: loadOpts?.listPool ?? detailListPool,
        });
        if (fetchGenRef.current !== gen) return;
        setDetailRecord(result.row);
        setDetailFromListFallback(!!result.fromListFallback);
        setDetailError(null);
      } catch (e) {
        if (fetchGenRef.current !== gen) return;
        const pool = loadOpts?.listPool ?? detailListPool;
        const preview =
          pool.find((p) => String(getItemId(p)) === String(id).trim()) || null;
        if (preview) {
          setDetailRecord(normalizeGuinPostingRow(preview));
          setDetailFromListFallback(true);
          setDetailError(null);
        } else {
          const msg =
            e instanceof Error && e.message ? e.message : '상세를 불러오지 못했습니다.';
          setDetailError(msg);
        }
      } finally {
        if (fetchGenRef.current === gen && !loadOpts?.silent) {
          setDetailLoading(false);
        }
      }
    },
    [detailListPool],
  );

  const openDetail = useCallback(
    (job: GuinPostingRow) => {
      const id = String(getItemId(job)).trim();
      if (!id) return;
      staleNotifiedRef.current = '';
      listContextKeyRef.current = guinListingDetailListContextKey(id, detailListPool);
      setDetailId(id);
      const preview = normalizeGuinPostingRow(job);
      setDetailPreview(preview);
      /** 목록 행으로 즉시 상세 박스 표시 — 단건 API 대기 중에도 출근·면접 필드 노출 */
      setDetailRecord(preview);
      setDetailFromListFallback(false);
      setDetailError(null);
      void loadDetail(id);
    },
    [loadDetail, detailListPool],
  );

  const closeDetail = useCallback(() => {
    fetchGenRef.current += 1;
    setDetailId(null);
    setDetailRecord(null);
    setDetailPreview(null);
    setDetailLoading(false);
    setDetailError(null);
    setDetailFromListFallback(false);
    staleNotifiedRef.current = '';
    listContextKeyRef.current = '';
  }, []);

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

  useEffect(() => {
    if (!detailId || detailFromListFallback) return;
    const nextKey = guinListingDetailListContextKey(detailId, detailListPool);
    if (nextKey === listContextKeyRef.current) return;
    listContextKeyRef.current = nextKey;
    if (nextKey === 'missing') return;
    void loadDetail(detailId, { silent: true });
  }, [detailId, detailListPool, loadDetail, detailFromListFallback]);

  useVisibilityAwareInterval(
    () => {
      if (detailId) void loadDetail(detailId, { silent: true });
    },
    MOBILE_MATCH_HISTORY_DETAIL_POLL_MS,
    !!detailId && !detailFromListFallback,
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
      if (detailId) {
        setDetailFromListFallback(false);
        void loadDetail(detailId);
      }
    },
  };
}
