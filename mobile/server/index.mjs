import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import path from 'path';
import { createRegistrationApi } from './registrationApi.mjs';
import { registerUsersMeRoute } from './usersMeRoute.mjs';
import { createHourlyConcurrentStore } from './hourlyConcurrentStore.mjs';
import { collectSystemOverviewExtras } from './systemOverviewCollector.mjs';
import { attachMessagesV2Routes } from './messagesV2Api.mjs';
import { disconnectCommunityReportRedis } from './communityReportRateLimit.mjs';
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from './lib/jobsListCacheGate.mjs';
import { filterJobsListForMenuSegment } from './lib/fiveMenuApiAliases.mjs';
import { createAlbaRouter } from './lib/routes/albaRoutes.mjs';
import { createDailyWageRouter } from './lib/routes/dailyWageRoutes.mjs';
import { createStoreTransferRouter } from './lib/routes/storeTransferRoutes.mjs';
import { createAuctionRouter } from './lib/routes/auctionRoutes.mjs';
import { createGuinRouter } from './lib/routes/guinRoutes.mjs';
import { createGujikRouter } from './lib/routes/gujikRoutes.mjs';
import { createErrandRouter } from './lib/routes/errandRoutes.mjs';
import { createHandleErrandPublicListGet } from './lib/errand/handleErrandPublicListGet.mjs';
import { createHandleGuinPublicListGet } from './lib/guin/handleGuinPublicListGet.mjs';
import { createHandleGujikPublicListGet } from './lib/gujik/handleGujikPublicListGet.mjs';
import { createHandleDailyPublicListGet } from './lib/daily/handleDailyPublicListGet.mjs';
import { createHandleAlbaPublicListGet } from './lib/alba/handleAlbaPublicListGet.mjs';
import { createHandleAuctionPublicListGet } from './lib/auction/handleAuctionPublicListGet.mjs';
import { createHandleStorePublicListGet } from './lib/store/handleStorePublicListGet.mjs';
import { createMatdaematSearchRouter } from './matdaematSearchApi.mjs';
import { mountDomainApiRouters } from './lib/menuRegistry.mjs';
import { wrapAsyncRoute } from './lib/wrapAsyncRoute.mjs';
import { apiWriteRateLimit, listingMutateRateLimit, authRateLimit } from './lib/rateLimit.mjs';
import { readJobsListNarrow, isJobsListNarrowReadEnabled } from './lib/readJobsListNarrow.mjs';
import {
  MONITOR_MAP_SEGMENTS,
  MONITOR_SEGMENT_TO_MENU_KEY,
  numCoord,
  filterMonitorJobsBySegment,
  buildRealtimeMonitoringMapBundle,
  isLiveMatchingPageJob,
  LIVE_MATCH_PAGE_KEYS,
  mapJobToAdminLiveRow,
  isLiveMatchChannelJob,
  readMonitorSegmentList,
} from './lib/adminMonitoring.mjs';
import { jobMatchesListWantType } from './lib/jobMatchesListWantType.mjs';
import {
  normalizeJobsListWantType,
  resolveJobsListCacheScopeFromWantType,
  resolveJobsListCacheScopeFromRoute,
} from '../services/jobs/jobsListCacheKeys.mjs';
import { disconnectSharedRedis, redisConnectionUrl } from './lib/redisShared.mjs';
import { jobToMenuKey } from './lib/jobToMenuKey.mjs';
import {
  isCorporateAuthorJob,
  recruitMenuAddressFromJob,
  normalizeJob,
  isErrandNegotiationOnlyPatch,
  isErrandNegotiationParticipant,
  ERRAND_NEGOTIATION_PATCH_KEYS,
  enrichJobsWithMemberJoin,
  expireGuinListingLifecycle,
  applyGuinLifecycleAfterOriginUpsert,
  readJobsForPublicApi,
  REAL_ESTATE_ADMIN_JOB_CATEGORIES,
  handleAdminRealEstateListings,
} from './lib/jobUtils.mjs';
import {
  readJobsFromPostgres,
  writeJobsToPostgres,
  upsertJobToPostgres,
  softDeleteJobFromPostgres,
  softDeleteJobsByListingReceipt,
  deleteJobFromPostgres,
  readJobByIdFromPostgres,
  backfillDailyAlbaIsolationRows,
  backfillRecruitIsolationFromLegacyJobs,
} from './lib/jobsDbOps.mjs';
import {
  invalidateJobsCache,
  invalidateAllJobsListCacheScopes,
} from './lib/jobsCacheInvalidator.mjs';
import { stableDemoRating, pickRating } from './lib/ratingUtils.mjs';
import { expireStaleLiveMatches } from './lib/liveMatchCleanup.mjs';
import { isAllowedCorsOrigin, applyCorsOriginHeaders } from './lib/cors.mjs';
import {
  nowIso,
  toCategoryKey,
  MOBILE_JOB_MENU_KEYS,
  MOBILE_DOMAIN_KEYS,
  makeCode,
  normalizePhone,
  logSmsFailure,
  shouldNotifyMatchStatus,
  isAsciiHeaderSafe,
  maskEmail,
  maskPhone,
  normalizeRegPhoneDigits,
  ensureDataDir,
  collectMobileDataCounts,
  purgeAllMobileData,
  summarizePageBannerMap,
  stripHeavyTradeMessage,
  localYmd,
  parseYmd,
  resolveTradeChatLastAtIso,
  tradeChatRoomSummary,
  requireSmtpEnv,
  requireNaverCloudMailerEnv,
} from './lib/commonUtils.mjs';
import {
  PAGE_BANNER_SLOT_KEYS,
  normalizeMobileBanner,
} from './lib/bannerUtils.mjs';
import {
  readSplitBannerFile,
  readPageBannersMap,
  writeTopBannersFile,
  writeBottomBannersFile,
  writePageBannersMap,
  readMobileBannersFile,
  writeMobileBannersFile,
  serveOrRegenerateMobileAdUpload,
  resolveMobileAdUploadInlineBuffer,
} from './lib/bannerDbOps.mjs';
import {
  readCommunityPostsStore,
  writeCommunityPostsStore,
  readCommunityFromPostgres,
  writeCommunityToPostgres,
} from './lib/communityDbOps.mjs';
import {
  readAdInquiriesStore,
  writeAdInquiriesStore,
} from './lib/adInquiriesDbOps.mjs';
import {
  readTradeChatStore,
  writeTradeChatStore,
  readTradeChatFromPostgres,
  readTradeChatRoomBucketFromPostgres,
  writeTradeChatToPostgres,
} from './lib/tradeChatDbOps.mjs';
import bannerRouter from './lib/routes/bannerRoutes.mjs';
import adInquiryRouter from './lib/routes/adInquiryRoutes.mjs';
import pageNoticeRouter from './lib/routes/pageNoticeRoutes.mjs';
import { createCommunityRouter } from './lib/routes/communityRoutes.mjs';
import { createTradeChatRouter } from './lib/routes/tradeChatRoutes.mjs';
import { createAuthRouter } from './lib/routes/authRoutes.mjs';
import { createConfigRouter } from './lib/routes/configRoutes.mjs';
import { createRegistrationRouter } from './lib/routes/registrationRoutes.mjs';
import { createPushRouter } from './lib/routes/pushRoutes.mjs';
import { createJobsRouter } from './lib/routes/jobsRoutes.mjs';
import { createErrandDispatchRouter } from './lib/routes/errandDispatchRoutes.mjs';
import { createMiscRouter } from './lib/routes/miscRoutes.mjs';
import { createFeeRouter } from './lib/routes/feeRoutes.mjs';
import geocodeRouter from './lib/routes/geocodeRoutes.mjs';
import { initFcmPush } from './lib/fcmPush.mjs';
import {
  LISTING_CATEGORY_RULE_KEYS,
  defaultListingCategoryRulesPayload,
  clampListingDays,
  clampListingFeeWon,
  normalizeListingCategoryRulesInput,
  setListingCategoryRulesMem,
  readListingCategoryRulesFromPostgres,
  getListingCategoryRulesResolved,
  buildListingPaymentPreviewResponse,
  saveListingCategoryRules,
} from './lib/listingCategoryRulesUtils.mjs';
import { readMatchPair, newMatchId } from './lib/matchUtils.mjs';
import {
  isRemoteConfigPostgres,
  assertDbOnlyMode,
  parseDocIdForRemoteDb,
  buildDocIdFromDbParts,
  buildPoolConnectionString,
  jobFromPgRow,
  getRemoteConfigPool,
  resetRemoteConfigPool,
  menuTableName,
  tableExists,
  viewExists,
  useMobileJobsIsolationStorage,
  useMobileJobsByMenuStorage,
  useLegacyJobsTableStorage,
} from './lib/dbUtils.mjs';
import {
  smsCooldownMs,
  smsMaxPerHour,
  smsRateLimitRejectMessage,
  smsRecordSuccessfulSend,
  requireAligoEnv,
  requireSensEnv,
  sendSmsWithConfiguredProvider,
  makeSensSignature,
  smsBodyBrandBracket,
  runMatchOwnerSmsReminderTick,
} from './lib/smsRateLimit.mjs';
import {
  normalizeLoginId,
  hasNonEmptyText,
  jobOwnerCandidates,
  isLegacyOwnerMissingJob,
  loginIdHasFullOwnerBypass,
  assertJobWriteAllowed,
  assertCommunityPostOwnerDeleteAllowed,
  requireAdminApi,
  isAdminBearerRequest,
  resolveBearerMemberNo,
} from './lib/auth.mjs';
import { initJobsCachePubSubListener, disconnectJobsCachePubSub } from './lib/jobsCachePubSub.mjs';
import cluster from 'cluster';
import os from 'os';
import {
  registerJobsEventsStreamRoute,
  broadcastRecruitMhSync,
  broadcastTradeChatUpdate,
  initSseBroadcastSubscriber,
  disconnectSseBroadcast,
} from './lib/jobsEventsSse.mjs';
import {
  loadAllRemoteConfigFromPostgres,
  persistRemoteConfigDoc,
  deleteRemoteConfigDocFile,
} from './lib/remoteConfigDbOps.mjs';
import {
  applyPublicJobsOutputPipeline,
  errandMatchHistoryStatusForBackendWrite,
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  isErrandCategoryRow,
  jobForPublicApiResponse,
} from '../services/errand/errandMatchHistoryRules.mjs';
import { purgeRecruitMatchesForApplicant } from './lib/recruitApplicantMatchPurge.mjs';
import { purgeAllMatchHistory } from './lib/purgeAllMatchHistory.mjs';
import { confirmGuinMatchInTransaction } from './lib/guinMatchConfirmPg.mjs';
import { cancelGuinMatchInTransaction } from './lib/guinMatchCancelPg.mjs';
import {
  enrichRecruitMatchHistoryApplicantPhotos,
  enrichRecruitApplicantIdentityFromAccounts,
  attachActiveApplicantFromMatchHistory,
} from './lib/recruitApplicantProfileEnrich.mjs';
import {
  parseAdminJobRouteId,
  resolveAdminJobDeleteIds,
  resolveAdminJobDeleteIdsAsync,
  resolveAdminJobPatchTargetId,
} from './lib/adminJobRouteId.mjs';
import {
  finalizeGuinMatchInTransaction,
  isActiveSiblingMh,
} from './lib/guinMatchFinalizePg.mjs';
import {
  guinListingArchiveHint,
  isGuinArchivedForAdmin,
  isGuinPostingOrigin,
  mergeGuinLifecycleIntoJob,
} from './lib/guinListingLifecycle.mjs';
import { buildGuinRealtimeCompletePostings } from './lib/adminGuinRealtimeComplete.mjs';
import {
  PURGE_LISTING_RECEIPT_AUTH_REV,
  bearerMemberNoMatchesJob,
  collectSeedOriginIds,
  jobIdInSet,
  normJobId,
  normReceiptKey,
  purgeTargetRowHit,
  resolveOwnedOriginIdsForPurge,
  sameJobId,
} from './lib/purgeByListingReceiptAuth.mjs';
import {
  countRecruitMatchingInProgressJobs,
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
} from './lib/recruitUiCanonical.mjs';

