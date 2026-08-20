/**

 * 라우트·메뉴와 독립된 심부름 AI 자동배차 전역 오버레이.

 *

 * MobileApp 루트의 직계 자식으로만 사용한다. proposalJob 하나만 화면 표시 기준으로

 * 삼으므로 구인·구직·상점 등 어떤 페이지 위에서도 동일하게 전면 표시된다.

 */

import React, { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { createPortal } from 'react-dom';

import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

import { getMenuFee, recruitMatchPaymentTitle } from '../../../services/errand/errandPlatform';

import { showAppAlert } from '../../../services/ui/appAlertStore';

import { stopErrandAiProposalLoop } from '../../../services/ui/playRegistrationSound';

import { getIlkkunPortalRoot } from '../common/ilkkunPortalRoot';

import { useErrandApply } from './useErrandApply';

import {

  finalizeErrandAiProposalAction,

  getErrandAiProposalId,

  getErrandAiProposalJobOnlySnapshot,

  getErrandAiScanItemsSnapshot,

  subscribeErrandAiProposalJobOnly,

  clearErrandAiProposalJob,

} from '../../../services/errand/errandAiAutoDispatchRuntime';

import { buildErrandAiProposalMapRoutes } from '../../../services/errand/errandAiMapRoutes';

import {

  acceptErrandDispatch,

  rejectErrandDispatchOffer,

} from '../../../services/errand/errandDispatchApi';

import { getErrandOriginListingId } from '../../../services/errand/errandOriginListingId';

import { nativeErrandMapForceResetPresentation } from '../../../services/map/nativeErrandMapBridge';

/** isolation: 상세 UI는 lazy — Gate에서 AI ON 시 preload로 Suspense 깜박임 완화 */
const ErrandAiProposalModal = lazy(() => import('./modals/ErrandAiProposalModal'));

const PointPaymentConfirmModal = lazy(() => import('../modals/PointPaymentConfirmModal'));



export type ErrandAiProposalOverlayProps = {

  userName: string;

  userRole?: unknown;

  authUserId?: string;

  /** 상태 기반 MobileApp에서 심부름 진행(매칭) 탭으로 전환하는 브리지 */

  onOpenProgress: () => void;

};



export default memo(function ErrandAiProposalOverlay({

  userName,

  userRole,

  authUserId,

  onOpenProgress,

}: ErrandAiProposalOverlayProps) {

  const [, setOverlayItems] = useState<any[]>([]);

  /** 성공 뒤 React가 다음 화면을 그리기 전 AI DOM을 즉시 제거하는 안전장치 */

  const [forceClosed, setForceClosed] = useState(false);

  const lastMapResetIdRef = useRef('');



  const proposalJob = useSyncExternalStore(

    subscribeErrandAiProposalJobOnly,

    () => getErrandAiProposalJobOnlySnapshot().proposalJob,

    () => null,

  );



  const proposalJobId = proposalJob ? getErrandAiProposalId(proposalJob) : '';

  const overlayVisible = Boolean(proposalJob && !forceClosed);

  const frozenScanRef = useRef<any[]>([]);

  const frozenScanJobRef = useRef('');

  if (proposalJobId && frozenScanJobRef.current !== proposalJobId) {

    frozenScanJobRef.current = proposalJobId;

    frozenScanRef.current = getErrandAiScanItemsSnapshot();

  }

  if (!proposalJobId) {

    frozenScanJobRef.current = '';

    frozenScanRef.current = [];

  }

  const mapScanItems = frozenScanRef.current;



  const mapRoutes = useMemo(() => {

    if (!proposalJob) return [];

    return buildErrandAiProposalMapRoutes(proposalJob, mapScanItems, {

      userName,

      authUserId,

    });

  }, [proposalJob, userName, authUserId, proposalJobId, mapScanItems]);



  const {

    errandApplyPaymentCtx,

    setErrandApplyPaymentCtx,

    handleErrandApplyToMatchHistory,

    confirmErrandApplyPointPayment,

  } = useErrandApply({

    setItems: setOverlayItems,

    /** AI 제안 해제는 completeAiMatch의 성공 가드 한 곳에서만 수행한다. */

    setMatchingJob: () => {},

    setErrandListApplyEntrySource: () => {},

    userName,

    userRole,

    authUserId,

    toggleMenu: () => {},

    onGoToMatchTab: onOpenProgress,

    skipPostMatchAlert: true,

  });



  const completeAiMatch = useCallback(async () => {

    setForceClosed(true);

    stopErrandAiProposalLoop();

    finalizeErrandAiProposalAction(proposalJob, 'match');

    onOpenProgress();

  }, [proposalJob, onOpenProgress]);



  const rejectOfferBestEffort = useCallback((job: Record<string, unknown> | null) => {

    if (!job) return;

    const listingId = getErrandOriginListingId(job);

    const offerId = job.__errandDispatchOfferId;

    void rejectErrandDispatchOffer({

      listingId,

      offerId: offerId != null ? (offerId as string | number) : undefined,

    }).catch(() => {});

  }, []);



  const onReject = useCallback(() => {

    setForceClosed(true);

    stopErrandAiProposalLoop();

    if (proposalJob) {

      rejectOfferBestEffort(proposalJob);

      finalizeErrandAiProposalAction(proposalJob, 'reject');

    } else clearErrandAiProposalJob();

  }, [proposalJob, rejectOfferBestEffort]);



  useEffect(() => {

    if (!overlayVisible) return;

    const onBack = (e: Event) => {

      e.preventDefault();

      onReject();

    };

    window.addEventListener('ilkkun-errand-ai-proposal-back', onBack);

    return () => window.removeEventListener('ilkkun-errand-ai-proposal-back', onBack);

  }, [overlayVisible, onReject]);



  const onTimeout = useCallback(() => {

    setForceClosed(true);

    stopErrandAiProposalLoop();

    if (proposalJob) {

      rejectOfferBestEffort(proposalJob);

      finalizeErrandAiProposalAction(proposalJob, 'timeout');

    } else clearErrandAiProposalJob();

  }, [proposalJob, rejectOfferBestEffort]);



  /** 서버 배정 권한 먼저 — accept 성공 후에만 MH */

  const acceptDispatchFirst = useCallback(async (job: Record<string, unknown>) => {

    const listingId = getErrandOriginListingId(job);

    if (!listingId) {

      showAppAlert('배차 대상 정보를 확인할 수 없습니다.');

      return false;

    }

    const result = await acceptErrandDispatch(listingId);

    if (!result.ok) {

      showAppAlert(

        result.message ||

          (result.status === 409

            ? '이미 다른 기사에게 배정되었습니다.'

            : '배차 수락에 실패했습니다. 다시 시도해 주세요.'),

      );

      return false;

    }

    return true;

  }, []);



  const onMatch = useCallback(

    async (digits: string) => {

      if (!proposalJob) return;

      try {

        const accepted = await acceptDispatchFirst(proposalJob);

        if (!accepted) return;

        const committed = await handleErrandApplyToMatchHistory(proposalJob, digits);

        if (committed) {

          await completeAiMatch();

        }

      } catch (e) {

        console.error('[errand-ai] match apply failed', e);

        showAppAlert(

          e instanceof Error ? e.message : '매칭 신청 중 오류가 발생했습니다. 다시 시도해 주세요.',

        );

      }

    },

    [proposalJob, handleErrandApplyToMatchHistory, completeAiMatch, acceptDispatchFirst],

  );



  const onConfirmPayment = useCallback(async () => {

    if (!proposalJob) return false;

    const accepted = await acceptDispatchFirst(proposalJob);

    if (!accepted) return false;

    const committed = await confirmErrandApplyPointPayment();

    if (committed) {

      await completeAiMatch();

    }

    return committed;

  }, [confirmErrandApplyPointPayment, completeAiMatch, proposalJob, acceptDispatchFirst]);



  /** 새 proposalJob id — 이전 상세·지도만 정리(동일 id 재주입 시 맵 리셋 금지) */

  useEffect(() => {

    if (!proposalJobId) {

      lastMapResetIdRef.current = '';

      return;

    }

    if (lastMapResetIdRef.current === proposalJobId) return;

    lastMapResetIdRef.current = proposalJobId;

    setForceClosed(false);

    try {

      window.dispatchEvent(new CustomEvent('ilkkun-errand-match-close-overlay'));

      window.dispatchEvent(new CustomEvent('ilkkun-errand-close-list-detail'));

    } catch {

      /* ignore */

    }

    void nativeErrandMapForceResetPresentation();

  }, [proposalJobId]);



  useEffect(() => {

    if (!overlayVisible) {

      stopErrandAiProposalLoop();

    }

  }, [overlayVisible]);



  const portalRoot = typeof document !== 'undefined' ? getIlkkunPortalRoot() : null;

  if (!portalRoot) return null;



  return createPortal(

    <>

      <div

        id="ilkkun-errand-ai-overlay"

        data-errand-ai-overlay={overlayVisible ? 'active' : 'idle'}

        data-page-id="ai-proposal-detail"

        className="absolute inset-0 flex h-full max-h-full min-h-0 w-full flex-col items-stretch justify-stretch bg-[#030712]"

        style={{

          zIndex: 99999,

          pointerEvents: overlayVisible ? 'auto' : 'none',

          visibility: overlayVisible ? 'visible' : 'hidden',

          opacity: overlayVisible ? 1 : 0,

          background: '#030712',

          transition: 'none',

        }}

        aria-hidden={!overlayVisible}

      >

        {overlayVisible && proposalJob ? (

          <Suspense fallback={null}>

            <ErrandAiProposalModal

              key={`ai-proposal-detail-${proposalJobId}`}

              open

              job={proposalJob}

              mapRoutes={mapRoutes}

              onReject={onReject}

              onTimeout={onTimeout}

              onMatch={onMatch}

            />

          </Suspense>

        ) : null}

      </div>

      <Suspense fallback={null}>

        <PointPaymentConfirmModal

          isOpen={!!errandApplyPaymentCtx}

          title={recruitMatchPaymentTitle(ERRAND_CATEGORY_CANONICAL)}

          subtitle="결제 확인은 매칭완료 시점에 실제 차감됩니다. 매칭 신청 취소·만료·미완료 시 예약 확인은 자동 환불됩니다."

          confirmPaidLabel="결제매칭"

          variant="recruitMatch"

          amount={getMenuFee(ERRAND_CATEGORY_CANONICAL).applyFee}

          onCancel={() => setErrandApplyPaymentCtx(null)}

          onConfirm={onConfirmPayment}

        />

      </Suspense>

    </>,

    portalRoot,

  );

});


