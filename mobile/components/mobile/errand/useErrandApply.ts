/**
 * 심부름 신청·매칭 오케스트레이션 — 100% 심부름 전용 훅(useErrandApply).
 *
 * SubPageView 본문에 인라인으로 있던 심부름 신청→진행내역(MH) 생성·등록자 금액확정(동일가)
 * 처리를 한곳으로 모은 errand 소유 모듈. 다른 메뉴(구인·구직·일당·아르바이트)의 매칭 흐름과
 * 로직을 공유하지 않으며, 심부름 컨테이너 독립화의 일부로 분리되었다.
 *
 * 책임 범위:
 *   - 신청 결제 게이트(`errandApplyPaymentCtx`) 상태 소유 + 포인트 hold 예약.
 *   - 신청 확정 시 MH 행 생성(신청자 프로필 첨부)·원글 신청 수(errandApplyCount) 누적·서버 저장·등록자 알림.
 *   - 등록자 「금액확정」(등록가 = 신청가)일 때 해당 MH만 매칭완료로 승격 + 동일 원글의 다른 진행 MH 정리·환불.
 *
 * 공유 상태(items·matchingJob·errandListApplyEntrySource)와 메뉴 전환/햄버거 토글은 SubPageView가
 * 소유하므로 setter·콜백을 파라미터로 주입받는다.
 */
import React, { useCallback, useState } from 'react';
import { getItemId } from '../utils/itemHelpers';
import { getErrandOriginListingId } from '../../../services/errand/errandOriginListingId';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { serverNow } from '../../../services/time/serverClock';
import {
  errandRepo,
  invalidateJobsMatchHistoryLiveCache,
  seedJobsMatchHistoryPeekCache,
} from '../../../services/errand/errandRepoAccess';
import {
  capturePointHold,
  getMenuFee,
  payFeeCharge,
  refundPointHold,
} from '../../../services/errand/errandPlatform';
import { loadMemberProfile, readCurrentLoginId } from '../../../services/errand/errandPlatform';
import { notifyPosterErrandMatched } from '../../../services/notification/pushService';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  isErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import { dispatchErrandTabSwitch } from './errandTabNav';
import { patchErrandApplyCount, readErrandApplyCount } from '../../../services/errand/errandApplyCount';
import { dispatchErrandMhSync } from '../../../services/errand/errandMatchMhSync';
import {
  readErrandPendingMatchHistories,
  stashErrandPendingMatchHistory,
} from '../../../services/errand/errandPendingMatchHistory';
import {
  getErrandAiRuntimeState,
  setErrandAiScanItems,
} from '../../../services/errand/errandAiAutoDispatchRuntime';
import {
  isErrandMatchHistoryCancelled,
  unmarkErrandMatchHistoryCancelled,
  unmarkErrandMatchHistoryCancelledKey,
} from '../../../services/errand/errandCancelledMatchHistory';
import { isJobDeletedLocally } from '../../../services/errand/errandDeletedJobs';

export type ErrandApplyPaymentCtx = { job: any; digits: string } | null;

export type ErrandApplyParams = {
  setItems: React.Dispatch<React.SetStateAction<any[]>>;
  setMatchingJob: (job: any | null) => void;
  setErrandListApplyEntrySource: (s: 'list' | 'ai' | null) => void;
  userName: string;
  /** 매칭 행에 신청자 역할 기록용(UserRole) */
  userRole: unknown;
  authUserId?: string;
  onMenuClick?: (menuTitle: string) => void;
  /** 심부름매칭 탭으로 전환 — 별도 「심부름완료」 페이지 이동 대신 사용 */
  onGoToMatchTab?: () => void;
  /** AI 자동배차 등 — 매칭 직후 안내 alert 없이 진행 탭으로만 이동 */
  skipPostMatchAlert?: boolean;
  toggleMenu: (open: boolean) => void;
};

