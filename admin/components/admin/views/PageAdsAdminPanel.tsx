import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

function isFetchAbort(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === 'AbortError') || (e instanceof Error && e.name === 'AbortError')
  );
}
import {
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  Plus,
  RefreshCw,
  Save,
} from 'lucide-react';
import type { Banner } from '../../../types';
import { AdminGrade } from '../../../types';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import {
  PAGE_AD_SLOT_KEYS,
  PAGE_AD_SLOT_LABELS,
  decomposeBannerPeriodToMonthsAndDays,
  endDateFromStartMonthsAndExtraDays,
  newEmptyPageBanner,
  type PageAdSlotKey,
} from '../../../services/pageAds/pageAdConstants';
import {
  emptyPageAdsMap,
  fetchPageBannersMap,
  mergePartialPageAdsServerResponse,
  savePageBannersSlot,
} from '../../../services/banners/pageAdsApi';
import {
  generateDistinctBannerNumericId,
  mergePersistedSlotWithIncompleteDrafts,
  nextPageBannerOrder,
  normalizePageBannerOrdersInSlot,
  pageBannerOrderBounds,
  setPageBannerOrder,
  shiftPageBannerOrder,
} from '../../../services/banners/bannerContactUtils';
import {
  ensureAllBannersManagementNos,
  generateBannerManagementNo,
} from '../../../services/banners/bannerManagementNo';
import BannerAdManagerFields from '../components/BannerAdManagerFields';
import BannerAdminCompactMetaFields from '../components/BannerAdminCompactMetaFields';
import BannerAdminMixedCardBody from '../components/BannerAdminMixedCardBody';
import BannerAdminPreviewBadges from '../components/BannerAdminPreviewBadges';
import AdminToast from '../common/AdminToast';
import type { AdminToastVariant } from '../common/AdminToast';
import {
  compressImageFileForBannerDataUrl,
  shrinkBannerImagesForUploadIfLarge,
} from '../../../services/media/compressImageForBannerUpload';

function clonePageAdsMap(src: Record<PageAdSlotKey, Banner[]>): Record<PageAdSlotKey, Banner[]> {
  const out = {} as Record<PageAdSlotKey, Banner[]>;
  for (const k of PAGE_AD_SLOT_KEYS) {
    out[k] = (src[k] ?? []).map((b) => ({ ...b }));
  }
  return out;
}

function applyManagementNosToMap(
  src: Record<PageAdSlotKey, Banner[]>,
): Record<PageAdSlotKey, Banner[]> {
  const out = {} as Record<PageAdSlotKey, Banner[]>;
  for (const k of PAGE_AD_SLOT_KEYS) {
    out[k] = ensureAllBannersManagementNos(src[k] ?? []);
  }
  return out;
}

function filterValidBannersForPageAdsServer(list: Banner[]): Banner[] {
  return list.filter((b) => String(b.title || '').trim() && String(b.image || '').trim());
}

type PageAdsAdminPanelProps = {
  /** 페이지별 광고 저장 후 메인 통합 배너 등 부모 상태를 서버와 맞출 때 */
  onAdsSaved?: () => void;
  adminGrade?: AdminGrade;
};

