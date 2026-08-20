import { httpClient } from '../api/httpClient';

export type MobileAppReleaseInfo = {
  androidPackageId: string;
  iosBundleId: string;
  latestVersionName: string;
  latestVersionCode: number;
  minVersionName: string;
  minVersionCode: number;
  playStoreUrl: string;
  appStoreUrl: string;
  releaseNotes: string;
  forceBelowMinVersion: boolean;
};

export type MobileAppUpdateDecision =
  | { kind: 'none' }
  | { kind: 'optional'; info: MobileAppReleaseInfo }
  | { kind: 'required'; info: MobileAppReleaseInfo };

export async function fetchMobileAppReleaseInfo(): Promise<MobileAppReleaseInfo | null> {
  try {
    const raw = await httpClient('/mobile/app-release', { method: 'GET' });
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    return {
      androidPackageId: String(r.androidPackageId || '').trim(),
      iosBundleId: String(r.iosBundleId || '').trim(),
      latestVersionName: String(r.latestVersionName || '').trim(),
      latestVersionCode: Math.max(0, Math.floor(Number(r.latestVersionCode) || 0)),
      minVersionName: String(r.minVersionName || '').trim(),
      minVersionCode: Math.max(0, Math.floor(Number(r.minVersionCode) || 0)),
      playStoreUrl: String(r.playStoreUrl || '').trim(),
      appStoreUrl: String(r.appStoreUrl || '').trim(),
      releaseNotes: String(r.releaseNotes || '').trim(),
      forceBelowMinVersion: r.forceBelowMinVersion !== false,
    };
  } catch {
    return null;
  }
}

export function resolveMobileAppUpdateDecision(params: {
  currentVersionName: string;
  currentBuild: string;
  release: MobileAppReleaseInfo;
}): MobileAppUpdateDecision {
  const { release } = params;
  const currentCode = Math.max(0, Math.floor(Number(params.currentBuild) || 0));
  const latestCode = Math.max(0, Math.floor(release.latestVersionCode || 0));
  const minCode = Math.max(0, Math.floor(release.minVersionCode || 0));

  if (release.forceBelowMinVersion && minCode > 0 && currentCode > 0 && currentCode < minCode) {
    return { kind: 'required', info: release };
  }
  if (latestCode > 0 && currentCode > 0 && currentCode < latestCode) {
    return { kind: 'optional', info: release };
  }
  return { kind: 'none' };
}

export function resolveMobileAppStoreUrl(
  release: MobileAppReleaseInfo,
  platform: 'android' | 'ios' | 'web',
): string {
  if (platform === 'ios') {
    return release.appStoreUrl || release.playStoreUrl;
  }
  if (platform === 'android') {
    const pkg = release.androidPackageId || 'com.ilkkun.urban.connection';
    return release.playStoreUrl || `https://play.google.com/store/apps/details?id=${pkg}`;
  }
  return release.playStoreUrl || release.appStoreUrl;
}

export function openMobileAppStoreUrl(url: string): void {
  const target = String(url || '').trim();
  if (!target || typeof window === 'undefined') return;
  try {
    window.open(target, '_blank', 'noopener,noreferrer');
  } catch {
    window.location.href = target;
  }
}
