#!/usr/bin/env node
/**
 * 런타임 메뉴 격리·발열 회귀 검증 (정적 패턴).
 *
 * P0~P2 핫패스 수정이 되살아나지 않도록 CI 에서 차단한다.
 * - 앱 전역 keepScreenOn
 * - SSE 연결 중 무조건 list GET
 * - 관리자 삭제 시 전 메뉴 nuclear bust
 * - page 없는 bustLiveCache 전역 refresh
 * - 4대 구인 메뉴의 레거시 dispatchRecruitMhSync
 *
 * 루트: npm run verify:runtime-menu-isolation
 */
import fs from 'node:fs';
import path from 'node:path';
import { getMonorepoRoot } from './lib/contractArrayKeys.mjs';

const root = getMonorepoRoot();
const mobile = path.join(root, 'mobile');

const violations = [];

function read(rel) {
  const fp = path.join(mobile, rel);
  if (!fs.existsSync(fp)) {
    violations.push(`${rel}: missing file`);
    return '';
  }
  return fs.readFileSync(fp, 'utf8');
}

function forbid(rel, re, label) {
  const text = read(rel);
  if (!text) return;
  if (re.test(text)) violations.push(`${rel}: ${label}`);
}

function requirePattern(rel, re, label) {
  const text = read(rel);
  if (!text) return;
  if (!re.test(text)) violations.push(`${rel}: missing — ${label}`);
}

/** 1) MobileApp — 앱 전역 Wake Lock 금지 */
forbid(
  'components/MobileApp.tsx',
  /\bkeepScreenOn\s*\(/,
  'app-wide keepScreenOn forbidden (use useKeepScreenOnWhileActive on errand dispatch only)',
);

/** 2) Recruit live poll — SSE 연결 시 무조건 runLoad 금지 */
forbid(
  'hooks/useRecruitMenuLiveListPolling.ts',
  /isSseConnectedForPollGate\(\)\s*\{\s*[\s\S]{0,80}?runLoad\s*\(/,
  'SSE-connected interval must not always runLoad',
);

/** 3) jobsCacheCoordinator — delete nuclear 8메뉴 배열 금지 */
forbid(
  'services/cache/jobsCacheCoordinator.ts',
  /'구인'\s*,\s*'구직'\s*,\s*'일당'\s*,\s*'아르바이트'/,
  'delete path must not nuclear-bust all recruit menus',
);

/** 4) useGlobalJobsLiveSync — page 없는 bustLiveCache 전역 갱신 금지 */
forbid(
  'hooks/useGlobalJobsLiveSync.ts',
  /bustLiveCache\s*&&\s*!page/,
  'must not refresh all pages when bustLiveCache without page',
);

/** 5) useMatchRealtime — 심부름만 레거시 MH 버스, pageTitle ref */
requirePattern(
  'hooks/useMatchRealtime.ts',
  /detailTouchesErrand/,
  'errand-gated dispatchRecruitMhSync',
);
requirePattern(
  'hooks/useMatchRealtime.ts',
  /pageTitleRef/,
  'pageTitle ref (avoid SSE resubscribe on navigation)',
);

/** 6) 4대 구인 메뉴 — dispatchRecruitMhSync / matchHistory 직접 import 금지 */
const RECRUIT_MENUS = ['guin', 'gujik', 'daily', 'alba'];
function walkTs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === 'dist') continue;
      walkTs(fp, out);
    } else if (/\.(ts|tsx)$/.test(ent.name)) out.push(fp);
  }
  return out;
}

for (const menu of RECRUIT_MENUS) {
  for (const base of [
    path.join(mobile, 'services', menu),
    path.join(mobile, 'components', menu),
  ]) {
    for (const fp of walkTs(base)) {
      const rel = path.relative(mobile, fp).replace(/\\/g, '/');
      const text = fs.readFileSync(fp, 'utf8');
      if (/dispatchRecruitMhSync/.test(text)) {
        violations.push(`${rel}: forbidden dispatchRecruitMhSync (use menu *MhSync)`);
      }
      if (/services\/matchHistory\//.test(text)) {
        violations.push(`${rel}: forbidden services/matchHistory/`);
      }
    }
  }
}

