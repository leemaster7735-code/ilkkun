/**
 * 심부름 AI 자동배차 — 씬 클라이언트 (얇은 UI).
 *
 * 서버/DB 가 규칙·후보·제안·워밍업(10초)·반경(3km)·거절 쿨다운을 전부 처리한다.
 * 모바일은:
 *  - ON/OFF → Native FGS GPS start/stop + `/errand/driver/location`
 *  - SSE·FCM·이벤트로 offer 수신 (주기 HTTP pull 없음)
 *  - 수락/거절 버튼 API 호출
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  readErrandAiGpsOnce,
  stopErrandAiNativeGps,
  syncErrandAiNativeGpsWithSession,
  type ErrandAiLatLng,
} from '../../../services/errand/errandAiNativeGps';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';
import {
  ensureNativeLocationPermission,
  NATIVE_LOCATION_PERMISSION_DENIED_KO,
} from '../../../services/native/nativeAppPermissions';
import { ensureFcmTokenRegistered } from '../../../services/notification/fcmRegistration';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { unlockErrandAiProposalAudioForGesture } from '../../../services/ui/playRegistrationSound';
import {
  errandAiWarmupRemainSec,
  isErrandAiWarmupReady,
  readErrandAiSession,
  sessionOnDisable,
  sessionOnEnable,
  writeErrandAiSession,
  type ErrandAiSessionPersisted,
} from '../../../services/errand/errandAiAutoDispatchSession';
import {
  clearErrandAiProposalDismissals,
  clearErrandAiProposalJob,
  clearErrandAiProposalQueue,
  finalizeErrandAiProposalAction,
  getErrandAiRuntimeState,
  setErrandAiProposalJob,
  setErrandAiRuntimeState,
  subscribeErrandAiRuntime,
} from '../../../services/errand/errandAiAutoDispatchRuntime';
import {
  clearErrandDriverLocationThrottle,
  fetchErrandDispatchSelfCheck,
  postErrandDriverLocation,
  rejectErrandDispatchOffer,
} from '../../../services/errand/errandDispatchApi';
import {
  clearErrandAiStatusHint,
  setErrandAiStatusHint,
} from '../../../services/errand/errandAiStatusHintStore';
import {
  ensureAppForegroundListeners,
  isAppForeground,
  subscribeAppForeground,
} from '../../../services/realtime/appForegroundState';
import {
  getErrandAiOfferSoftPollMs,
  shouldAllowErrandAiOfferJsSoftPoll,
  subscribeEventDrivenGate,
} from '../../../services/realtime/eventDrivenPollPolicy';
import { getErrandOriginListingId } from '../../../services/errand/errandOriginListingId';
import { isErrandAiDispatchEnabled } from '../../../services/errand/errandAiDispatchConfigStore';
import { isErrandListingPosterMine } from '../../../services/errand/errandAiAutoDispatch';
import { resolveErrandAiProposalFromActiveOffer } from '../../../services/errand/errandAiProposalPush';
import { ensureErrandAiProposalNotificationChannel } from '../../../services/errand/errandAiProposalNotification';
import {
  setErrandAiLongRunBatterySaver,
} from '../../../services/utils/batterySaverStore';
import {
  rememberErrandAiGps,
  readLastErrandAiGps,
} from '../../../services/errand/errandAiLastGps';
import { useErrandAiDispatchConfig } from './useErrandAiDispatchConfig';

let adminDisabledNoticeShown = false;

/** AI ON 10분 이상 지속 시 GPS·폴링 주기 완화 */
const ERRAND_AI_LONG_RUN_BATTERY_SAVER_MS = 10 * 60 * 1_000;

export type ErrandAiAutoDispatchParams = {
  items?: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  engineActive?: boolean;
};

export type ErrandAiAutoDispatchApi = {
  errandAiAutoDispatchEnabled: boolean;
  errandAiEnableBusy: boolean;
  proposalJob: Record<string, unknown> | null;
  enableErrandAiAutoDispatch: () => Promise<void>;
  disableErrandAiAutoDispatch: () => void;
  handleErrandAutoDispatchReject: (job: any) => void;
  handleErrandAutoDispatchTimeout: (job?: any) => void;
  clearProposal: () => void;
};

function syncSessionToRuntime(session: ErrandAiSessionPersisted): void {
  writeErrandAiSession(session);
  setErrandAiRuntimeState((prev) => ({ ...prev, session }));
}