import { loadIlkkunEnvFiles } from './lib/envLoader.mjs';
loadIlkkunEnvFiles();

// 업로드 후 jobs 등 공개 URL: publicUrl.mjs 의 absolutePublicFileUrl + ILKKUN_PUBLIC_BASE_URL
// jobs 저장: DATABASE_URL 있으면 PostgreSQL `jobs` 테이블, 없으면 server/data/jobs.json
// 커뮤니티: 동일 조건이면 `community_posts` 테이블, 없으면 server/data/community-posts.json
// 거래 채팅: 동일 조건이면 `trade_chat_rooms` 테이블, 없으면 server/data/trade-chat-rooms.json
// 모바일 배너: `mobile_ads` 테이블(우선) 또는 레거시 `mobile_banner_docs`(top|bottom|page:…)
// 가입·계정·알림: 동일 조건이면 `registration_docs`(pending|accounts|notifications)
// 동시접속 피크: 동일 조건이면 `hourly_concurrent_store`(id=1), 없으면 hourly-concurrent-peaks.json

const PORT = Number(process.env.PORT || 8888);
const HOST = process.env.HOST || '0.0.0.0';
const app = express();
/** nginx 리버스 프록시 뒤 실제 클라이언트 IP (Rate Limit·로그) */
app.set('trust proxy', Number(process.env.ILKKUN_TRUST_PROXY_HOPS || 1) || 1);


