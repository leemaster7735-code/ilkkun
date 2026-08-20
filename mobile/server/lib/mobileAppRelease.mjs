/** 모바일 네이티브 앱 스토어 버전 — Play/App Store 업데이트 안내용 */
export const MOBILE_APP_RELEASE_DOC_ID = 'mobile.app-release';

const ANDROID_PACKAGE_ID =
  String(process.env.ILKKUN_ANDROID_PACKAGE_ID || '').trim() || 'com.ilkkun.urban.connection';

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function str(v, fallback = '') {
  const s = String(v ?? '').trim();
  return s || fallback;
}

export function defaultMobileAppReleasePayload() {
  const latestVersionName = str(process.env.ILKKUN_APP_VERSION_NAME, '1.0.2');
  const latestVersionCode = num(process.env.ILKKUN_APP_VERSION_CODE, 3);
  const minVersionCode = num(process.env.ILKKUN_APP_MIN_VERSION_CODE, 1);
  const minVersionName = str(process.env.ILKKUN_APP_MIN_VERSION_NAME, '1.0.0');
  const playStoreUrl =
    str(process.env.ILKKUN_PLAY_STORE_URL) ||
    `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`;
  const appStoreUrl = str(process.env.ILKKUN_APP_STORE_URL);

  return {
    androidPackageId: ANDROID_PACKAGE_ID,
    iosBundleId: str(process.env.ILKKUN_IOS_BUNDLE_ID, ANDROID_PACKAGE_ID),
    latestVersionName,
    latestVersionCode,
    minVersionName,
    minVersionCode,
    playStoreUrl,
    appStoreUrl,
    releaseNotes: str(process.env.ILKKUN_APP_RELEASE_NOTES),
    /** true 이면 minVersionCode 미만 단말은 스토어 업데이트 전 이용 불가 */
    forceBelowMinVersion: true,
  };
}

function mergeReleasePayload(base, override) {
  if (!override || typeof override !== 'object') return base;
  const o = override.data && typeof override.data === 'object' ? override.data : override;
  return {
    ...base,
    androidPackageId: str(o.androidPackageId, base.androidPackageId),
    iosBundleId: str(o.iosBundleId, base.iosBundleId),
    latestVersionName: str(o.latestVersionName, base.latestVersionName),
    latestVersionCode: num(o.latestVersionCode, base.latestVersionCode),
    minVersionName: str(o.minVersionName, base.minVersionName),
    minVersionCode: num(o.minVersionCode, base.minVersionCode),
    playStoreUrl: str(o.playStoreUrl, base.playStoreUrl),
    appStoreUrl: str(o.appStoreUrl, base.appStoreUrl),
    releaseNotes: str(o.releaseNotes, base.releaseNotes),
    forceBelowMinVersion:
      typeof o.forceBelowMinVersion === 'boolean' ? o.forceBelowMinVersion : base.forceBelowMinVersion,
  };
}

/**
 * @param {() => Promise<Map<string, unknown>> | undefined} ensureRemoteConfigMap
 */
export async function resolveMobileAppReleasePayload(ensureRemoteConfigMap) {
  let payload = defaultMobileAppReleasePayload();
  try {
    if (typeof ensureRemoteConfigMap === 'function') {
      const map = await ensureRemoteConfigMap();
      const env = map?.get?.(MOBILE_APP_RELEASE_DOC_ID);
      if (env) payload = mergeReleasePayload(payload, env);
    }
  } catch (e) {
    console.warn('[mobileAppRelease] remote config read failed, using defaults', e?.message || e);
  }
  return payload;
}