/** 7) HTTP notify coalesce 존재 */
requirePattern(
  'services/cache/jobsCacheCoordinator.ts',
  /scheduleNotifyMenuPage|NOTIFY_COALESCE_MS/,
  'HTTP list-refresh coalesce',
);

/** 8) 심부름 AI Native FGS GPS — WebView 타이머 금지 */
requirePattern(
  'services/errand/errandAiNativeGps.ts',
  /abortNativeGpsOnHttpFailure|gpsAbortLatched/,
  'native GPS must abort FGS on non-2xx (401/403/500)',
);
forbid(
  'services/errand/errandAiNativeGps.ts',
  /no httpClient retry[\s\S]{0,120}?postErrandDriverLocation|driver location rejected[\s\S]{0,200}?postErrandDriverLocation/,
  'native GPS must not double-POST via httpClient fallback',
);
requirePattern(
  'services/errand/errandAiProposalPush.ts',
  /missing offer\/job|return false/,
  'proposal push must return false when offer/job missing',
);
requirePattern(
  'services/errand/errandAiMapGpsGate.ts',
  /resolveErrandMapEnableUserGps|isErrandAiNativeGpsSessionActive/,
  'AI ON must gate WebView map GPS off',
);
forbid(
  'components/mobile/errand/useErrandAiAutoDispatch.ts',
  /errandAiGpsWatch|startErrandAiGpsWatch/,
  'AI dispatch must use native GPS bridge (not WebView watch)',
);
/** 배민식 — 클라 반경 스캔 대신 서버 offer 수신 */
requirePattern(
  'components/mobile/errand/useErrandAiAutoDispatch.ts',
  /fetchErrandDispatchActiveOffer|ilkkun_errand_dispatch_offer/,
  'AI auto-dispatch must consume server offer (not client radius scan)',
);
forbid(
  'components/mobile/errand/useErrandAiAutoDispatch.ts',
  /isErrandDepartureWithinAiRadiusOfViewer|scanEligibleJobs/,
  'AI auto-dispatch must not client-scan by GPS radius (server-driven)',
);
requirePattern(
  'server/lib/errand/errandDispatchOfferWave.mjs',
  /sendErrandAiProposalDataPush/,
  'AI offer FCM must use data-only push',
);
requirePattern(
  'server/lib/errand/errandDispatchOfferWave.mjs',
  /startErrandDispatchOfferWaves|fanoutErrandDispatchOffers/,
  'server offer wave + fanout',
);
requirePattern(
  'server/lib/fcmPush.mjs',
  /sendFcmDataOnlyToTokens|sendErrandAiProposalDataPush/,
  'data-only FCM sender for AI overlay wake',
);
requirePattern(
  'server/lib/errand/errandDispatchOfferWave.mjs',
  /fcm noTokens|per-driver|sendErrandAiProposalDataPush\(\[loginId\]/,
  'offer fanout must log FCM noTokens and send per-driver',
);
requirePattern(
  'server/lib/routes/errandDispatchRoutes.mjs',
  /fcmTokenCount|aiEligible|no unmatched errands in radius/,
  'driver location must expose AI/FCM diagnostics + redispatch empty log',
);
requirePattern(
  'services/notification/fcmRegistration.ts',
  /ensureFcmTokenRegistered|fcmToken registered successfully|fetchNativeFcmTokenSafe|fcmTokens=1/,
  'FCM token must register to server with success toast',
);
requirePattern(
  'services/notification/ilkkunFcmNative.ts',
  /IlkkunFcm|fetchNativeFcmTokenSafe|isNativeFirebaseReady/,
  'native safe FCM getToken bridge',
);
requirePattern(
  'components/mobile/errand/useErrandAiToggleControls.ts',
  /ensureFcmTokenRegistered/,
  'AI ON must ensure FCM /push/register before location',
);
requirePattern(
  'services/errand/errandAiFcmWake.ts',
  /dispatchErrandAiFcmWake|consumeNativeErrandAiPushWakeWithRetry|ilkkun_errand_ai_fcm_wake/,
  'unified AI FCM wake → Overlay with retry',
);
requirePattern(
  'services/errand/errandAiRuntimeDebug.ts',
  /showErrandAiDebugToast|formatGpsDebugToast|formatFcmDebugToast/,
  'AI GPS/FCM on-device debug toast',
);
requirePattern(
  'services/errand/errandAiNativeGps.ts',
  /showErrandAiDebugToast|formatGpsDebugToast/,
  'native GPS must surface hasToken/status on device',
);
requirePattern(
  'hooks/useVisibilityAwareInterval.ts',
  /shouldAllowPeriodicHttpPoll|subscribeEventDrivenGate/,
  'HTTP interval must gate on SSE live + visibility',
);
forbid(
  'hooks/useRecruitMenuLiveListPolling.ts',
  /setInterval/,
  'recruit list must not periodic HTTP poll',
);
forbid(
  'hooks/useErrandListLivePolling.ts',
  /setInterval/,
  'errand list must not periodic HTTP poll',
);
requirePattern(
  'services/realtime/eventDrivenPollPolicy.ts',
  /return false/,
  'periodic HTTP poll must stay disabled (server-driven)',
);
requirePattern(
  'hooks/useSharedSecondTick.ts',
  /useListSafeCountdownTick/,
  'list countdown must use 5s tick helper',
);
requirePattern(
  'components/guin/ui/GuinMatchAppointmentCountdownLine.tsx',
  /DomCountdownText/,
  'guin appointment line must use DOM second clock (no React re-render)',
);
requirePattern(
  'components/guin/ui/GuinMatchHistoryHandshakeCard.tsx',
  /GuinMatchAppointmentCountdownLine[\s\S]*compact/,
  'handshake appointment countdown must be compact (5s)',
);
requirePattern(
  'components/matdaemat/MdmDeliveryOrderBanner.tsx',
  /useAppDocumentIdle/,
  'mdm banner carousel must pause when idle/hidden',
);
requirePattern(
  'services/runtime/mhWakeBus.ts',
  /uninstallWakeBus/,
  'MH wake bus must uninstall window listeners when empty',
);
requirePattern(
  'components/mobile/views/TradeChatView.tsx',
  /shouldAllowPeriodicHttpPoll/,
  'admin consult chat must not HTTP-poll while SSE live',
);
requirePattern(
  'components/mobile/views/TradeChatView.tsx',
  /OPERATOR_CHAT_PAGE_TITLE|운영채팅/,
  'global operator chat page title must stay 운영채팅 (not menu tab 채팅)',
);
requirePattern(
  'components/mobile/views/TradeChatView.tsx',
  /listAdminSupportTradeRoomsForUser/,
  'global operator chat must list admin-support rooms only',
);
requirePattern(
  'components/mobile/views/MobileDashboard.tsx',
  /OPERATOR_CHAT_PAGE_TITLE/,
  'home menu tile must use 운영채팅 contract label',
);
requirePattern(
  'android/app/src/main/java/com/ilkkun/urban/connection/errand/ErrandAiRiderForegroundService.kt',
  /pollActiveOffer|DEFAULT_OFFER_POLL_MS/,
  'native FGS offer/active poll (WebView interval replacement)',
);
requirePattern(
  'services/errand/errandAiNativeGps.ts',
  /DRIVER_LOCATION_POST_TIMEOUT_MS|connectTimeout|withHardTimeout|kickFirstDriverLocationPost/,
  'native GPS location POST must hard-timeout + kick first POST',
);
requirePattern(
  'hooks/useNativeErrandMapSlot.ts',
  /requestAnimationFrame|NATIVE_CREATE_TIMEOUT_MS|onNativeFailed/,
  'native map slot non-blocking layout + fallback hook',
);
requirePattern(
  'services/map/nativeErrandMapBridge.ts',
  /forceResetPresentation|nativeErrandMapForceResetPresentation/,
  'native map presentation force reset',
);

/** 10) Phase 3 — Native Map PoC (주요 화면 Naver JS SDK 회피) */
requirePattern(
  'services/map/nativeErrandMapBridge.ts',
  /NativeErrandMap|nativeErrandMapCreate|isNativeErrandMapPoCAvailable/,
  'native errand map bridge',
);
requirePattern(
  'components/common/map/ErrandNativeMapPoC.tsx',
  /ErrandNativeMapPoC|data-native-map-poc/,
  'unified native/web errand map PoC component',
);
requirePattern(
  'components/mobile/errand/modals/ErrandAiProposalModal.tsx',
  /ErrandNativeMapPoC/,
  'AI proposal modal uses native map PoC',
);
requirePattern(
  'components/mobile/errand/modals/ErrandMatchHistoryDetailModal.tsx',
  /ErrandProgressMultiRouteMap/,
  'match history detail uses proven Naver map (scroll embed)',
);
forbid(
  'components/mobile/errand/modals/ErrandMatchHistoryDetailModal.tsx',
  /ErrandNativeMapPoC/,
  'embedded match history must not use native underlay (freeze/regression)',
);
forbid(
  'components/mobile/errand/modals/ErrandAiProposalModal.tsx',
  /ensureNaverMapsReady/,
  'AI proposal modal must not load Naver JS SDK directly',
);
forbid(
  'components/mobile/errand/modals/ErrandAiProposalModal.tsx',
  /import\s+MatchRouteMap\s+from/,
  'AI proposal modal must use ErrandNativeMapPoC (not MatchRouteMap)',
);
forbid(
  'components/mobile/errand/modals/ErrandAiProposalModal.tsx',
  /import\s+ErrandProgressMultiRouteMap\s+from/,
  'AI proposal modal must use ErrandNativeMapPoC (not ErrandProgressMultiRouteMap)',
);

/** 9) AI Host — requestAnimationFrame 폴백 루프 금지(백그라운드 60Hz CPU) */
forbid(
  'components/mobile/errand/ErrandAiAutoDispatchHost.tsx',
  /requestAnimationFrame\s*\(\s*rafFallbackLoop/,
  'AI Host must not use RAF fallback loop — use visibility-aware setInterval',
);

/** 11) APK 발열 — 부팅 시 config EventSource / 스플래시 GPU 회전 / native-shell 무한 애니 가속 */
forbid(
  'AppEntry.tsx',
  /startRemoteConfigSync/,
  'config EventSource must not open at boot (login-gated in AuthContext)',
);
requirePattern(
  'context/AuthContext.tsx',
  /stopRemoteConfigSync/,
  'config SSE must stop when session ends',
);
requirePattern(
  'styles/native-shell.css',
  /\.ilkkun-native-shell \[style\*='infinite'\][\s\S]{0,80}animation:\s*none/,
  'native-shell must stop inline infinite animations (not only slow duration)',
);
requirePattern(
  'styles/low-power.css',
  /backdrop-filter:\s*none/,
  'APK low-power must disable backdrop-filter',
);

const splashPreset = fs.readFileSync(
  path.join(root, 'packages/ilkkun-rocket-brand/src/presets.tsx'),
  'utf8',
);
if (!/function IlkkunRocketSplashLogo[\s\S]*ring-static-top/.test(splashPreset)) {
  violations.push(
    'packages/ilkkun-rocket-brand/src/presets.tsx: splash rocket must not GPU-spin (ring-static-top)',
  );
}

if (violations.length) {
  console.error('[verify-runtime-menu-isolation] FAILED\n');
  for (const v of violations) console.error(' -', v);
  process.exit(1);
}

console.log(
  '[verify-runtime-menu-isolation] OK — wake/SSE poll/nuclear bust/MH bus/GPS AI/native map guards',
);