/** 배너 base64 일괄 저장·config JSON 등 — env: ILKKUN_JSON_BODY_LIMIT_MB (기본 80, 최대 200) */
(() => {
  const n = parseInt(String(process.env.ILKKUN_JSON_BODY_LIMIT_MB || '').trim(), 10);
  const mb = Number.isFinite(n) && n > 0 ? Math.min(200, Math.max(8, n)) : 80;
  app.use(express.json({ limit: `${mb}mb` }));
})();
app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (isAllowedCorsOrigin(origin)) return cb(null, origin);
      cb(null, false);
    },
    credentials: true,
  }),
);

// --- Jobs file I/O helpers (deprecated — use narrow-read or menu-scoped DB functions directly)
/** @deprecated 전체 테이블 스캔. `readJobsListNarrow` 또는 `readJobByIdFromPostgres`를 사용하세요. */
async function readJobsFile() {
  const list = await readJobsFromPostgres();
  return Array.isArray(list) ? list : [];
}
/** @deprecated 전체 테이블 교체. 단건 `upsertJobToPostgres`를 사용하세요. */
async function writeJobsFile(list) {
  return writeJobsToPostgres(list);
}
/** @deprecated `upsertJobToPostgres`를 직접 사용하세요. */
async function upsertJobFile(job) {
  return upsertJobToPostgres(job);
}
/** @deprecated `deleteJobFromPostgres`를 직접 사용하세요. */
async function deleteJobFile(id) {
  return deleteJobFromPostgres(id);
}