export type ErrandApplyApi = {
  /** 신청 결제 게이트 컨텍스트 — PointPaymentConfirmModal 표시 제어 */
  errandApplyPaymentCtx: ErrandApplyPaymentCtx;
  setErrandApplyPaymentCtx: React.Dispatch<React.SetStateAction<ErrandApplyPaymentCtx>>;
  /** ErrandMatchingModal onApply — 신청자 제시금액 검증 후 결제 게이트 오픈 */
  /** 즉시 커밋되면 true, 결제 확인이 필요한 경우 false */
  handleErrandApplyToMatchHistory: (job: any, applicantOfferDigits?: string) => Promise<boolean>;
  /** 등록자 「금액확정」(동일가) — 해당 MH 매칭완료 승격 + 다른 진행 MH 정리 */
  handleErrandPosterFinalizeEqualOffer: (mhJob: any) => Promise<void>;
  /** 결제 확인 모달 onConfirm — hold 예약 후 MH 커밋 */
  confirmErrandApplyPointPayment: () => Promise<boolean>;
};

export function useErrandApply(params: ErrandApplyParams): ErrandApplyApi {
  const {
    setItems,
    setMatchingJob,
    setErrandListApplyEntrySource,
    userName,
    userRole,
    authUserId,
    onMenuClick,
    onGoToMatchTab,
    skipPostMatchAlert = false,
    toggleMenu,
  } = params;

  const [errandApplyPaymentCtx, setErrandApplyPaymentCtx] = useState<ErrandApplyPaymentCtx>(null);

  const commitErrandApplyToMatchHistoryInternal = useCallback(
    async (
      job: any,
      applicantOfferDigits?: string,
      payment?: { holdId: string; applyFeePoints: number; chargeId?: string },
      opts?: { mhId?: string },
    ) => {
      if (!job) return false;
      const originId = getErrandOriginListingId(job as Record<string, unknown>);
      const now = serverNow();
      const mhId = opts?.mhId ?? `mh_${originId}_${now}`;
      const matchReqUid = String(authUserId || readCurrentLoginId() || '').trim();
      const ERRAND_NEGOTIATION_MS_LOCAL = 30 * 60 * 1000;
      const applicantDigits = String(applicantOfferDigits || '').replace(/\D/g, '');
      if (!applicantDigits) {
        showAppAlert('신청자 제시금액을 입력해 주세요.');
        return false;
      }
      const effectiveDigits = applicantDigits;
      const prevApplyCount = readErrandApplyCount(job as Record<string, unknown>);
      const payAmtStr =
        effectiveDigits && Number(effectiveDigits) > 0
          ? Number(effectiveDigits).toLocaleString('ko-KR')
          : String(job.payAmount || '').trim();
      /** 동일 신청자(matchReqUid 또는 userName) 가 같은 원글에 이미 매칭 행을 가지고 있는지 — 중복 신청 방지용.
       *  본 함수는 ErrandMatchingModal 의 `errandUserAlreadyApplied` 로도 1차 차단되지만,
       *  서버 폴링/경합 상황에서도 안전하도록 한 번 더 확인합니다. */
      const sameApplicantMhRow = (row: any) => {
        if (!isErrandMatchHistoryRow(row)) return false;
        if (String(row?.matchOriginId || '').trim() !== originId) return false;
        if (isErrandMatchHistoryCancelled(row)) return false;
        const rowId = String(row?.id ?? row?._id ?? '').trim();
        if (rowId && isJobDeletedLocally(rowId)) return false;
        const reqUid = String(row?.matchRequesterUserId || '').trim();
        const reqName = String(row?.matchRequesterName || '').trim();
        if (matchReqUid && reqUid && reqUid === matchReqUid) return true;
        if (userName && reqName && reqName === userName) return true;
        return false;
      };

      /** AI 오버레이 등 items 가 비어 있어도 peek·pending·scanItems 에서 중복 신청을 막는다. */
      const precheckRows = [
        ...readErrandPendingMatchHistories(),
        ...getErrandAiRuntimeState().scanItems,
      ];
      if (precheckRows.some((i) => sameApplicantMhRow(i))) {
        showAppAlert('이미 매칭 신청한 심부름입니다.');
        return false;
      }

      /**
       * 취소 시 merge key(origin|신청자) 가 session 에 남으면
       * prepareErrandMatchTabRows → filterOutCancelled 가 재신청 MH 를 숨김.
       * 재신청 직전에 해제(구인 unmark* 와 동일).
       */
      {
        const clearKey = matchReqUid
          ? `${originId}|u:${matchReqUid}`
          : userName
            ? `${originId}|n:${userName}`
            : '';
        if (clearKey) unmarkErrandMatchHistoryCancelledKey(clearKey);
      }

      /** 심부름은 여러 명이 동시에 매칭 신청 가능 — 기존 다른 신청자의 매칭 행은 제거하지 않습니다. */
      let matchHistoryClone: Record<string, unknown> | undefined;
      let originalUpdate: Record<string, unknown> | undefined;
      let alreadyApplied = false;
      setItems((prev) => {
        if (prev.some((i) => sameApplicantMhRow(i))) {
          alreadyApplied = true;
          return prev;
        }
        /** 새 신청자 1명 추가 — 기존 대기 매칭 행은 그대로 유지 */
        const nextApplyCount = prevApplyCount + 1;
        /** 신청자 프로필을 매칭 행에 미리 채워 등록자 측 「신청자 정보」 박스가 즉시 표시되도록 함.
         *  매칭 행은 일반적으로 등록자 정보를 `...job` 으로 상속하므로, 신청자 정보는 별도 키로 따로 둔다. */
        const applicantProfile = matchReqUid ? loadMemberProfile(matchReqUid) : null;
        const applicantPhotoUrl =
          applicantProfile?.images?.profile ||
          applicantProfile?.images?.storePhoto ||
          '';
        const applicantMemberNoRaw = String(applicantProfile?.memberNo || '').trim();
        const applicantPhoneRaw =
          String(applicantProfile?.phone || applicantProfile?.business?.phone || '').trim();
        const applicantEmailLocalPart = String(applicantProfile?.emailLocal || '').trim();
        const applicantEmailDomainPart = String(applicantProfile?.emailDomain || '').trim();
        const applicantEmailRaw =
          applicantEmailLocalPart && applicantEmailDomainPart
            ? `${applicantEmailLocalPart}@${applicantEmailDomainPart}`
            : '';
        const applicantAddrMain = String(applicantProfile?.addressMain || '').trim();
        const applicantAddrDetail = String(applicantProfile?.detailAddress || '').trim();
        const applicantAddress = [applicantAddrMain, applicantAddrDetail]
          .filter(Boolean)
          .join(' ')
          .trim();
        const applicantAgeRaw = String(applicantProfile?.age || '').trim();
        const originAuthorUid = String(
          (job as any).authorUserId || (job as any).userId || (job as any).matchOriginAuthorUserId || '',
        ).trim();
        const originAuthorName = String(
          (job as any).matchOriginAuthorName ||
            (job as any).name ||
            (job as any).storeName ||
            (job as any).businessName ||
            '',
        ).trim();
        const originAuthorMemberNo = String(
          (job as any).matchOriginAuthorMemberNo ||
            (job as any).authorMemberNo ||
            (job as any).memberNo ||
            '',
        ).trim();
        const originAuthorAccountType = String(
          (job as any).matchOriginAuthorAccountType || (job as any).authorAccountType || '',
        ).trim();
        matchHistoryClone = {
          ...job,
          id: mhId,
          _localUpdatedAt: now,
          status: '확정대기',
          isMatching: false,
          matchedAt: now,
          isMatchHistory: true,
          isAuctionMatchHistory: false,
          /** 카테고리·페이지 누락 시 진행 탭에서 recruit MH 로 오분류되어 필터아웃됨 */
          category: ERRAND_CATEGORY_CANONICAL,
          page: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
          matchOriginId: originId,
          matchSourcePage: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
          ...(originAuthorUid
            ? {
                matchOriginAuthorUserId: originAuthorUid,
                authorUserId: originAuthorUid,
                userId: originAuthorUid,
              }
            : {}),
          ...(originAuthorName ? { matchOriginAuthorName: originAuthorName } : {}),
          ...(originAuthorMemberNo
            ? {
                matchOriginAuthorMemberNo: originAuthorMemberNo,
                memberNo: originAuthorMemberNo,
                authorMemberNo: originAuthorMemberNo,
              }
            : {}),
          ...(originAuthorAccountType
            ? {
                matchOriginAuthorAccountType: originAuthorAccountType,
                authorAccountType: originAuthorAccountType,
              }
            : {}),
          matchRequesterName: userName,
          matchRequesterRole: userRole,
          ...(matchReqUid
            ? {
                matchRequesterUserId: matchReqUid,
                matchRequesterLoginId: matchReqUid,
              }
            : {}),
          matchedPartner: {
            name: userName,
            role: userRole,
            phone: applicantPhoneRaw || '',
          },
          /** 등록자 측 「신청자 정보」 박스용 — 신청자 본인 프로필을 미리 첨부.
           *  서버에는 그대로 저장되므로 다음 GET /api/jobs 응답에서도 유지됩니다. */
          ...(applicantPhotoUrl ? { matchRequesterPhotoUrl: applicantPhotoUrl } : {}),
          ...(applicantMemberNoRaw
            ? { matchRequesterMemberNo: applicantMemberNoRaw }
            : {}),
          ...(applicantPhoneRaw ? { matchRequesterPhone: applicantPhoneRaw } : {}),
          ...(applicantEmailRaw ? { matchRequesterEmail: applicantEmailRaw } : {}),
          ...(applicantAddress ? { matchRequesterAddress: applicantAddress } : {}),
          ...(applicantAgeRaw ? { matchRequesterAge: applicantAgeRaw } : {}),
          errandDeadlineAt: now + ERRAND_NEGOTIATION_MS_LOCAL,
          errandMatchRequestedAt: now,
          errandCurrentOfferDigits: effectiveDigits,
          ...(effectiveDigits ? { payAmount: payAmtStr } : {}),
          ...(applicantDigits ? { errandApplicantSuggestedDigits: applicantDigits } : {}),
          errandPosterOfferCount: 0,
          errandRunnerOfferCount: applicantDigits ? 1 : 0,
          errandStatus: 'matching',
          /** 포인트 hold 식별자·금액 — 매칭완료(capture) 또는 취소·만료(refund) 시 사용 */
          ...(payment?.holdId ? { errandApplyPointHoldId: payment.holdId } : {}),
          ...(payment?.applyFeePoints
            ? { errandApplyPointHoldAmount: payment.applyFeePoints }
            : {}),
          /** 건당매칭비용 서버 결제 id — 신청 취소 시 서버가 이 값으로 환급 대상을 찾는다 */
          ...(payment?.chargeId ? { matchFeeChargeId: payment.chargeId } : {}),
        };
        /** 규칙: 누구라도 매칭(신청)이 시작되면 원글은 `대기중` → `매칭중`.
         *  여러 명 동시 신청 가능 — 신청자 수는 `errandApplyCount` 로 누적. */
        originalUpdate = {
          ...job,
          _localUpdatedAt: now,
          status: '매칭중',
          isMatching: false,
          matchedAt: undefined,
          matchRequesterName: undefined,
          matchRequesterUserId: undefined,
          matchedPartner: undefined,
          ...patchErrandApplyCount(nextApplyCount),
          errandDeadlineAt: 0,
          errandMatchRequestedAt: 0,
          errandStatus: 'open',
        };
        return [
          matchHistoryClone,
          ...prev.map((i) =>
            getErrandOriginListingId(i as Record<string, unknown>) === originId ? originalUpdate : i,
          ),
        ];
      });
      if (alreadyApplied) {
        showAppAlert('이미 매칭 신청한 심부름입니다.');
        return false;
      }
      if (!matchHistoryClone || !originalUpdate) {
        showAppAlert('매칭 정보를 처리하지 못했습니다.');
        return false;
      }
      unmarkErrandMatchHistoryCancelled(matchHistoryClone as Record<string, unknown>);

      /** API 대기 전 — 전역 MH 캐시·진행 탭 즉시 반영 (Single Source of Truth) */
      try {
        invalidateJobsMatchHistoryLiveCache();
        stashErrandPendingMatchHistory(matchHistoryClone as Record<string, unknown>);
        seedJobsMatchHistoryPeekCache([matchHistoryClone as any]);
        dispatchErrandMhSync({
          matchHistoryId: String(getItemId(matchHistoryClone)),
          matchHistory: matchHistoryClone as Record<string, unknown>,
          origin: originalUpdate as Record<string, unknown>,
        });
        const scanPrev = getErrandAiRuntimeState().scanItems;
        setErrandAiScanItems([
          { ...(matchHistoryClone as Record<string, unknown>), isMatchHistory: true },
          originalUpdate as Record<string, unknown>,
          ...scanPrev,
        ]);
      } catch {
        /* ignore — 다음 동기화가 보정 */
      }

      dispatchErrandTabSwitch('match');
      queueMicrotask(() => {
        onGoToMatchTab?.();
        if (!onGoToMatchTab) onMenuClick?.(ERRAND_SUBPAGE_OR_LIST_CONTEXT);
      });
      setMatchingJob(null);
      setErrandListApplyEntrySource(null);
      try {
        toggleMenu(false);
      } catch {
        /* ignore */
      }

      /**
       * 서버 저장 순서: MH 생성 먼저 → 원글은 협상 허용 키만 PATCH.
       * (예전: 원글 전체 PATCH → 신청자 403 → MH 미생성 → 등록자 심부름진행 공백)
       */
      void (async () => {
        const updateJob = errandRepo.updateErrandJob;
        const createJob = errandRepo.createErrandJob;
        try {
          if (!createJob) throw new Error('createErrandJob unavailable');
          const saved = await createJob(matchHistoryClone, { skipListRefresh: true });
          const savedRow = {
            ...(matchHistoryClone as Record<string, unknown>),
            ...(saved as Record<string, unknown>),
            isMatchHistory: true,
            category: ERRAND_CATEGORY_CANONICAL,
            page: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
            matchSourcePage: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
            ...(matchReqUid
              ? {
                  matchRequesterUserId:
                    String(
                      (saved as { matchRequesterUserId?: string })?.matchRequesterUserId ||
                        matchReqUid,
                    ).trim() || matchReqUid,
                  matchRequesterLoginId:
                    String(
                      (saved as { matchRequesterLoginId?: string })?.matchRequesterLoginId ||
                        matchReqUid,
                    ).trim() || matchReqUid,
                }
              : {}),
          };
          stashErrandPendingMatchHistory(savedRow);
          seedJobsMatchHistoryPeekCache([savedRow as any]);
          unmarkErrandMatchHistoryCancelled(savedRow);
          dispatchErrandMhSync({
            matchHistoryId: String(getItemId(savedRow)),
            matchHistory: savedRow,
            origin: originalUpdate as Record<string, unknown>,
          });
        } catch (e) {
          console.error('[errand-apply] MH create failed', e);
          const message = e instanceof Error ? e.message : String(e || '');
          if (/이미.*매칭|already.*match|already.*appl/i.test(message)) {
            setItems((prev) =>
              prev.map((row) =>
                getErrandOriginListingId(row as Record<string, unknown>) === originId
                  ? {
                      ...row,
                      status: '매칭중',
                      isMatching: true,
                      errandStatus: 'matching',
                      _localUpdatedAt: Date.now(),
                    }
                  : row,
              ),
            );
            showAppAlert('이미 매칭 신청한 심부름입니다.');
          } else {
            showAppAlert(
              '매칭 신청 서버 저장에 실패했습니다. 네트워크 확인 후 다시 시도해 주세요.',
            );
          }
          return;
        }

        /** 원글 상태·신청수 — 협상 화이트리스트만 (신청자도 PATCH 가능) */
        try {
          if (!updateJob || !originId) return;
          const applyCount =
            Number((originalUpdate as { errandApplyCount?: unknown }).errandApplyCount) ||
            prevApplyCount + 1;
          await updateJob(
            {
              id: originId,
              status: '매칭중',
              isMatching: false,
              errandStatus: 'open',
              errandApplyCount: applyCount,
              recruitCurrent: applyCount,
              errandDeadlineAt: 0,
              errandMatchRequestedAt: 0,
              /** 협상 참가자 게이트 — 신청자 loginId */
              ...(matchReqUid ? { matchRequesterUserId: matchReqUid } : {}),
              ...(userName ? { matchRequesterName: userName } : {}),
            } as Parameters<typeof updateJob>[0],
            { skipListRefresh: true },
          );
        } catch (e) {
          console.warn('[errand-apply] origin status patch failed (MH already saved)', e);
        }
      })();

      try {
        const receiptForKey = String((job as any).listingReceiptNo || '').trim();
        const matchKey = receiptForKey
          ? `errand-match:${receiptForKey}`
          : `errand-match:${originId}:${now}`;
        const posterStoreName = String(job?.name || job?.title || ERRAND_CATEGORY_CANONICAL).trim();
        const bodyLine = `${posterStoreName} · ${userName} 님이 매칭을 신청했습니다.`;
        notifyPosterErrandMatched(matchKey, { title: `${ERRAND_CATEGORY_CANONICAL} 매칭`, bodyLine });
      } catch {
        /* ignore */
      }

      if (!skipPostMatchAlert) {
        showAppAlert('30분 이내 승낙,취소,금액제시를 진행해 주세요');
      }
      return true;
    },
    [
      authUserId,
      userName,
      userRole,
      onMenuClick,
      onGoToMatchTab,
      skipPostMatchAlert,
      toggleMenu,
      setItems,
      setMatchingJob,
      setErrandListApplyEntrySource,
    ],
  );

  /**
   * 등록자가 진행내역에서 「금액확정」을 눌렀을 때(등록 제시액 = 신청 제시액인 경우만 호출).
   * 해당 매칭 행만 매칭완료로 올리고, 같은 원글의 다른 진행 매칭 행은 삭제하며 원글·당사자 데이터만 남깁니다.
   */
  const handleErrandPosterFinalizeEqualOffer = useCallback(
    async (mhJob: any) => {
      if (!mhJob) return;
      const mhId = String(getItemId(mhJob));
      const originId = String((mhJob as any).matchOriginId || '').trim();
      if (!originId) return;
      const applicantDigits = String(
        (mhJob as any).errandApplicantSuggestedDigits ||
          (mhJob as any).errandCurrentOfferDigits ||
          '',
      ).replace(/\D/g, '');
      if (!applicantDigits) {
        showAppAlert('신청자 제시금액이 없습니다.');
        return;
      }
      const now = Date.now();
      let loserIds: string[] = [];
      let matchHistoryClone: Record<string, unknown> | undefined;
      let originalUpdate: Record<string, unknown> | undefined;

      setItems((prev) => {
        const currentMh = prev.find((i) => String(getItemId(i)) === mhId) as any;
        if (!currentMh || !currentMh.isMatchHistory) {
          matchHistoryClone = undefined;
          originalUpdate = undefined;
          return prev;
        }
        const origin = prev.find(
          (i) => !(i as any).isMatchHistory && String(getItemId(i)) === originId,
        ) as any;
        if (!origin) {
          matchHistoryClone = undefined;
          originalUpdate = undefined;
          return prev;
        }

        for (const L of prev) {
          if (!(L as any).isMatchHistory) continue;
          if (String((L as any).matchOriginId || '').trim() !== originId) continue;
          if (String(getItemId(L)) === mhId) continue;
          const hid = String((L as any).errandApplyPointHoldId || '').trim();
          if (hid) {
            try {
              refundPointHold(hid);
            } catch {
              /* ignore */
            }
          }
        }
        loserIds = prev
          .filter(
            (i) =>
              (i as any).isMatchHistory &&
              String((i as any).matchOriginId || '').trim() === originId &&
              String(getItemId(i)) !== mhId,
          )
          .map((i) => String(getItemId(i)));

        const payAmtStr = Number(applicantDigits).toLocaleString('ko-KR');
        matchHistoryClone = {
          ...currentMh,
          status: '매칭완료',
          isMatching: false,
          errandDeadlineAt: 0,
          errandCurrentOfferDigits: applicantDigits,
          errandApplicantSuggestedDigits: applicantDigits,
          payAmount: payAmtStr,
          errandStatus: 'matched',
          errandCompletedAt: now,
          ownerAttendanceOk: true,
          requesterAttendanceOk: true,
          reviewEligible: true,
        };
        originalUpdate = {
          ...origin,
          status: '매칭완료',
          isMatching: false,
          ...patchErrandApplyCount(1),
          errandDeadlineAt: 0,
          errandMatchRequestedAt: 0,
          errandStatus: 'matched',
          errandCompletedAt: now,
        };

        return prev
          .filter((i) => {
            if (!(i as any).isMatchHistory) return true;
            if (String((i as any).matchOriginId || '').trim() !== originId) return true;
            return String(getItemId(i)) === mhId;
          })
          .map((i) => {
            if (String(getItemId(i)) === mhId) return matchHistoryClone as any;
            if (String(getItemId(i)) === originId && !(i as any).isMatchHistory)
              return originalUpdate as any;
            return i;
          });
      });

      if (!matchHistoryClone || !originalUpdate) {
        showAppAlert('매칭 정보를 찾을 수 없습니다.');
        return;
      }

      const holdId = String((mhJob as any).errandApplyPointHoldId || '').trim();
      if (holdId) {
        try {
          capturePointHold(holdId);
        } catch {
          /* ignore */
        }
      }

      try {
        const del = errandRepo.deleteErrandJob as ((x: string | number) => Promise<void>) | undefined;
        if (del) {
          for (const lid of loserIds) {
            try {
              await del(lid);
            } catch {
              /* ignore */
            }
          }
        }
      } catch (e) {
        console.error(e);
      }
      try {
        const updateJob = errandRepo.updateErrandJob;
        if (updateJob) {
          await updateJob(originalUpdate);
          await updateJob(matchHistoryClone);
        }
      } catch (e) {
        console.error(e);
      }
      try {
        invalidateJobsMatchHistoryLiveCache();
      } catch {
        /* ignore */
      }
      try {
        toggleMenu(false);
      } catch {
        /* ignore */
      }
      setMatchingJob(null);
      setErrandListApplyEntrySource(null);
      dispatchErrandTabSwitch('match');
      queueMicrotask(() => {
        onGoToMatchTab?.();
      });
      showAppAlert(
        `매칭이 완료되었습니다.\n같은 ${ERRAND_CATEGORY_CANONICAL}의 다른 진행 건은 정리되었으며, 「심부름매칭」 탭에서 확인할 수 있습니다.`,
      );
    },
    [onGoToMatchTab, toggleMenu, setItems, setMatchingJob, setErrandListApplyEntrySource],
  );

  const handleErrandApplyToMatchHistory = useCallback(
    async (job: any, applicantOfferDigits?: string) => {
      if (!job) return false;
      const applicantDigits = String(applicantOfferDigits || '').replace(/\D/g, '');
      if (!applicantDigits) {
        showAppAlert('신청자 제시금액을 입력해 주세요.');
        return false;
      }
      const originId = getErrandOriginListingId(job as Record<string, unknown>);
      const fee = getMenuFee(ERRAND_CATEGORY_CANONICAL).applyFee;
      if (fee <= 0) {
        const mhId = `mh_${originId}_${Date.now()}`;
        return (await commitErrandApplyToMatchHistoryInternal(job, applicantDigits, undefined, {
          mhId,
        })) === true;
      }
      setErrandApplyPaymentCtx({ job, digits: applicantDigits });
      return false;
    },
    [commitErrandApplyToMatchHistoryInternal],
  );

  const confirmErrandApplyPointPayment = useCallback(async () => {
    if (!errandApplyPaymentCtx) return false;
    const { job, digits } = errandApplyPaymentCtx;
    const originId = getErrandOriginListingId(job as Record<string, unknown>);
    const mhId = `mh_${originId}_${Date.now()}`;
    const fee = getMenuFee(ERRAND_CATEGORY_CANONICAL).applyFee;
    /** 건당매칭비용 — 서버가 관리자 설정 금액을 계산·차감하고 결제 id 를 준다 */
    let charge: { id: string; totalWon: number } | null = null;
    if (fee > 0) {
      const paid = await payFeeCharge({
        kind: 'match',
        menuKey: ERRAND_CATEGORY_CANONICAL,
        targetId: `mh_${originId}`,
        originId: String(originId || ''),
      });
      if (!paid.ok) {
        showAppAlert(paid.message || '포인트 결제에 실패했습니다.');
        return false;
      }
      if (paid.charge?.id) {
        charge = { id: String(paid.charge.id), totalWon: Number(paid.charge.totalWon) || 0 };
      }
    }
    const ok = await commitErrandApplyToMatchHistoryInternal(
      job,
      digits,
      charge
        ? { holdId: charge.id, applyFeePoints: charge.totalWon, chargeId: charge.id }
        : undefined,
      { mhId },
    );
    setErrandApplyPaymentCtx(null);
    return ok === true;
  }, [errandApplyPaymentCtx, commitErrandApplyToMatchHistoryInternal]);

  return {
    errandApplyPaymentCtx,
    setErrandApplyPaymentCtx,
    handleErrandApplyToMatchHistory,
    handleErrandPosterFinalizeEqualOffer,
    confirmErrandApplyPointPayment,
  };
}
