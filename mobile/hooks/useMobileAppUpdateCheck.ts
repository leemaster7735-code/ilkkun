import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  fetchMobileAppReleaseInfo,
  openMobileAppStoreUrl,
  resolveMobileAppStoreUrl,
  resolveMobileAppUpdateDecision,
  type MobileAppReleaseInfo,
} from '../services/mobileApp/mobileAppReleaseApi';
import { safeCapacitorIsNativeAppShell } from '../services/utils/capacitorSafe';
import { showAppAlert, showAppConfirm } from '../services/ui/appAlertStore';

const OPTIONAL_DISMISS_KEY = 'ilkkun_app_update_optional_dismiss';

function optionalDismissKey(release: MobileAppReleaseInfo): string {
  return `${OPTIONAL_DISMISS_KEY}:${release.latestVersionCode}:${release.latestVersionName}`;
}

function wasOptionalUpdateDismissed(release: MobileAppReleaseInfo): boolean {
  try {
    return sessionStorage.getItem(optionalDismissKey(release)) === '1';
  } catch {
    return false;
  }
}

function markOptionalUpdateDismissed(release: MobileAppReleaseInfo): void {
  try {
    sessionStorage.setItem(optionalDismissKey(release), '1');
  } catch {
    /* ignore */
  }
}

async function readNativeAppVersion(): Promise<{ version: string; build: string } | null> {
  if (!safeCapacitorIsNativeAppShell()) return null;
  try {
    const { App } = await import('@capacitor/app');
    const info = await App.getInfo();
    return {
      version: String(info.version || '').trim(),
      build: String(info.build || '').trim(),
    };
  } catch {
    return null;
  }
}

function platformForStore(): 'android' | 'ios' | 'web' {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android') return 'android';
    if (p === 'ios') return 'ios';
  } catch {
    /* ignore */
  }
  return 'web';
}

async function runMobileAppUpdateCheck(force = false): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;

  const native = await readNativeAppVersion();
  if (!native?.build) return;

  const release = await fetchMobileAppReleaseInfo();
  if (!release) return;

  const decision = resolveMobileAppUpdateDecision({
    currentVersionName: native.version,
    currentBuild: native.build,
    release,
  });

  if (decision.kind === 'none') return;
  if (decision.kind === 'optional' && !force && wasOptionalUpdateDismissed(release)) return;

  const storeUrl = resolveMobileAppStoreUrl(release, platformForStore());
  const notes = release.releaseNotes
    ? `\n\n${release.releaseNotes}`
    : `\n\n최신 버전 ${release.latestVersionName} 이(가) 스토어에 등록되어 있습니다.`;

  if (decision.kind === 'required') {
    showAppAlert(
      `앱 업데이트가 필요합니다.\nPlay/App Store에서 최신 버전(${release.latestVersionName})으로 업데이트해 주세요.${notes}\n\n확인을 누르면 스토어로 이동합니다.`,
      {
        onClose: () => openMobileAppStoreUrl(storeUrl),
      },
    );
    return;
  }

  showAppConfirm(`새 버전(${release.latestVersionName})이 있습니다.\n지금 스토어에서 업데이트하시겠습니까?${notes}`, {
    onYes: () => openMobileAppStoreUrl(storeUrl),
    onNo: () => markOptionalUpdateDismissed(release),
  });
}

/** 네이티브 앱 — 시작·복귀 시 서버 버전과 비교해 스토어 업데이트 안내 */
export function useMobileAppUpdateCheck(enabled = true): void {
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled || !safeCapacitorIsNativeAppShell()) return;

    const tick = async (force = false) => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        await runMobileAppUpdateCheck(force);
      } finally {
        busyRef.current = false;
      }
    };

    void tick(false);

    let removeStateListener: (() => void) | undefined;
    void (async () => {
      try {
        const { App } = await import('@capacitor/app');
        const sub = await App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) void tick(false);
        });
        removeStateListener = () => {
          void sub.remove();
        };
      } catch {
        /* ignore */
      }
    })();

    const onVis = () => {
      if (document.visibilityState === 'visible') void tick(false);
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      removeStateListener?.();
    };
  }, [enabled]);
}