// --- In-memory store (dev-friendly). 운영 cluster 시 OTP·인증코드는 Redis 권장.
const emailCodeStore = new Map(); // email -> { code, exp, name, purpose }
const phoneCodeStore = new Map(); // phone -> { code, exp, name, purpose }
const CODE_TTL_MS = 10 * 60 * 1000;
const MATCH_ALERT_INTERVAL_MS = 5 * 60 * 1000; // 매칭 알림 5분 주기
const MATCH_ALERT_SCAN_MS = 60 * 1000; // 1분마다 상태 스캔
/** key: jobId -> { status, nextAt } */
const matchAlertState = new Map();
const smsReminderDeps = {
  readJobsFile,
  shouldNotifyMatchStatus,
  normalizePhone,
  smsBodyBrandBracket,
  sendSmsWithConfiguredProvider,
  maskPhone,
  matchAlertState,
  MATCH_ALERT_INTERVAL_MS,
};

// -----------------------------
// Dev Jobs API (file persistence)
// -----------------------------
const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');

/** 배포 후 uploads 유실 시 docs·DB data URL 백업으로 mobile-ads PNG 재생성 (static 보다 먼저 등록) */
app.get('/api/uploads/mobile-ads/:name', async (req, res, next) => {
  try {
    const abs = await serveOrRegenerateMobileAdUpload(req.params.name);
    if (abs) {
      return res.sendFile(abs, { maxAge: '7d' }, (err) => {
        if (err) next(err);
      });
    }
    const inline = await resolveMobileAdUploadInlineBuffer(req.params.name);
    if (inline) {
      res.setHeader('Content-Type', inline.contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return res.send(inline.buffer);
    }
    return next();
  } catch (e) {
    console.warn('[mobile-ad-upload]', e?.message || e);
    next();
  }
});

/** 배너·업로드 정적 파일 — `/api/uploads/...` 로 nginx·클라이언트와 경로 일치 */
app.use(
  '/api/uploads',
  express.static(path.join(DATA_DIR, 'uploads'), {
    maxAge: '7d',
    etag: true,
    fallthrough: true,
  }),
);

const registrationApi = createRegistrationApi({
  DATA_DIR,
  /** 호출 시에만 풀 생성(지연). 모듈 최상단에서 `getRemoteConfigPool` 사용 가능하도록 풀 선언이 먼저 옴 */
  getPostgresPool: () => getRemoteConfigPool(),
  sendSmsWithConfiguredProvider,
});

const hourlyConcurrentStore = createHourlyConcurrentStore({
  dataDir: DATA_DIR,
  getActiveCount: () => registrationApi.getMobileSessionMetrics().activeMobileSessions,
  getPostgresPool: () => getRemoteConfigPool(),
});
void hourlyConcurrentStore.start();

const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
const MOBILE_BANNERS_TOP_FILE = path.join(DATA_DIR, 'mobile-banners-top.json');
const MOBILE_BANNERS_BOTTOM_FILE = path.join(DATA_DIR, 'mobile-banners-bottom.json');
/** 모바일 커뮤니티 글 — PC 관리자 커뮤니티정보·모바일 목록 공유 */
const COMMUNITY_POSTS_FILE = path.join(DATA_DIR, 'community-posts.json');
/** PC·모바일 `remoteSync` — docId별 JSON 샤드 (`server/data/config/docs/`). 구버전 단일 파일은 최초 1회 마이그레이션 */

let remoteConfigDocsMap = null;
const configSseClients = new Set();

const jobsStorageDeps = { getRemoteConfigPool };



const applyGuinLifecycleDeps = {
  isGuinPostingOrigin,
  mergeGuinLifecycleIntoJob,
  nowIso,
  softDeleteJobFromPostgres,
  invalidateJobsCache,
  upsertJobFile,
};

const expireGuinLifecycleDeps = {
  readJobsFile,
  applyGuinLifecycleAfterOriginUpsert: (job) => applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, job),
};
const wrappedExpireGuinLifecycle = () => expireGuinListingLifecycle(expireGuinLifecycleDeps);
















