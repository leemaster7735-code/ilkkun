/**

 * 심부름 AI 자동배차 ON/OFF — UI 토글만.

 * 권한은 APK 설치·로그인 직후 OS 창에서 1회 — AI ON 시 확인만.

 */

import { useCallback, useRef, useState, useSyncExternalStore } from 'react';

import {

  ensureNativeLocationPermission,

  NATIVE_LOCATION_PERMISSION_DENIED_KO,

  NATIVE_LOCATION_PRECISE_REQUIRED_KO,

} from '../../../services/native/nativeAppPermissions';

import { showAppAlert } from '../../../services/ui/appAlertStore';

import { unlockErrandAiProposalAudioForGesture } from '../../../services/ui/playRegistrationSound';

import { readErrandAiGpsOnce, stopErrandAiNativeGps, syncErrandAiNativeGpsWithSession } from '../../../services/errand/errandAiNativeGps';

import { checkNativeBackgroundLocationPermission } from '../../../services/errand/errandAiInstallPermissions';

import { ensureFcmTokenRegistered } from '../../../services/notification/fcmRegistration';

import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

import {

  clearErrandDriverLocationThrottle,

  postErrandDriverLocation,

} from '../../../services/errand/errandDispatchApi';

import {

  rememberErrandAiGps,

  readLastErrandAiGps,

} from '../../../services/errand/errandAiLastGps';

import {

  readErrandAiSession,

  sessionOnDisable,

  sessionOnEnable,

  writeErrandAiSession,

  type ErrandAiSessionPersisted,

} from '../../../services/errand/errandAiAutoDispatchSession';

import {

  clearErrandAiProposalJob,

  clearErrandAiProposalDismissals,

  clearErrandAiProposalQueue,

  getErrandAiUiSnapshot,

  getErrandAiUiServerSnapshot,

  setErrandAiRuntimeState,

  subscribeErrandAiRuntimeUi,

} from '../../../services/errand/errandAiAutoDispatchRuntime';

import { useErrandAiDispatchConfig } from './useErrandAiDispatchConfig';



export type ErrandAiToggleControls = {

  errandAiAutoDispatchEnabled: boolean;

  errandAiEnableBusy: boolean;

  errandAiAdminDisabled: boolean;

  enableErrandAiAutoDispatch: () => Promise<void>;

  disableErrandAiAutoDispatch: () => void;

};



function syncSessionToRuntime(session: ErrandAiSessionPersisted): void {

  writeErrandAiSession(session);

  setErrandAiRuntimeState((prev) => ({ ...prev, session }));

}



export function useErrandAiToggleControls(): ErrandAiToggleControls {

  const ui = useSyncExternalStore(

    subscribeErrandAiRuntimeUi,

    getErrandAiUiSnapshot,

    getErrandAiUiServerSnapshot,

  );

  const adminEnabled = useErrandAiDispatchConfig().enabled;

  const enabled = ui.sessionEnabled && adminEnabled;



  const [enableBusy, setEnableBusy] = useState(false);

  const enableGenRef = useRef(0);

  const enableBusyRef = useRef(false);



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

      /** 설치·로그인 때 받은 권한만 확인 — AI ON 시 OS 팝업·커스텀 confirm 없음 */

      const perm = await ensureNativeLocationPermission({ prompt: false, requirePrecise: true });

      if (gen !== enableGenRef.current) return;

      if (perm === 'denied') {

        const coarseOnly = await ensureNativeLocationPermission({ prompt: false });

        showAppAlert(

          coarseOnly === 'granted'

            ? NATIVE_LOCATION_PRECISE_REQUIRED_KO

            : NATIVE_LOCATION_PERMISSION_DENIED_KO,

        );

        return;

      }

      if (safeCapacitorIsNativeAppShell()) {

        const bg = await checkNativeBackgroundLocationPermission();

        if (gen !== enableGenRef.current) return;

        if (bg === 'denied') {

          showAppAlert(NATIVE_LOCATION_PERMISSION_DENIED_KO);

          return;

        }

      }

      const once = await readErrandAiGpsOnce(8_000, { preferFresh: true });

      if (gen !== enableGenRef.current) return;

      if (!once) {

        showAppAlert(

          '현재 위치를 확인할 수 없습니다.\n위치 서비스를 켠 뒤 AI 자동배차를 다시 ON 해 주세요.',

        );

        return;

      }

      rememberErrandAiGps(once);

      clearErrandDriverLocationThrottle();

      clearErrandAiProposalDismissals();

      syncSessionToRuntime(sessionOnEnable(Date.now()));

      clearErrandAiProposalQueue();

      clearErrandAiProposalJob();

      /** ON 직후 1회 — 서버 online·10초 워밍업( Native·Web 공통, force 로 FGS 중복 차단 우회) */

      void postErrandDriverLocation({

        lat: once.lat,

        lng: once.lng,

        isOnline: true,

        force: true,

      });

      await syncErrandAiNativeGpsWithSession(true);

      void ensureFcmTokenRegistered({ toast: false, reason: 'ai_on' }).catch((e) =>

        console.warn('[errand-ai] FCM after AI ON', e),

      );

    } finally {

      if (gen === enableGenRef.current) {

        enableBusyRef.current = false;

        setEnableBusy(false);

      }

    }

  }, [adminEnabled]);



  const disableErrandAiAutoDispatch = useCallback(() => {

    enableGenRef.current += 1;

    enableBusyRef.current = false;

    setEnableBusy(false);

    void stopErrandAiNativeGps();

    const last = readLastErrandAiGps();

    if (last) {

      void postErrandDriverLocation({

        lat: last.lat,

        lng: last.lng,

        isOnline: false,

        force: true,

      });

    }

    syncSessionToRuntime(sessionOnDisable());

    clearErrandAiProposalQueue();

    clearErrandAiProposalJob();

  }, []);



  return {

    errandAiAutoDispatchEnabled: enabled,

    errandAiEnableBusy: enableBusy,

    errandAiAdminDisabled: !adminEnabled,

    enableErrandAiAutoDispatch,

    disableErrandAiAutoDispatch,

  };

}