export default function PageAdsAdminPanel({ onAdsSaved, adminGrade = AdminGrade.A }: PageAdsAdminPanelProps = {}) {
  const canDeleteInUi = hasAdminPermission(adminGrade ?? null, AdminAction.DELETE);
  const [map, setMap] = useState<Record<PageAdSlotKey, Banner[]>>(() => emptyPageAdsMap());
  const mapRef = useRef(map);
  mapRef.current = map;
  /** 초기 fetch만 true — 전체 화면을 막지 않고 상단 배너만 표시 */
  const [isFetching, setIsFetching] = useState(true);
  const [savingSlot, setSavingSlot] = useState<PageAdSlotKey | null>(null);
  const [compressingImage, setCompressingImage] = useState<{ slot: PageAdSlotKey; id: number } | null>(null);
  /** 서버 목록을 못 불러온 상태 — 빈 화면이 실제 DB가 아닐 수 있음 */
  const [fetchFailed, setFetchFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ slot: PageAdSlotKey; id: number } | null>(null);
  /** 저장/삭제 API 실패 시 상단 고정 경고(밝은 테마용 붉은 배너) */
  const [panelError, setPanelError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; variant: AdminToastVariant; message: string }>({
    open: false,
    variant: 'success',
    message: '',
  });

  const showToast = useCallback((variant: AdminToastVariant, message: string) => {
    setToast({ open: true, variant, message });
  }, []);

  /** 진행 중 GET이 끝나면 로컬 삭제/편집을 stale 데이터로 덮어쓰는 레이스 방지 */
  const pageBannerReloadAbortRef = useRef<AbortController | null>(null);
  const pageBannerReloadGenRef = useRef(0);

  const cancelInflightPageBannerReload = useCallback(() => {
    pageBannerReloadAbortRef.current?.abort();
    pageBannerReloadAbortRef.current = null;
    pageBannerReloadGenRef.current += 1;
    setIsFetching(false);
  }, []);

  const reload = useCallback(async () => {
    pageBannerReloadAbortRef.current?.abort();
    pageBannerReloadAbortRef.current = null;
    pageBannerReloadGenRef.current += 1;
    const myGen = pageBannerReloadGenRef.current;
    const ac = new AbortController();
    pageBannerReloadAbortRef.current = ac;
    setIsFetching(true);
    try {
      const remote = await fetchPageBannersMap(ac.signal);
      if (myGen !== pageBannerReloadGenRef.current) return;
      if (remote) {
        setFetchFailed(false);
        /** 삭제·편집이 gen을 올린 뒤에도 transition이 늦게 실행되면 stale remote로 덮어써 배너가 ‘부활’함 — 콜백 안에서 gen 재검사 */
        startTransition(() => {
          if (myGen !== pageBannerReloadGenRef.current) return;
          setMap(applyManagementNosToMap(remote));
        });
      } else {
        setFetchFailed(true);
      }
    } catch (e) {
      if (myGen !== pageBannerReloadGenRef.current) return;
      if (!isFetchAbort(e)) setFetchFailed(true);
    } finally {
      if (pageBannerReloadAbortRef.current === ac) {
        pageBannerReloadAbortRef.current = null;
      }
      if (myGen === pageBannerReloadGenRef.current) setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => {
      cancelInflightPageBannerReload();
    };
  }, [reload, cancelInflightPageBannerReload]);

  const handleShiftOrder = (slot: PageAdSlotKey, id: number, dir: 'up' | 'down') => {
    cancelInflightPageBannerReload();
    setMap((prev) => ({
      ...prev,
      [slot]: normalizePageBannerOrdersInSlot(shiftPageBannerOrder(prev[slot], id, dir)),
    }));
  };

  const handleBannerOrderInput = (slot: PageAdSlotKey, id: number, orderStr: string) => {
    const n = parseInt(orderStr, 10);
    if (!Number.isFinite(n) || n <= 0) return;
    cancelInflightPageBannerReload();
    setMap((prev) => ({
      ...prev,
      [slot]: setPageBannerOrder(prev[slot], id, n),
    }));
  };

  const updateBanner = (
    slot: PageAdSlotKey,
    id: number,
    field: keyof Banner,
    value: string | number | boolean,
  ) => {
    cancelInflightPageBannerReload();
    setMap((prev) => ({
      ...prev,
      [slot]: prev[slot].map((b) => (b.id === id ? { ...b, [field]: value } : b)),
    }));
  };

  const handleMonthsChange = (slot: PageAdSlotKey, id: number, monthsStr: string) => {
    const months = Math.min(999, parseInt(monthsStr, 10));
    if (!Number.isFinite(months) || months < 0) return;
    cancelInflightPageBannerReload();
    setMap((prev) => {
      const list = prev[slot];
      const banner = list.find((b) => b.id === id);
      if (!banner?.startDate) return prev;
      const { extraDays } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      const endDate = endDateFromStartMonthsAndExtraDays(banner.startDate, months, extraDays);
      return {
        ...prev,
        [slot]: list.map((b) => (b.id === id ? { ...b, endDate } : b)),
      };
    });
  };

  const handleDaysChange = (slot: PageAdSlotKey, id: number, daysStr: string) => {
    const extraDays = Math.min(365, Math.max(0, parseInt(daysStr, 10) || 0));
    cancelInflightPageBannerReload();
    setMap((prev) => {
      const list = prev[slot];
      const banner = list.find((b) => b.id === id);
      if (!banner?.startDate) return prev;
      const { months } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      const endDate = endDateFromStartMonthsAndExtraDays(banner.startDate, months, extraDays);
      return {
        ...prev,
        [slot]: list.map((b) => (b.id === id ? { ...b, endDate } : b)),
      };
    });
  };

  const handleBannerEndDateChange = (slot: PageAdSlotKey, id: number, end: string) => {
    cancelInflightPageBannerReload();
    setMap((prev) => {
      const list = prev[slot];
      const banner = list.find((b) => b.id === id);
      if (!banner?.startDate || !end || end < banner.startDate) return prev;
      return {
        ...prev,
        [slot]: list.map((b) => (b.id === id ? { ...b, endDate: end } : b)),
      };
    });
  };

  const handleBannerStartDateChange = (slot: PageAdSlotKey, id: number, start: string) => {
    cancelInflightPageBannerReload();
    setMap((prev) => {
      const list = prev[slot];
      const banner = list.find((b) => b.id === id);
      if (!banner) return prev;
      const { months, extraDays } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
      return {
        ...prev,
        [slot]: list.map((b) =>
          b.id === id
            ? { ...b, startDate: start, endDate: endDateFromStartMonthsAndExtraDays(start, months, extraDays) }
            : b,
        ),
      };
    });
  };

  const handleImageUpload = async (slot: PageAdSlotKey, id: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingImage({ slot, id });
    try {
      const dataUrl = await compressImageFileForBannerDataUrl(file);
      updateBanner(slot, id, 'image', dataUrl);
    } finally {
      setCompressingImage(null);
    }
  };

  const handleAdd = (slot: PageAdSlotKey) => {
    cancelInflightPageBannerReload();
    const nid = generateDistinctBannerNumericId();
    setMap((prev) => {
      const order = nextPageBannerOrder(prev[slot]);
      const startDate = new Date().toISOString().slice(0, 10);
      const nb = {
        ...newEmptyPageBanner(nid),
        order,
        managementNo: generateBannerManagementNo(startDate),
      };
      return { ...prev, [slot]: [...prev[slot], nb] };
    });
  };

  const handleDelete = (slot: PageAdSlotKey, id: number) => {
    if (!canDeleteInUi) {
      showToast('error', '현재 등급(B·C)에서는 삭제할 수 없습니다.');
      return;
    }
    if (savingSlot !== null) {
      showToast('error', '저장 또는 삭제 처리 중입니다. 완료 후 다시 시도해 주세요.');
      return;
    }
    setConfirmDelete({ slot, id });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (savingSlot !== null) return;
    if (fetchFailed) {
      showToast(
        'error',
        '서버 목록을 불러오지 못한 상태에서는 삭제·자동 저장을 할 수 없습니다. [전체 새로고침] 후 다시 시도해 주세요.',
      );
      return;
    }
    const { slot, id } = confirmDelete;
    setConfirmDelete(null);
    cancelInflightPageBannerReload();
    setPanelError(null);

    const prev = mapRef.current;
    const rollbackMap = clonePageAdsMap(prev);
    const nextSlot = normalizePageBannerOrdersInSlot(prev[slot].filter((b) => b.id !== id));
    const nextFull: Record<PageAdSlotKey, Banner[]> = { ...prev, [slot]: nextSlot };
    setMap(nextFull);

    const validOnly = normalizePageBannerOrdersInSlot(filterValidBannersForPageAdsServer(nextSlot));
    setSavingSlot(slot);
    try {
      const validForPut = await shrinkBannerImagesForUploadIfLarge(validOnly);
      const mergedFullForApi = { ...nextFull, [slot]: validForPut };
      const r = await savePageBannersSlot(slot, validForPut, mergedFullForApi);
      if (r.ok) {
        let merged =
          r.pagesPatch && Object.keys(r.pagesPatch).length > 0
            ? mergePartialPageAdsServerResponse(mergedFullForApi, r.pagesPatch)
            : mergedFullForApi;
        const incomplete = nextSlot.filter(
          (b) => !String(b.title || '').trim() || !String(b.image || '').trim(),
        );
        if (incomplete.length > 0) {
          merged = {
            ...merged,
            [slot]: mergePersistedSlotWithIncompleteDrafts(merged[slot] || [], incomplete),
          };
        }
        setMap(merged);
        onAdsSaved?.();
        showToast('success', '서버 저장 완료');
      } else {
        setMap(rollbackMap);
        const msg = r.message || '삭제 내용을 서버에 저장하지 못했습니다.';
        setPanelError(msg);
        showToast('error', msg);
      }
    } catch (e) {
      setMap(rollbackMap);
      const msg = e instanceof Error ? e.message : String(e);
      setPanelError(msg);
      showToast('error', `삭제 저장 실패: ${msg}`);
    } finally {
      setSavingSlot(null);
    }
  };

  const handleResetSlot = async (slot: PageAdSlotKey) => {
    const remote = await fetchPageBannersMap();
    if (remote) {
      setMap((prev) => ({
        ...prev,
        [slot]: ensureAllBannersManagementNos(remote[slot] ?? []),
      }));
      showToast('success', '서버 데이터로 다시 불러왔습니다.');
    } else {
      showToast('error', '서버에서 불러오지 못했습니다. API 주소·토큰을 확인해 주세요.');
    }
  };

  const handleSaveSlot = async (slot: PageAdSlotKey) => {
    if (savingSlot !== null) return;
    if (fetchFailed) {
      showToast('error', '서버 목록을 먼저 불러온 뒤 저장해 주세요. [전체 새로고침] 후 다시 시도해 주세요.');
      return;
    }
    setPanelError(null);
    const list = map[slot];
    for (const b of list) {
      if (!b.title?.trim() || !b.image?.trim()) {
        showToast('error', `${PAGE_AD_SLOT_LABELS[slot]}: 이미지와 제목은 필수입니다.`);
        return;
      }
    }
    const rollbackMap = clonePageAdsMap(map);
    const orderedList = normalizePageBannerOrdersInSlot(list);
    setSavingSlot(slot);
    try {
      const shrunkOrdered = await shrinkBannerImagesForUploadIfLarge(orderedList);
      const mergedFullMap = { ...map, [slot]: shrunkOrdered };
      setMap(mergedFullMap);
      const r = await savePageBannersSlot(slot, shrunkOrdered, mergedFullMap);
      if (r.ok) {
        /** 슬롯 PUT이 `pages` 일부를 돌려주면 서버 canonical(노출·삭제 반영)을 병합 — 로컬만 유지 시 DB와 불일치 방지 */
        const next =
          r.pagesPatch && Object.keys(r.pagesPatch).length > 0
            ? mergePartialPageAdsServerResponse(mergedFullMap, r.pagesPatch)
            : mergedFullMap;
        setMap(next);
        onAdsSaved?.();
        showToast('success', '저장 되었습니다');
      } else {
        setMap(rollbackMap);
        setPanelError(r.message);
        showToast(
          'error',
          `저장에 실패했습니다.\n${r.message}\n\n· Nginx: admin.ilkkun.store 의 location /api/ → Node(8888) · 메인 ilkkun.store 에는 ^~ /api/mobile-page-banners 권장\n· 빌드 env: VITE_ADMIN_API_BEARER = 서버 ILKKUN_ADMIN_TOKEN\n· 서버: sudo systemctl status ilkkun-node`,
        );
      }
    } catch (e) {
      setMap(rollbackMap);
      const msg = e instanceof Error ? e.message : String(e);
      setPanelError(msg);
      showToast('error', `저장 요청 실패: ${msg}`);
    } finally {
      setSavingSlot(null);
    }
  };

  const openTrackedLink = (url: string) => {
    if (!url) return;
    try {
      const urlObj = new URL(url);
      urlObj.searchParams.append('utm_source', 'ilkkun_admin');
      urlObj.searchParams.append('utm_medium', 'page_banner_preview');
      window.open(urlObj.toString(), '_blank');
    } catch {
      window.open(url, '_blank');
    }
  };

  return (
    <div
      className="admin-page admin-env_page_ads animate-[fadeIn_0.5s_ease-out] w-full max-w-none space-y-8 pb-16 text-white"
      data-skip-global-save-toast="true"
    >
      {panelError ? (
        <div
          className="sticky top-0 z-[200] mx-0 rounded-xl border border-red-700 bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-red-900/25"
          role="alert"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <span className="min-w-0 whitespace-pre-wrap">{panelError}</span>
            <button
              type="button"
              onClick={() => setPanelError(null)}
              className="shrink-0 rounded-lg bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white hover:bg-white/30"
            >
              닫기
            </button>
          </div>
        </div>
      ) : null}

      {/* Premium Header */}
      <div className="banner-admin-page-header flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-3 text-3xl font-bold text-white">
            <LayoutTemplate size={32} className="text-cyan-400" /> 배너광고
          </h3>
          <p className="text-white/40 text-sm mt-1">페이지별 광고 배너 등록 · 관리 · 미리보기</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void reload()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} /> 전체 새로고침
          </button>
          {isFetching ? (
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-400">
              <Loader2 size={18} className="animate-spin shrink-0" />
              데이터 불러오는 중…
            </span>
          ) : null}
        </div>
      </div>

      {fetchFailed && !isFetching ? (
        <div className="max-w-4xl rounded-xl border border-amber-500/40 bg-amber-950/35 px-5 py-3 text-sm font-semibold text-amber-100 backdrop-blur-sm">
          서버에서 광고 목록을 불러오지 못했습니다. 아래가 비어 있어도 DB에는 데이터가 있을 수 있습니다. 프로덕션 빌드에{' '}
          <code className="rounded bg-black/30 px-1 font-mono text-[11px] text-amber-50">VITE_ADMIN_API_BEARER</code> 가 서버{' '}
          <code className="rounded bg-black/30 px-1 font-mono text-[11px] text-amber-50">ILKKUN_ADMIN_TOKEN</code> 과 동일한지·
          <code className="rounded bg-black/30 px-1 font-mono text-[11px] text-amber-50">VITE_ADMIN_API_BASE_URL</code>·Nginx{' '}
          <code className="rounded bg-black/30 px-1 font-mono text-[11px] text-amber-50">/api/</code>→Node 경로를 확인한 뒤{' '}
          <code className="rounded bg-black/30 px-1 font-mono text-[11px] text-amber-50">npm run build</code> 후 재배포하세요.
        </div>
      ) : null}

      {PAGE_AD_SLOT_KEYS.map((slot) => (
        <section
          key={slot}
          className="banner-admin-slot relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800/80 to-slate-900/90 p-5 shadow-2xl shadow-black/40 group hover:border-cyan-500/40 transition-all duration-300"
        >
          {/* Slot Header */}
          <div className="banner-admin-slot__header mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 bg-white/[0.02] -mx-5 -mt-5 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="w-2 h-8 rounded-full bg-cyan-500/60" />
              <h4 className="text-xl font-bold text-white">{PAGE_AD_SLOT_LABELS[slot]}</h4>
              <span className="text-xs text-white/30 font-mono">{map[slot].length}개 등록됨</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleResetSlot(slot)}
                disabled={savingSlot !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50 transition-colors"
              >
                <RefreshCw size={14} /> 되돌리기
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSlot(slot)}
                disabled={savingSlot !== null}
                data-skip-global-save-toast="true"
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 hover:bg-cyan-500 disabled:opacity-50 transition-all hover:shadow-cyan-500/30"
              >
                <Save size={14} /> {savingSlot === slot ? '저장 중…' : '이 페이지 저장'}
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {map[slot].length === 0 ? (
              <div className="py-8 text-center">
                <ImageIcon size={48} className="mx-auto mb-3 text-white/20" />
                <p className="text-sm text-white/50">등록된 배너가 없습니다. 아래에서 추가하세요.</p>
              </div>
            ) : null}
            <AnimatePresence initial={false} mode="sync">
              {map[slot].map((banner) => (
                <motion.div
                  key={`${slot}:${banner.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0, overflow: 'hidden' }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="banner-admin-card bg-gradient-to-br from-slate-800/60 to-slate-900/80 rounded-2xl border border-white/10 overflow-hidden shadow-xl shadow-black/30 hover:border-cyan-500/30 transition-all duration-300"
                >
                  {/* Card Header */}
                  <div className="banner-admin-card__header px-5 py-3 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                    <BannerAdminPreviewBadges
                      banner={banner}
                      canDelete={canDeleteInUi}
                      onDelete={() => handleDelete(slot, banner.id)}
                    />
                    <span className="text-xs text-white/30 font-mono">ID:{banner.id}</span>
                  </div>

                  <BannerAdminMixedCardBody
                    banner={banner}
                    variant="page"
                    sizeHint="1200×250 (24:5) 권장"
                    uploadInputId={`p-upload-${slot}-${banner.id}`}
                    isCompressing={
                      compressingImage?.slot === slot && compressingImage.id === banner.id
                    }
                    onImageUpload={(e) => void handleImageUpload(slot, banner.id, e)}
                    headline={
                      <BannerAdminCompactMetaFields
                        banner={banner}
                        theme="dark"
                        layoutSection="headline"
                        periodMode="months"
                        onUpdate={(field, value) => updateBanner(slot, banner.id, field, value)}
                      />
                    }
                    body={
                      <>
                        <div className="banner-admin-form-section">
                          <p className="banner-admin-form-section__title">기간 · 순서 · 링크 · 결제</p>
                          <div className="banner-admin-form-section__grid">
                            <BannerAdminCompactMetaFields
                              banner={banner}
                              theme="dark"
                              layoutSection="details"
                              spread
                              pageBannerLayout={true}
                              periodMode="months"
                              billingMode="monthly"
                              onUpdate={(field, value) => updateBanner(slot, banner.id, field, value)}
                              onStartDateChange={(start) => handleBannerStartDateChange(slot, banner.id, start)}
                              onEndDateChange={(end) => handleBannerEndDateChange(slot, banner.id, end)}
                              onMonthsChange={(v) => handleMonthsChange(slot, banner.id, v)}
                              onDaysChange={(v) => handleDaysChange(slot, banner.id, v)}
                              showInquiryToggle
                              showOrderControls
                              slotOrderSize={pageBannerOrderBounds(map[slot], banner.id)?.slotSize ?? 1}
                              orderCanUp={pageBannerOrderBounds(map[slot], banner.id)?.canUp ?? false}
                              orderCanDown={pageBannerOrderBounds(map[slot], banner.id)?.canDown ?? false}
                              onShiftOrder={(dir) => handleShiftOrder(slot, banner.id, dir)}
                              onOrderChange={(v) => handleBannerOrderInput(slot, banner.id, v)}
                              onOpenLink={() => openTrackedLink(banner.linkUrl)}
                            />
                          </div>
                        </div>
                        <div className="banner-admin-form-section">
                          <div className="banner-admin-form-section__grid">
                            <BannerAdManagerFields
                              banner={banner}
                              theme="dark"
                              spread
                              onUpdate={(field, value) => updateBanner(slot, banner.id, field, value)}
                            />
                          </div>
                          <p className="banner-admin-form-section__hint">
                            출력개월·일 → 종료일 자동 · 기간 직접 선택 가능 · 순서는 번호 또는 ▲▼ 후 저장
                          </p>
                        </div>
                      </>
                    }
                  />
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Add Button */}
            <button
              type="button"
              onClick={() => handleAdd(slot)}
              disabled={savingSlot !== null}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/10 py-4 text-white/40 transition-all hover:border-cyan-500/50 hover:bg-cyan-500/5 hover:text-cyan-400 disabled:pointer-events-none disabled:opacity-40 group cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 group-hover:bg-cyan-500/20 group-hover:border-cyan-500/30 transition-colors">
                <Plus size={20} />
              </div>
              <span className="text-sm font-bold tracking-wide">{PAGE_AD_SLOT_LABELS[slot]} 배너 추가</span>
            </button>
          </div>
          {savingSlot === slot ? (
            <div
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 rounded-2xl bg-slate-950/60 backdrop-blur-[3px]"
              aria-live="polite"
              aria-busy="true"
            >
              <Loader2 className="h-10 w-10 animate-spin text-cyan-400" aria-hidden />
              <span className="text-sm font-bold text-white">이미지 최적화·저장 중…</span>
            </div>
          ) : null}
        </section>
      ))}
      {confirmDelete ? (
        <div className="fixed inset-0 z-[290] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/95 p-6 shadow-2xl shadow-black/50 ring-1 ring-white/10">
            <p className="text-lg font-extrabold text-slate-50">배너를 삭제할까요?</p>
            <p className="mt-2 text-sm text-slate-400">
              확인하면 목록에서 제거한 뒤 <span className="font-semibold text-slate-200">유효한 배너만 서버에 자동 저장</span>
              됩니다. (미완성 카드는 전송에서 제외)
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingSlot !== null}
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={savingSlot !== null}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {savingSlot != null ? '처리 중…' : '삭제 후 저장'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <AdminToast
        open={toast.open}
        variant={toast.variant}
        message={toast.message}
        autoHideMs={toast.variant === 'success' ? 1800 : 0}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