// GET /api/jobs — `?type=` 없으면 전체 목록(레거시). 모바일 매칭내역은 `GET /api/jobs/matches`.
// (optionally filter by type) — 응답 보정: services/errand/errandMatchHistoryRules.mjs
// Phase 0-a/b: ifSig·Redis sig/body · PII strip · 256 slice (JOBS_LIST_CACHE_ENABLED, Redis 선택)


let jobsRouter;
let crudHandlers;

// --- Rate limit: API 쓰기 도배 방어 (GET 목록은 제외) ---
app.use('/api', apiWriteRateLimit);
for (const p of [
  '/api/guin',
  '/api/gujik',
  '/api/errand',
  '/api/alba',
  '/api/daily',
  '/api/store-transfer',
  '/api/auction',
  '/api/jobs',
  '/api/community',
  '/api/ad-inquiries',
  '/api/admin/ad-inquiries',
]) {
  app.use(p, listingMutateRateLimit);
}
app.use('/api/registrations', authRateLimit);
app.use('/api/auth', authRateLimit);

mountDomainApiRouters(app, {
  geocode: () => geocodeRouter,
  banner: () => bannerRouter,
  adInquiry: () => adInquiryRouter,
  pageNotice: () => pageNoticeRouter,
  community: () => createCommunityRouter({ registrationApi }),
  tradeChat: () =>
    createTradeChatRouter({
      registrationApi,
      isAdminBearerRequest,
      normalizeLoginId,
      readJobByIdFromPostgres,
      resolveBearerMemberNo,
      assertJobWriteAllowed,
      broadcastTradeChatUpdate,
    }),
  auth: () =>
    createAuthRouter({
      registrationApi,
      emailCodeStore,
      phoneCodeStore,
      CODE_TTL_MS,
      getRemoteConfigDocsMap: () => remoteConfigDocsMap,
      ensureRemoteConfigMap,
    }),
  config: () =>
    createConfigRouter({
      ensureRemoteConfigMap,
      broadcastRemoteConfigChange,
      configSseClients,
      applyCorsOriginHeaders,
    }),
  registration: () =>
    createRegistrationRouter({
      registrationApi,
      phoneCodeStore,
      CODE_TTL_MS,
    }),
  push: () => createPushRouter({ registrationApi }),
  errandDispatch: () =>
    createErrandDispatchRouter({
      registrationApi,
      readJobByIdFromPostgres,
      requireAdminApi,
      isRemoteConfigPostgres,
      getRemoteConfigPool,
      assertDbOnlyMode,
    }),
  jobs: () => {
    const result = createJobsRouter({
      registrationApi,
      readJobsFile,
      writeJobsFile,
      readJobByIdFromPostgres,
      upsertJobToPostgres,
      deleteJobFromPostgres,
      softDeleteJobFromPostgres,
      softDeleteJobsByListingReceipt,
      jobFromPgRow,
      readJobsForPublicApi,
      menuTableName,
      mapJobToAdminLiveRow,
      isCorporateAuthorJob,
      normalizeJobsListWantType,
      resolveJobsListCacheScopeFromWantType,
      resolveJobsListCacheScopeFromRoute,
      isJobsListNarrowReadEnabled,
      readJobsListNarrow,
      useMobileJobsIsolationStorage,
      useMobileJobsByMenuStorage,
      handleJobsListGetWithCache,
      respondPublicJobsListWithEtag,
      applyPublicJobsOutputPipeline,
      enrichJobsWithMemberJoin,
      enrichRecruitMatchHistoryApplicantPhotos,
      enrichRecruitApplicantIdentityFromAccounts,
      attachActiveApplicantFromMatchHistory,
      jobMatchesListWantType,
      filterJobsListForMenuSegment,
      isErrandCategoryRow,
      wrapAsyncRoute,
      assertJobWriteAllowed,
      invalidateJobsCache,
      broadcastRecruitMhSync,
      broadcastTradeChatUpdate,
      resolveBearerMemberNo,
      readTradeChatStore,
      writeTradeChatStore,
      readTradeChatFromPostgres,
      writeTradeChatToPostgres,
      readTradeChatRoomBucketFromPostgres,
      readAdInquiriesStore,
      writeAdInquiriesStore,
      nowIso,
      toCategoryKey,
      ERRAND_CATEGORY_CANONICAL,
      ERRAND_SUBPAGE_OR_LIST_CONTEXT,
      errandMatchHistoryStatusForBackendWrite,
      stableDemoRating,
      pickRating,
      countRecruitMatchingInProgressJobs,
      getRemoteConfigPool,
      isRemoteConfigPostgres,
      DATA_DIR,
      PURGE_LISTING_RECEIPT_AUTH_REV,
      deleteJobFile,
      upsertJobFile,
      expireGuinListingLifecycle,
      wrappedExpireGuinLifecycle,
      normalizeJob,
      normalizeLoginId,
      jobOwnerCandidates,
      isErrandNegotiationOnlyPatch,
      isErrandNegotiationParticipant,
      ERRAND_NEGOTIATION_PATCH_KEYS,
      jobForPublicApiResponse,
      readMatchPair,
      newMatchId,
      purgeAllMatchHistory,
      collectMobileDataCounts,
      readCommunityPostsStore,
      writeCommunityPostsStore,
      readSplitBannerFile,
      writeTopBannersFile,
      writeBottomBannersFile,
      readPageBannersMap,
      writePageBannersMap,
      summarizePageBannerMap,
      PAGE_BANNER_SLOT_KEYS,
      MOBILE_BANNERS_TOP_FILE,
      MOBILE_BANNERS_BOTTOM_FILE,
      purgeAllMobileData,
      parseAdminJobRouteId,
      resolveAdminJobPatchTargetId,
      resolveAdminJobDeleteIds,
      resolveAdminJobDeleteIdsAsync,
      isLegacyOwnerMissingJob,
      invalidateAllJobsListCacheScopes,
      hourlyConcurrentStore,
      jobsStorageDeps,
    });
    if (!jobsRouter) {
      jobsRouter = result.router;
      crudHandlers = result.crudHandlers;
    }
    return jobsRouter;
  },

  misc: () =>
    createMiscRouter({
      PURGE_LISTING_RECEIPT_AUTH_REV,
      getListingCategoryRulesResolved,
      defaultListingCategoryRulesPayload,
      LISTING_CATEGORY_RULE_KEYS,
      buildListingPaymentPreviewResponse,
      saveListingCategoryRules,
      isRemoteConfigPostgres,
      getRemoteConfigPool,
      assertDbOnlyMode,
      readMatchPair,
      newMatchId,
      invalidateJobsCache,
      readJobsFile,
      ensureRemoteConfigMap,
      registrationApi,
    }),
});


