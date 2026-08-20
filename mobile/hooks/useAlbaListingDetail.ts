/**
 * 아르바이트 상세 — `GET /api/alba/:id` 단건 API 전용 (목록 행과 분리).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getItemId } from '../components/mobile/utils/itemHelpers';
import { MOBILE_MATCH_HISTORY_DETAIL_POLL_MS } from '../constants/mobileTiming';
import { useVisibilityAwareInterval } from './useVisibilityAwareInterval';
import {
  isJobDeletedLocally,
  isListingReceiptDeletedLocally,
} from '../services/alba/albaDeletedJobs';
import {
  albaListingDetailListContextKey,
  fetchAlbaListingDetail,
} from '../services/alba/albaListingDetail';
import { normalizeAlbaPostingRow } from '../services/alba/normalizeAlbaPosting';
import type { AlbaPostingRow } from '../services/alba/albaTypes';
import { showAppAlert } from '../services/ui/appAlertStore';

export function useAlbaListingDetail(postings: AlbaPostingRow[]) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<AlbaPostingRow | null>(null);
  const [detailPreview, setDetailPreview] = useState<AlbaPostingRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const fetchGenRef = useRef(0);
  const staleNotifiedRef = useRef('');
  const listContextKeyRef = useRef('');

  const loadDetail = useCallback(
    async (id: string, opts?: { silent?: boolean; listPool?: AlbaPostingRow[] }) => {
      const gen = ++fetchGenRef.current;
      if (!opts?.silent) {
        setDetailLoading(true);
        setDetailError(null);
      }
      try {
        const full = await fetchAlbaListingDetail(id, {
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
    (job: AlbaPostingRow) => {
      const id = String(getItemId(job)).trim();
      if (!id) return;
      staleNotifiedRef.current = '';
      listContextKeyRef.current = albaListingDetailListContextKey(id, postings);
      setDetailId(id);
      setDetailPreview(normalizeAlbaPostingRow(job));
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
    if (!detailId) return;
    const nextKey = albaListingDetailListContextKey(detailId, postings);
    if (nextKey === listContextKeyRef.current) return;
    listContextKeyRef.current = nextKey;
    if (nextKey === 'missing') return;
    void loadDetail(detailId, { silent: true });
  }, [detailId, postings, loadDetail]);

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