export function useErrandAiAutoDispatch(
  params: ErrandAiAutoDispatchParams,
): ErrandAiAutoDispatchApi {
  const { userName, authUserId, engineActive = true } = params;

  const runtime = useSyncExternalStore(
    subscribeErrandAiRuntime,
    getErrandAiRuntimeState,
    getErrandAiRuntimeState,
  );

  const session = runtime.session;
  const proposalJob = runtime.proposalJob;
  const adminEnabled = useErrandAiDispatchConfig().enabled;
  const enabled = session.enabled === true && adminEnabled;

  const [enableBusy, setEnableBusy] = useState(false);
  const enableGenRef = useRef(0);
  const enableBusyRef = useRef(false);
  const lastGpsRef = useRef<ErrandAiLatLng | null>(null);

  const reportDriverLocation = useCallback(
    (pos: ErrandAiLatLng, isOnline: boolean, force = false) => {
      lastGpsRef.current = pos;
      rememberErrandAiGps(pos);
      void postErrandDriverLocation({ lat: pos.lat, lng: pos.lng, isOnline, force });
    },
    [],
  );

  const markOfflineBestEffort = useCallback(() => {
    const last = lastGpsRef.current || readLastErrandAiGps();
    if (!last) return;
    void postErrandDriverLocation({ lat: last.lat, lng: last.lng, isOnline: false, force: true });
  }, []);

  /** 서버 offer 를 그대로 화면에 올림 — listing 누락 시 getJobDetail 폴백 */
  const pullActiveOffer = useCallback(async () => {
    if (!engineActive || !enabled) return;
    if (!isErrandAiWarmupReady(readErrandAiSession())) return;
    if (getErrandAiRuntimeState().proposalJob) return;
    try {
      const job = await resolveErrandAiProposalFromActiveOffer();
      if (!job) return;
      const ok = setErrandAiProposalJob(job);
      if (!ok) {
        console.warn('[errand-ai] pullActiveOffer enqueue failed', {
          id: getErrandOriginListingId(job),
        });
      }
    } catch (e) {
      console.warn('[errand-ai] pullActiveOffer failed', e);
    }
  }, [engineActive, enabled]);

  /**
   * 배차가 안 오는 사유를 서버에 물어본다 — 반경 내 심부름 없음·본인 등록글뿐·위치 오래됨 등.
   * 판정은 전부 서버(DB)에서 하고 화면은 문구만 띄운다.
   */
  const runDispatchSelfCheck = useCallback(async () => {
    if (!engineActive || !enabled) return;
    if (getErrandAiRuntimeState().proposalJob) return;
    const res = await fetchErrandDispatchSelfCheck();
    if (!res || getErrandAiRuntimeState().proposalJob) return;
    if (res.reason === 'offer_active') {
      clearErrandAiStatusHint();
      void pullActiveOffer();
      return;
    }
    setErrandAiStatusHint({ reason: res.reason, message: res.message });
    /**
     * 근처에 배차 대상이 있으면 서버 웨이브 생성이 조금 늦을 수 있어 한 번만 더 확인한다.
     * (SSE 가 끊긴 상태에서 워밍업 직후 pull 이 offer 생성보다 빨랐던 경우 보완)
     */
    if (res.reason === 'waiting' && typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (getErrandAiRuntimeState().proposalJob) return;
        void pullActiveOffer();
      }, 3_000);
    }
  }, [engineActive, enabled, pullActiveOffer]);

  const enableErrandAiAutoDispatch = useCallback(async () => {
    unlockErrandAiProposalAudioForGesture();
    if (!adminEnabled) {
      showAppAlert('관리자가 AI 자동배차를 중지했습니다.');
      return;
    }
    if (readErrandAiSession().enabled === true) return;
    if (enableBusyRef.current) return;

    const gen = ++enableGenRef.current;
    enableBusyRef.current = true;
    setEnableBusy(true);
    try {
      const perm = await ensureNativeLocationPermission({ prompt: false, requirePrecise: true });
      if (gen !== enableGenRef.current) return;
      if (perm === 'denied') {
        showAppAlert(NATIVE_LOCATION_PERMISSION_DENIED_KO);
        return;
      }
      const once = await readErrandAiGpsOnce(8_000, { preferFresh: true });
      if (gen !== enableGenRef.current) return;
      if (!once) {
        showAppAlert(
          '현재 위치를 확인할 수 없습니다.\n위치 서비스를 켠 뒤 AI 자동배차를 다시 ON 해 주세요.',
        );
        return;
      }
      lastGpsRef.current = once;
      rememberErrandAiGps(once);
      clearErrandDriverLocationThrottle();
      clearErrandAiProposalDismissals();
      /** 위치·온라인 먼저 — FCM 대기로 배차 오프라인 되는 것 방지 */
      const next = sessionOnEnable(Date.now());
      syncSessionToRuntime(next);
      clearErrandAiProposalQueue();
      clearErrandAiProposalJob();
      reportDriverLocation(once, true, true);
      if (safeCapacitorIsNativeAppShell()) {
        await syncErrandAiNativeGpsWithSession(true);
      }
      void ensureFcmTokenRegistered({ toast: false, reason: 'ai_on' }).catch((e) =>
        console.warn('[errand-ai] FCM after AI ON', e),
      );
      void ensureErrandAiProposalNotificationChannel();
    } finally {
      if (gen === enableGenRef.current) {
        enableBusyRef.current = false;
        setEnableBusy(false);
      }
    }
  }, [adminEnabled, reportDriverLocation]);

  const disableErrandAiAutoDispatch = useCallback(() => {
    enableGenRef.current += 1;
    enableBusyRef.current = false;
    setEnableBusy(false);
    setErrandAiLongRunBatterySaver(false);
    void stopErrandAiNativeGps();
    markOfflineBestEffort();
    const next = sessionOnDisable();
    syncSessionToRuntime(next);
    clearErrandAiProposalQueue();
    clearErrandAiProposalJob();
    clearErrandAiStatusHint();
  }, [markOfflineBestEffort]);

  useEffect(() => {
    if (adminEnabled) {
      adminDisabledNoticeShown = false;
      return;
    }
    if (readErrandAiSession().enabled !== true) return;
    /** 원격설정 로딩 flicker 로 AI 가 바로 OFF·offline 되는 것 방지 */
    const timer = window.setTimeout(() => {
      if (isErrandAiDispatchEnabled()) return;
      if (readErrandAiSession().enabled !== true) return;
      enableGenRef.current += 1;
      enableBusyRef.current = false;
      setEnableBusy(false);
      setErrandAiLongRunBatterySaver(false);
      void stopErrandAiNativeGps();
      markOfflineBestEffort();
      syncSessionToRuntime(sessionOnDisable());
      clearErrandAiProposalQueue();
      clearErrandAiProposalJob();
      if (!adminDisabledNoticeShown) {
        adminDisabledNoticeShown = true;
        showAppAlert('관리자가 AI 자동배차를 중지했습니다.');
      }
    }, 2_500);
    return () => window.clearTimeout(timer);
  }, [adminEnabled, markOfflineBestEffort]);

  /** AI ON 10분 경과 시 배터리 세이버 — 보고 주기만 완화(FGS 재시작 금지) */
  useEffect(() => {
    if (!enabled) {
      setErrandAiLongRunBatterySaver(false);
      return;
    }
    const enabledAt = session.enabledAtMs || readErrandAiSession().enabledAtMs;
    if (!enabledAt) return;

    let timer: number | null = null;
    const elapsed = Date.now() - enabledAt;
    if (elapsed >= ERRAND_AI_LONG_RUN_BATTERY_SAVER_MS) {
      setErrandAiLongRunBatterySaver(true);
    } else {
      timer = window.setTimeout(() => {
        setErrandAiLongRunBatterySaver(true);
      }, ERRAND_AI_LONG_RUN_BATTERY_SAVER_MS - elapsed);
    }

    return () => {
      if (timer != null) window.clearTimeout(timer);
      /** remount 시 saver 끄지 않음 — FGS restart thrash 방지 */
    };
  }, [enabled, session.enabledAtMs]);

  /** Native FGS GPS — AI ON 동안 백그라운드 포함 위치 전송 (단일 소유) */
  useEffect(() => {
    if (!engineActive || !enabled) {
      void stopErrandAiNativeGps();
      return;
    }
    void syncErrandAiNativeGpsWithSession(true);
    /** cleanup 에서 stop 하지 않음 — remount 시 FGS 끊김·재시작 발열 방지 */
  }, [engineActive, enabled]);


  /** AI ON 직후·워밍업 종료 — 위치 심박 + offer pull (웹은 FGS 없으므로 주기 heartbeat) */
  useEffect(() => {
    if (!engineActive || !enabled) return;
    let cancelled = false;
    const heartbeat = (forceLocation: boolean, pullOffer = false) => {
      if (cancelled) return;
      if (!isAppForeground()) return;
      /**
       * Native: Kotlin Rider FGS 또는 legacy FGS가 위치 POST 전담.
       * 웹만 캐시 심박 + httpClient.
       */
      if (!safeCapacitorIsNativeAppShell()) {
        const pos = lastGpsRef.current || readLastErrandAiGps();
        if (pos) {
          if (forceLocation) clearErrandDriverLocationThrottle();
          reportDriverLocation(pos, true, forceLocation);
        }
      }
      if (pullOffer && isErrandAiWarmupReady(readErrandAiSession())) {
        void pullActiveOffer();
      }
    };
    /** ON 직후 1회 — 서버 online 즉시 알림(워밍업·제안 pull은 10초 후) */
    heartbeat(true, false);
    /** 워밍업 종료 후 제안이 없으면 사유를 서버에 확인 */
    let selfCheckTimer: number | null = null;
    const afterWarmup = () => {
      heartbeat(true, true);
      if (selfCheckTimer != null) window.clearTimeout(selfCheckTimer);
      selfCheckTimer = window.setTimeout(() => {
        selfCheckTimer = null;
        void runDispatchSelfCheck();
      }, 1_800);
    };
    const remainSec = errandAiWarmupRemainSec(readErrandAiSession());
    const warmupTimer =
      remainSec > 0
        ? window.setTimeout(afterWarmup, remainSec * 1_000 + 400)
        : window.setTimeout(afterWarmup, 0);
    /**
     * 웹 전용: Native FGS 가 없으니 위치 신선도만 유지한다(제안 조회 아님).
     * 서버 driver location MAX_AGE 가 5분이라 150초면 충분 — 앱(APK)은 이 타이머
     * 자체가 뜨지 않는다(`armWebBeat` 가 native shell 에서 즉시 return).
     */
    const WEB_LOCATION_BEAT_MS = 150_000;
    let webBeat: number | null = null;
    const clearWebBeat = () => {
      if (webBeat != null) {
        window.clearInterval(webBeat);
        webBeat = null;
      }
    };
    const armWebBeat = () => {
      clearWebBeat();
      if (safeCapacitorIsNativeAppShell()) return;
      if (!isAppForeground()) return;
      webBeat = window.setInterval(() => heartbeat(false, false), WEB_LOCATION_BEAT_MS);
    };
    ensureAppForegroundListeners();
    armWebBeat();
    const unsubFg = subscribeAppForeground((fg) => {
      if (fg) {
        const warmed = isErrandAiWarmupReady(readErrandAiSession());
        heartbeat(false, warmed);
        if (warmed) void runDispatchSelfCheck();
        armWebBeat();
      } else {
        clearWebBeat();
      }
    });
    return () => {
      cancelled = true;
      if (warmupTimer != null) window.clearTimeout(warmupTimer);
      if (selfCheckTimer != null) window.clearTimeout(selfCheckTimer);
      clearWebBeat();
      unsubFg();
    };
  }, [engineActive, enabled, pullActiveOffer, reportDriverLocation, runDispatchSelfCheck]);

  useEffect(() => {
    if (!engineActive || !enabled || typeof document === 'undefined') return;
    let unlocked = false;
    const unlockOnce = () => {
      if (unlocked) return;
      unlocked = true;
      unlockErrandAiProposalAudioForGesture();
    };
    document.addEventListener('pointerdown', unlockOnce, { passive: true, capture: true });
    document.addEventListener('touchstart', unlockOnce, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', unlockOnce, true);
      document.removeEventListener('touchstart', unlockOnce, true);
    };
  }, [engineActive, enabled]);

  /**
   * Offer 수신 — SSE·FCM·ilkkun_errand_dispatch_offer (워밍업 전 도착 시 워밍업 후 재시도).
   */
  useEffect(() => {
    if (!engineActive || !enabled || typeof window === 'undefined') return;
    let offerDeferTimer: number | null = null;
    const onOffer = () => {
      if (isErrandAiWarmupReady(readErrandAiSession())) {
        void pullActiveOffer();
        return;
      }
      const remain = errandAiWarmupRemainSec(readErrandAiSession());
      if (remain <= 0) return;
      if (offerDeferTimer != null) window.clearTimeout(offerDeferTimer);
      offerDeferTimer = window.setTimeout(() => {
        offerDeferTimer = null;
        if (isErrandAiWarmupReady(readErrandAiSession())) void pullActiveOffer();
      }, remain * 1_000 + 400);
    };
    window.addEventListener('ilkkun_errand_dispatch_offer', onOffer);
    window.addEventListener('ilkkun_errand_ai_fcm_wake', onOffer);
    return () => {
      if (offerDeferTimer != null) window.clearTimeout(offerDeferTimer);
      window.removeEventListener('ilkkun_errand_dispatch_offer', onOffer);
      window.removeEventListener('ilkkun_errand_ai_fcm_wake', onOffer);
    };
  }, [engineActive, enabled, pullActiveOffer]);

  /** SSE·FCM·Native FGS 우선 — WebView soft poll은 SSE 끊김·웹 전용일 때만 */
  useEffect(() => {
    if (!engineActive || !enabled) return;
    let interval: number | null = null;
    const clearOfferInterval = () => {
      if (interval != null) {
        window.clearInterval(interval);
        interval = null;
      }
    };
    const arm = () => {
      clearOfferInterval();
      if (!isAppForeground()) return;
      if (!isErrandAiWarmupReady(readErrandAiSession())) return;
      if (!shouldAllowErrandAiOfferJsSoftPoll()) return;
      interval = window.setInterval(() => {
        if (!isAppForeground()) return;
        if (getErrandAiRuntimeState().proposalJob) return;
        void pullActiveOffer();
      }, getErrandAiOfferSoftPollMs());
    };
    const remain = errandAiWarmupRemainSec(readErrandAiSession());
    let warmupTimer: number | null = null;
    if (remain > 0) {
      warmupTimer = window.setTimeout(arm, remain * 1_000 + 500);
    } else {
      arm();
    }
    const unsubFg = subscribeAppForeground((fg) => {
      if (fg) arm();
      else clearOfferInterval();
    });
    const unsubGate = subscribeEventDrivenGate((live) => {
      if (live) {
        clearOfferInterval();
        if (
          isAppForeground() &&
          isErrandAiWarmupReady(readErrandAiSession()) &&
          !getErrandAiRuntimeState().proposalJob
        ) {
          void pullActiveOffer();
        }
        return;
      }
      if (isAppForeground()) arm();
    });
    return () => {
      unsubFg();
      unsubGate();
      if (warmupTimer != null) window.clearTimeout(warmupTimer);
      clearOfferInterval();
    };
  }, [engineActive, enabled, pullActiveOffer]);

  const handleErrandAutoDispatchReject = useCallback((job: any) => {
    const listingId = getErrandOriginListingId(job);
    const offerId = job?.__errandDispatchOfferId;
    void rejectErrandDispatchOffer({ listingId, offerId }).catch(() => {});
    finalizeErrandAiProposalAction(job, 'reject');
  }, []);

  const handleErrandAutoDispatchTimeout = useCallback((job?: any) => {
    if (job && typeof job === 'object') {
      const listingId = getErrandOriginListingId(job);
      const offerId = job?.__errandDispatchOfferId;
      void rejectErrandDispatchOffer({ listingId, offerId }).catch(() => {});
      finalizeErrandAiProposalAction(job, 'timeout');
      return;
    }
    clearErrandAiProposalJob();
  }, []);

  const clearProposal = useCallback(() => {
    clearErrandAiProposalJob();
  }, []);

  useEffect(() => {
    if (!enabled && proposalJob) clearErrandAiProposalJob();
  }, [enabled, proposalJob]);

  /** 제안이 떴거나 AI OFF 면 사유 문구는 지운다 */
  useEffect(() => {
    if (!enabled || proposalJob) clearErrandAiStatusHint();
  }, [enabled, proposalJob]);

  useEffect(() => {
    if (!engineActive || !proposalJob) return;
    const uid = String(authUserId || '').trim();
    const un = String(userName || '').trim();
    if (isErrandListingPosterMine(proposalJob, un, uid)) {
      clearErrandAiProposalJob();
    }
  }, [engineActive, proposalJob, userName, authUserId]);

  return {
    errandAiAutoDispatchEnabled: enabled,
    errandAiEnableBusy: enableBusy,
    proposalJob,
    enableErrandAiAutoDispatch,
    disableErrandAiAutoDispatch,
    handleErrandAutoDispatchReject,
    handleErrandAutoDispatchTimeout,
    clearProposal,
  };
}