/**
 * 수수료(건당등록비·건당매칭비용) — 설정 조회/저장 · 결제창 견적 · 포인트 결제 · 관리자 정산.
 * 메뉴 중립 플랫폼 라우터라 메뉴별 라우터보다 먼저 마운트한다.
 */
app.use(
  '/api',
  createFeeRouter({
    registrationApi,
    isRemoteConfigPostgres,
    getRemoteConfigPool,
    assertDbOnlyMode,
  }),
);

// 메뉴별 독립 Router 등록 (물리적 100% 분리)
const handleAlbaPublicListGet = createHandleAlbaPublicListGet({ registrationApi });
const handleDailyPublicListGet = createHandleDailyPublicListGet({ registrationApi });
const handleGuinPublicListGet = createHandleGuinPublicListGet({ registrationApi });
const handleGujikPublicListGet = createHandleGujikPublicListGet({ registrationApi });
const handleCloseoutPublicListGet = createHandleAuctionPublicListGet({ registrationApi });
const handleStorePublicListGet = createHandleStorePublicListGet({
  registrationApi,
});
app.use('/api/alba', createAlbaRouter({ ...crudHandlers, handleAlbaPublicListGet, registrationApi }));
app.use('/api/daily', createDailyWageRouter({ ...crudHandlers, handleDailyPublicListGet, registrationApi }));
app.use(
  '/api/store-transfer',
  createStoreTransferRouter({ ...crudHandlers, handleStorePublicListGet, registrationApi }),
);
app.use('/api/store', createStoreTransferRouter({ ...crudHandlers, handleStorePublicListGet, registrationApi }));
app.use('/api/auction', createAuctionRouter({ ...crudHandlers, handleAuctionPublicListGet: handleCloseoutPublicListGet, registrationApi }));
app.use('/api/guin', createGuinRouter({ ...crudHandlers, registrationApi, handleGuinPublicListGet }));
app.use('/api/gujik', createGujikRouter({ ...crudHandlers, handleGujikPublicListGet, registrationApi }));
const handleErrandPublicListGet = createHandleErrandPublicListGet({
  getRemoteConfigPool,
  jobFromPgRow,
  useMobileJobsIsolationStorage,
  jobsStorageDeps,
  useMobileJobsByMenuStorage,
  readJobsFile,
  registrationApi,
  enrichJobsWithMemberJoin,
  upsertJobToPostgres,
});
app.use('/api/errand', createErrandRouter({ ...crudHandlers, handleErrandPublicListGet, registrationApi }));
// 맛대맛 — AI 주문 검색 (Gemini → food_name·sort_order → searchStores)
app.use('/api/matdaemat', createMatdaematSearchRouter());
// 회원가입 서류 — 서버 키 전용 Gemini 촬영 품질 검사

registerUsersMeRoute(app, registrationApi);



// --- FCM 푸시 (앱 종료 후에도 채팅 알림) ---
initFcmPush({
  dataDir: DATA_DIR,
  getPostgresPool: () => getRemoteConfigPool(),
  isPostgres: () => isRemoteConfigPostgres(),
});

// --- 다중 메시지 V2 (새 시스템) ---
attachMessagesV2Routes(app, {
  dataDir: DATA_DIR,
  requireAdminApi,
  getPostgresPool: () => getRemoteConfigPool(),
  isPostgres: () => isRemoteConfigPostgres(),
  registrationApi,
});



// --- 거래/매칭 1:1 채팅 (모바일 로컬 동기화 → PC 관리자 채팅정보) ---
const TRADE_CHAT_STORE_FILE = path.join(DATA_DIR, 'trade-chat-rooms.json');







// -----------------------------
// Remote config docs (PC 관리자·모바일 `services/config/remoteSync.ts`)
// GET https://ilkkun.store/api/config/prefix/:prefix 등
// -----------------------------
async function ensureRemoteConfigMap() {
  if (remoteConfigDocsMap) return remoteConfigDocsMap;
  assertDbOnlyMode('remote-config load');
  remoteConfigDocsMap = new Map();
  try {
    await loadAllRemoteConfigFromPostgres(remoteConfigDocsMap);
    console.log(`[remote-config] PostgreSQL: ${remoteConfigDocsMap.size} document(s)`);
  } catch (e) {
    console.error('[remote-config] PostgreSQL load failed', e);
    remoteConfigDocsMap = null;
    throw e;
  }
  return remoteConfigDocsMap;
}

function broadcastRemoteConfigChange(msg) {
  const line = `data: ${JSON.stringify(msg)}\n\n`;
  for (const res of configSseClients) {
    try {
      res.write(line);
    } catch (_) {
      configSseClients.delete(res);
    }
  }
}



registerJobsEventsStreamRoute(app, applyCorsOriginHeaders);



void initJobsCachePubSubListener();
void initSseBroadcastSubscriber();

/** @type {import('http').Server | undefined} */
let httpServer;

async function startHttpServer() {
  try {
    await registrationApi.readyMemberSessions();
  } catch (e) {
    console.warn('[ilkkun-mail-server] member sessions restore failed', e?.message || e);
  }

  try {
    await backfillDailyAlbaIsolationRows();
  } catch (e) {
    console.warn('[ilkkun-mail-server] daily/alba backfill skipped', e?.message || e);
  }

  try {
    await backfillRecruitIsolationFromLegacyJobs();
  } catch (e) {
    console.warn('[ilkkun-mail-server] recruit legacy→isolation backfill skipped', e?.message || e);
  }

  httpServer = app.listen(PORT, HOST, () => {
  console.log(
    `[ilkkun-mail-server] purge-by-listing-receipt auth ${PURGE_LISTING_RECEIPT_AUTH_REV}`,
  );
  /**
   * SSE(`/api/jobs/events/stream`) 장기 연결을 위해 서버 타임아웃을 완화.
   * - headersTimeout/keepAliveTimeout 을 넉넉히(nginx keepalive 보다 길게) 두어
   *   keep-alive 재사용 소켓이 조기 종료되지 않게 한다.
   * - 개별 SSE 소켓은 라우트에서 setTimeout(0) 으로 이미 무한 처리.
   */
  try {
    httpServer.keepAliveTimeout = 76_000;
    httpServer.headersTimeout = 80_000;
  } catch {
    /* ignore */
  }
  console.log(`[ilkkun-mail-server] listening on http://${HOST === '0.0.0.0' ? '0.0.0.0 (모든 네트워크)' : HOST}:${PORT}`);
  console.log(`[ilkkun-mail-server] 같은 Wi-Fi 휴대폰·APK는 http://<이_PC_LAN_IP>:${PORT}/api 로 접속합니다.`);
  if (isRemoteConfigPostgres()) {
    setInterval(() => {
      runMatchOwnerSmsReminderTick(smsReminderDeps).catch((e) => console.error('[MATCH_ALERT_SMS] tick error', e));
    }, MATCH_ALERT_SCAN_MS);
    // 부팅 직후 1회 점검
    runMatchOwnerSmsReminderTick(smsReminderDeps).catch((e) => console.error('[MATCH_ALERT_SMS] initial tick error', e));

    const readNarrowJobsLists = async () => {
      if (!isJobsListNarrowReadEnabled()) return [];
      const pool = getRemoteConfigPool();
      if (!pool) return [];
          const scopes = [
            { menuKey: 'guin', wt: 'posting' },
            { menuKey: 'gujik', wt: 'seeker' },
        { menuKey: 'daily', wt: 'posting' },
        { menuKey: 'alba', wt: 'posting' },
      ];
      const rows = [];
      for (const { menuKey, wt } of scopes) {
        try {
          const part = await readJobsListNarrow(
            {
              pool,
              jobFromPgRow,
              useIsolation: () => useMobileJobsIsolationStorage(jobsStorageDeps),
              useByMenu: () => useMobileJobsByMenuStorage(jobsStorageDeps),
            },
            menuKey,
            wt,
          );
          rows.push(...part);
        } catch (e) {
          /* ignore narrow failure */
        }
      }
      return rows;
    };
    setInterval(() => {
      expireStaleLiveMatches({ readNarrowJobsLists, readJobsFile, upsertJobToPostgres, deleteJobFromPostgres, expireGuinListingLifecycle: wrappedExpireGuinLifecycle, getRemoteConfigPool }).catch((e) => console.error('[live-match] expire tick', e));
    }, 45 * 1000);
    expireStaleLiveMatches({ readNarrowJobsLists, readJobsFile, upsertJobToPostgres, deleteJobFromPostgres, expireGuinListingLifecycle: wrappedExpireGuinLifecycle, getRemoteConfigPool }).catch((e) => console.error('[live-match] expire initial', e));
  } else {
    console.log(
      '[ilkkun-mail-server] ILKKUN_DATABASE_URL/DATABASE_URL 없음 — 매칭 SMS·라이브매칭 만료 백그라운드 타이머는 생략합니다.',
    );
  }
  });
}

/** ---- Cluster: 다중 워커로 동시접속 확장 ---- */
const NUM_WORKERS = redisConnectionUrl() ? Math.min(os.cpus().length, 4) : 1;

if (cluster.isPrimary) {
  if (!redisConnectionUrl()) {
    console.warn(
      '[ilkkun-mail-server] ILKKUN_REDIS_URL 없음 — cluster 워커 1개만 사용 (PC관리자 OTP·인증코드 공유)',
    );
  }
  console.log(`[ilkkun-mail-server] cluster primary starting ${NUM_WORKERS} workers`);
  for (let i = 0; i < NUM_WORKERS; i++) {
    cluster.fork();
  }
  cluster.on('exit', (worker, code, signal) => {
    console.warn(`[ilkkun-mail-server] worker ${worker.process.pid} died (${signal || code}). Restarting...`);
    cluster.fork();
  });
} else {
  console.log(`[ilkkun-mail-server] worker ${process.pid} starting`);
  void startHttpServer();
}

function gracefulShutdownHttp(signal) {
  if (gracefulShutdownHttp.done) return;
  gracefulShutdownHttp.done = true;
  console.log(`[ilkkun-mail-server] ${signal} — HTTP 종료 중…`);
  if (!httpServer) {
    process.exit(0);
    return;
  }
  httpServer.close(() => {
    void Promise.all([
      resetRemoteConfigPool(),
      disconnectCommunityReportRedis(),
      disconnectJobsCachePubSub(),
      disconnectSseBroadcast(),
      disconnectSharedRedis(),
    ])
      .then(() => process.exit(0))
      .catch(() => process.exit(0));
  });
  setTimeout(() => {
    console.error('[ilkkun-mail-server] 종료 타임아웃 — 강제 exit');
    process.exit(1);
  }, 15000).unref();
}
gracefulShutdownHttp.done = false;

process.once('SIGTERM', () => gracefulShutdownHttp('SIGTERM'));
process.once('SIGINT', () => gracefulShutdownHttp('SIGINT'));

