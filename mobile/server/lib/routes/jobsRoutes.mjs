import express from 'express';
import { requireAdminApi, isAdminBearerRequest } from '../auth.mjs';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { handleAdminRealEstateListings } from '../jobUtils.mjs';
import { collectSystemOverviewExtras } from '../../systemOverviewCollector.mjs';
import {
  ERRAND_CATEGORY_CANONICAL,
  isErrandOriginListingRow,
} from '../../../services/errand/errandMatchHistoryRules.mjs';
import { prepareJobsListForPublicCache } from '../jobsBodyPipeline.mjs';
import { generateListingReceiptNo, withGeneratedListingReceiptNo } from '../listingReceiptNo.mjs';
import {
  filterMonitorJobsBySegment,
  buildRealtimeMonitoringMapBundle,
  readMonitorSegmentList,
  isAdminLiveMatchingListingVisible,
} from '../adminMonitoring.mjs';
import { classifyRecruitLiveMatchingMenuType, filterRecruitLiveMatchingVisibleOrigins } from '../adminLiveMatchingOrigins.mjs';
import {
  readRecruitMenuLiveListSsot,
  readRecruitLiveMatchingAllSsot,
  RECRUIT_LIVE_MENU_SEGMENTS,
} from '../recruitLiveListSsot.mjs';
import {
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  RECRUIT_DB_STATUS,
  isRecruitEmployerAuthorListing,
} from '../recruitUiCanonical.mjs';
import { enrichGuinOriginsWithActiveMatchState } from '../guin/guinLiveListMatchEnrich.mjs';
import {
  isGuinPostingOrigin,
  isGuinArchivedForAdmin,
  mergeGuinLifecycleIntoJob,
} from '../guinListingLifecycle.mjs';
import { buildGuinRealtimeCompletePostings } from '../adminGuinRealtimeComplete.mjs';
import { applyGuinLifecycleAfterOriginUpsert } from '../jobUtils.mjs';
import { confirmGuinMatchInTransaction } from '../guinMatchConfirmPg.mjs';
import { cancelGuinMatchInTransaction } from '../guinMatchCancelPg.mjs';
import { cancelErrandMatchInTransaction } from '../errand/errandMatchCancelPg.mjs';
import {
  getMatchTablesWithOriginIdReady,
  originIdPred,
} from '../jobsDbOps.mjs';
import { finalizeGuinMatchInTransaction } from '../guinMatchFinalizePg.mjs';
import { confirmGujikMatchInTransaction } from '../gujik/gujikMatchConfirmPg.mjs';
import { cancelGujikMatchInTransaction } from '../gujik/gujikMatchCancelPg.mjs';
import { finalizeGujikMatchInTransaction } from '../gujik/gujikMatchFinalizePg.mjs';
import { confirmDailyMatchInTransaction } from '../daily/dailyMatchConfirmPg.mjs';
import { cancelDailyMatchInTransaction } from '../daily/dailyMatchCancelPg.mjs';
import { finalizeDailyMatchInTransaction } from '../daily/dailyMatchFinalizePg.mjs';
import { confirmAlbaMatchInTransaction } from '../alba/albaMatchConfirmPg.mjs';
import { cancelAlbaMatchInTransaction } from '../alba/albaMatchCancelPg.mjs';
import { finalizeAlbaMatchInTransaction } from '../alba/albaMatchFinalizePg.mjs';
import { createGuinMatchRouter } from '../guin/guinMatchRouter.mjs';
import { createGujikMatchRouter } from '../gujik/gujikMatchRouter.mjs';
import { createDailyMatchRouter } from '../daily/dailyMatchRouter.mjs';
import { createAlbaMatchRouter } from '../alba/albaMatchRouter.mjs';
import { readUserMatchHistoryFromPostgres, memberCanSeeMatchHistoryRow } from '../match/readUserMatchHistoryFromPostgres.mjs';
import {
  pushMenuPerfSample,
  listMenuPerfSamples,
  listSlowMenuPerfSamples,
  summarizeMenuPerfSamples,
} from '../menuPerfSamples.mjs';
import { enrichRecruitMatchHistoriesFromOrigins } from '../match/enrichRecruitMhFromOrigin.mjs';
import {
  originMenuKeyFromPageLabel,
  jobToMenuKey,
  matchMenuKeyForOriginMenuKey,
  resolveOriginMenuKey,
} from '../jobToMenuKey.mjs';
import {
  GUIN_MENU_SPEC,
  GUJIK_MENU_SPEC,
  DAILY_MENU_SPEC,
  ALBA_MENU_SPEC,
  ALL_RECRUIT_MENU_SPECS,
  resolveRecruitMenuSpecBySourcePage,
} from '../match/recruitMenuSpecs.mjs';
import { confirmStoreTransferMatchInTransaction } from '../storeTransferMatchConfirmPg.mjs';
import { cancelStoreTransferMatchInTransaction } from '../storeTransferMatchCancelPg.mjs';
import { completeStoreTransferMatchInTransaction } from '../storeTransferMatchCompletePg.mjs';
import {
  applicantMatchesRow,
  isRecruitMatchHistoryRow,
} from '../recruitApplicantMatchPurge.mjs';
import { materializeJobListingMedia } from '../jobListingImageFiles.mjs';
import { resolveJobsStorageFlags, useLegacyJobsTableStorage } from '../dbUtils.mjs';
import { readMatchHistoryIdsByOriginFromPostgres } from '../jobsDbOps.mjs';
import {
  collectSeedOriginIds,
  jobIdInSet,
  normJobId,
  normReceiptKey,
  purgeTargetRowHit,
  resolveOwnedOriginIdsForPurge,
  sameJobId,
} from '../purgeByListingReceiptAuth.mjs';
import { runErrandDispatchEngine } from '../errand/errandDispatchEngine.mjs';
import { enrichErrandJobGeocode } from '../geocode/errandGeocodeEnrich.mjs';
import {
  attachErrandUiRouteCoordinates,
  prefetchErrandUiRouteForListing,
} from '../errand/errandUiRoute.mjs';
import { isSelfDeclaredApplicantOriginPatch } from '../jobUtils.mjs';
import { findActiveErrandApplicantMatchRow } from '../errand/errandApplicantMatchLookup.mjs';
import { maskErrandDetailForOutsider } from '../errand/errandDetailPrivacy.mjs';
import {
  assertListingFeePaid,
  assertMatchFeePaid,
  consumeFeeCharge,
  refundMatchFeeForApplicantCancel,
} from '../fee/feeChargeService.mjs';

export function createJobsRouter(deps) {
  const {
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
    hourlyConcurrentStore,
    writeTradeChatToPostgres,
    readTradeChatRoomBucketFromPostgres,
    readAdInquiriesStore,
    writeAdInquiriesStore,
    nowIso,
    toCategoryKey,
    ERRAND_SUBPAGE_OR_LIST_CONTEXT,
    errandMatchHistoryStatusForBackendWrite,
    stableDemoRating,
    pickRating,
    countRecruitMatchingInProgressJobs,
    getRemoteConfigPool,
    isRemoteConfigPostgres,
    jobsStorageDeps,
    DATA_DIR,
    PURGE_LISTING_RECEIPT_AUTH_REV,
    deleteJobFile,
    upsertJobFile,
    expireGuinListingLifecycle,
    wrappedExpireGuinLifecycle,
    normalizeJob,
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
    isErrandNegotiationOnlyPatch,
    isErrandNegotiationParticipant,
    ERRAND_NEGOTIATION_PATCH_KEYS,
    normalizeLoginId,
    jobOwnerCandidates,
  } = deps;
  /** 수수료(등록비·매칭비) 설정 조회 deps — 메뉴 중립 플랫폼 계층 */
  const feeConfigDeps = { isRemoteConfigPostgres, getRemoteConfigPool };
  const applyGuinLifecycleDeps = {
    isGuinPostingOrigin,
    mergeGuinLifecycleIntoJob,
    nowIso,
    softDeleteJobFromPostgres,
    invalidateJobsCache,
    upsertJobFile,
  };
  function buildNarrowReadDeps() {
    const pool = getRemoteConfigPool();
    if (!pool) return null;
    return {
      pool,
      jobFromPgRow,
      useIsolation: () => useMobileJobsIsolationStorage(jobsStorageDeps),
      useByMenu: () => useMobileJobsByMenuStorage(jobsStorageDeps),
    };
  }
  const router = express.Router();

async function handlePublicJobsListRoute(req, res, routeOpts = {}) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const wantType =
    routeOpts.wantType !== undefined
      ? String(routeOpts.wantType || '').trim()
      : String(req.query?.type || '').trim(); // posting | seeker | ''
  const menuSegment = routeOpts.menuSegment;

  async function buildPublicJobsList(typeFilter) {
    const normalized = normalizeJobsListWantType(
      String(typeFilter || '').trim() ? typeFilter : req.query?.type,
    );
    const routeWant =
      routeOpts.wantType !== undefined
        ? String(routeOpts.wantType || '').trim()
        : String(req.query?.type || '').trim();
    const { menuKey } = menuSegment
      ? resolveJobsListCacheScopeFromRoute(menuSegment, routeWant || normalized)
      : resolveJobsListCacheScopeFromWantType(normalized);
    let list = [];

    /** 매칭내역 — MH 는 메뉴별 mobile_jobs_*_match. 로그인 사용자 본인 행만 PG 에서 직접 조회 */
    if (menuSegment === 'match') {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) {
        return [];
      }
      const pool = getRemoteConfigPool();
      if (pool) {
        try {
          const uid = normalizeLoginId(String(loginId));
          const sourcePage = String(req.query?.sourcePage || '').trim();
          const matchMenuKey = String(req.query?.matchMenuKey || '').trim();
          const originMenuKey = sourcePage ? originMenuKeyFromPageLabel(sourcePage) : '';
          list = await readUserMatchHistoryFromPostgres(pool, uid, jobFromPgRow, {
            ...(sourcePage ? { sourcePage } : {}),
            ...(matchMenuKey ? { matchMenuKey } : {}),
            ...(originMenuKey ? { originMenuKey } : {}),
          });
          list = await enrichRecruitMatchHistoriesFromOrigins(
            (id) => readJobByIdFromPostgres(id),
            list,
          );
        } catch (e) {
          console.error('[GET /api/jobs/matches] readUserMatchHistoryFromPostgres', e);
          list = [];
        }
      }
    }

    if (!list.length && menuSegment && RECRUIT_LIVE_MENU_SEGMENTS.includes(menuSegment)) {
      list = await readRecruitMenuLiveListSsot(menuSegment, jobsStorageDeps);
    }

    if (!list.length) {
      const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
      /** PG 격리 테이블 사용 중이면 narrow 플래그와 무관하게 테이블에서 읽음.
       *  운영 `.env` 의 `JOBS_LIST_NARROW_READ=0` 만으로 gujik/daily/alba GET 이 [] 가 되는 것을 방지. */
      if (isolation || isJobsListNarrowReadEnabled()) {
        const narrowDeps = buildNarrowReadDeps();
        if (narrowDeps) {
          const narrowWt =
            menuKey === 'match'
              ? '_full'
              : normalized === '_full'
                ? '_full'
                : normalized === 'seeker'
                  ? 'seeker'
                  : 'posting';
          list = await readJobsListNarrow(narrowDeps, menuKey, narrowWt);
        }
      }

      if (!list.length && !isolation) {
        try {
          list = await readJobsFile();
        } catch (readErr) {
          console.error('[GET /api/jobs] readJobsFile failed', readErr);
          list = [];
        }
        const tf = String(typeFilter || '').trim();
        if ((tf === 'posting' || tf === 'seeker') && menuKey !== 'match') {
          list = list.filter((j) => jobMatchesListWantType(j, tf));
        }
      }
    }

    const mhNormalized = applyPublicJobsOutputPipeline(list);
    let scopedList = mhNormalized;
    if (menuSegment === 'match') {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) {
        scopedList = [];
      } else {
        const uid = normalizeLoginId(String(loginId));
        const originsById = new Map();
        for (const j of mhNormalized) {
          if (!j || j.isMatchHistory === true) continue;
          const oid = String(j.id ?? '').trim();
          if (oid) originsById.set(oid, j);
        }
        scopedList = mhNormalized.filter((j) =>
          memberCanSeeMatchHistoryRow(j, uid, { originsById }),
        );
      }
    }
    try {
      /** 회원 정보 + 사진 병렬 fetch — 매칭내역 로딩 시간 단축 */
      const [joinMap, accounts] = await Promise.all([
        registrationApi.getMemberJoinInfoMap(),
        registrationApi.getRegistrationAccountsSnapshot().catch((photoErr) => {
          console.error('[GET /api/jobs] applicant photo enrich failed', photoErr);
          return null;
        }),
      ]);
      let joined = enrichJobsWithMemberJoin(scopedList, joinMap);
      if (accounts) {
        joined = enrichRecruitMatchHistoryApplicantPhotos(joined, accounts);
      }
      let out = joined;
      if (menuSegment === 'guin') {
        const pool = getRemoteConfigPool();
        if (pool) {
          try {
            out = await enrichGuinOriginsWithActiveMatchState(out, pool, jobFromPgRow);
          } catch (guinEnrichErr) {
            console.warn('[GET /guin] active MH enrich failed', guinEnrichErr?.message || guinEnrichErr);
          }
        }
      }
      return menuSegment
        ? await enrichPublicListListingReceiptNos(
            filterJobsListForMenuSegment(out, menuSegment, isErrandCategoryRow),
            menuSegment,
          )
        : out;
    } catch (e) {
      console.error('[GET /api/jobs] member join failed', e);
      const base = scopedList;
      return menuSegment
        ? await enrichPublicListListingReceiptNos(
            filterJobsListForMenuSegment(base, menuSegment, isErrandCategoryRow),
            menuSegment,
          )
        : base;
    }
  }

  try {
    const cacheHandled = await handleJobsListGetWithCache(req, res, buildPublicJobsList, {
      wantType,
      menuSegment,
    });
    if (cacheHandled) return;

    const payload = await buildPublicJobsList(wantType);
    respondPublicJobsListWithEtag(req, res, payload);
    return;
  } catch (e) {
    console.error('[GET /api/jobs] fatal', e);
    return res.json([]);
  }
}

const matchJobsListHandler = wrapAsyncRoute((req, res) =>
  handlePublicJobsListRoute(req, res, { wantType: '', menuSegment: 'match' }),
);

router.get('/_menu_api_probe', (_req, res) => {
  res.json({ ok: true, rev: 'five-menu-v2', node: true });
});
router.get('/jobs/matches', matchJobsListHandler);
router.get('/matches', matchJobsListHandler);

const realEstateListDeps = {
  readJobsForPublicApi,
  readJobsFile,
  applyPublicJobsOutputPipeline,
  getRemoteConfigPool,
  useMobileJobsIsolationStorage,
  menuTableName,
  jobFromPgRow,
  jobsStorageDeps,
};

router.get('/jobs/admin-real-estate', requireAdminApi, (req, res) =>
  handleAdminRealEstateListings(realEstateListDeps, req, res),
);
router.get('/admin/real-estate/listings', requireAdminApi, (req, res) =>
  handleAdminRealEstateListings(realEstateListDeps, req, res),
);
router.get('/admin/listings/real-estate', requireAdminApi, (req, res) =>
  handleAdminRealEstateListings(realEstateListDeps, req, res),
);

/** 구·클라이언트 — `GET /api/jobs/:id` 와 경로 충돌 방지를 위해 단건 조회보다 먼저 등록 */

/**
 * 단건 조회 — 이 Node 라우트는 **권한 검사 없음**(404만: jobs.json 에 없을 때).
 * 브라우저에서 `GET …/jobs/:id` 가 403이면 보통 **이 스크립트가 아닌 상위 API**(Java/Spring, 리버스 프록시 라우팅)를 탄 경우가 많습니다.
 * 같은 파일의 **403** 은 `assertJobWriteAllowed` 가 붙은 **jobs 수정·삭제·일부 PATCH** 등에 한정됩니다(등록자·Bearer 불일치).
 * `POST /match/request`(클라이언트 `ENDPOINTS.MATCHES.REQUEST`)는 이 index.mjs 에 없음 — 프록시만 두면 상위 502/403 이 날 수 있습니다.
 */
/** `/api/jobs/:id` 가 `matches` 등 예약 세그먼트를 id 로 먹지 않도록 (Express 5·Spring 혼선 대비) */
const JOBS_DETAIL_RESERVED_SEGMENTS = new Set([
  'matches',
  'admin-real-estate',
  'listing-request-preview',
  'listing-payment-preview',
  'events',
  'sync-listing-recruit',
]);

async function getJobByIdHandler(req, res, opts = {}) {
  const id = String(req.params.id || '').trim();
  if (id === 'matches') {
    return matchJobsListHandler(req, res, () => {});
  }
  if (JOBS_DETAIL_RESERVED_SEGMENTS.has(id)) {
    return res.status(404).json({ message: 'Not found', hint: 'reserved jobs path segment' });
  }
  /** 메뉴 라우트(auction·store-transfer 등)는 해당 테이블만. 공용 /api/jobs/:id 만 전체 스캔 폴백. */
  let found = await readJobByIdFromPostgres(id, { menuKey: opts.menuKey });
  if (!found && !opts.menuKey) found = await readJobByIdFromPostgres(id);
  if (!found) return res.status(404).json({ message: 'Not found' });

  const { row: withReceipt, changed: receiptChanged } = withGeneratedListingReceiptNo(found);
  const { row: materialized, changed: mediaChanged } = await materializeJobListingMedia(withReceipt);
  let respondRow = materialized;
  const menuKey = opts.menuKey || jobToMenuKey(found);
  if (menuKey === 'errand' || menuKey === 'errand_match') {
    respondRow = await attachErrandUiRouteCoordinates(respondRow, {
      waitMs: 8500,
      persist:
        menuKey === 'errand'
          ? async (row) => {
              await upsertJobToPostgres(normalizeJob(row), { menuKey: 'errand' });
            }
          : undefined,
    });
  }
  if (receiptChanged || mediaChanged) {
    void upsertJobToPostgres(normalizeJob(respondRow), { menuKey }).catch((e) => {
      console.warn('[GET job] listingReceiptNo/media backfill failed', id, e?.message || e);
    });
  }
  /** 공개 상세 — 매칭 당사자가 아니면 연락처·주민번호·개인 주소는 내려보내지 않는다 */
  const viewerLoginId = registrationApi.getBearerLoginId(req) || '';
  res.json(jobForPublicApiResponse(maskErrandDetailForOutsider(respondRow, viewerLoginId)));
}

/** 부동산 목록 — 접수번호 누락 레거시 행 표시·DB 백필 */
async function enrichPublicListListingReceiptNos(rows, menuSegment) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const mk = String(menuSegment || '').trim();
  if (mk !== 'storeTransfer') return rows;

  /** @type {Record<string, unknown>[]} */
  const out = [];
  /** @type {Record<string, unknown>[]} */
  const persistQueue = [];
  for (const row of rows) {
    const { row: next, changed } = withGeneratedListingReceiptNo(row);
    out.push(next);
    if (changed) persistQueue.push(next);
  }
  if (persistQueue.length) {
    void (async () => {
      for (const job of persistQueue) {
        try {
          await upsertJobToPostgres(normalizeJob(job), {
            oldMenuKey: jobToMenuKey(job),
            menuKey: mk || jobToMenuKey(job),
          });
        } catch (e) {
          console.warn('[GET list] listingReceiptNo backfill failed', job?.id, e?.message || e);
        }
      }
    })();
  }
  return out;
}

/**
 * POST /api/jobs — 중복 생성 방지.
 *  1) 클라이언트 id 중복(더블 제출·타임아웃 재시도)
 *  2) 심부름 매칭내역: 같은 (원글, 신청자) 조합. 클라이언트 id 가 `mh_<origin>_<timestamp>` 라
 *     더블탭·재시도마다 새 id 가 되어 진행 행이 여러 개 쌓이는 것을 서버에서 막는다.
 */
async function findExistingJobForCreate(body, opts = {}) {
  const clientId = String(body?.id || '').trim();
  if (clientId) {
    const byId = await readJobByIdFromPostgres(clientId);
    if (byId && byId.isDeleted !== true && String(byId.isDeleted || '').toLowerCase() !== 'true') {
      return byId;
    }
  }
  if (body?.isMatchHistory === true && (isErrandCategoryRow(body) || opts.menuKey === 'errand')) {
    const originId = String(body?.matchOriginId || '').trim();
    const requesterLoginId = String(
      body?.matchRequesterLoginId || body?.matchRequesterUserId || '',
    ).trim();
    if (originId && requesterLoginId) {
      const dup = await findActiveErrandApplicantMatchRow(getRemoteConfigPool(), {
        originId,
        requesterLoginId,
      });
      if (dup?.id) {
        const row = await readJobByIdFromPostgres(dup.id);
        if (row) return row;
      }
    }
  }
  return null;
}

/**
 * 구인 원글 — `mobile_jobs_guin` 격리 테이블·목록 캐시 동기화.
 * 구·클라이언트가 POST /api/jobs 직후 호출. 기업회원 구직 403 검사를 건너뛰고 posting·구인 으로 고정합니다.
 */
async function handlePostJobsCreate(req, res, opts = {}) {
  const routeLabel = String(opts.routeLabel || 'POST /api/jobs');
  const forceRecruitListing = opts.forceRecruitListing === true;
  const reqT0 = Date.now();
  try {
    if (forceRecruitListing && req.body && typeof req.body === 'object') {
      req.body = {
        ...req.body,
        type: 'posting',
        isMatchHistory: false,
        category: String(req.body.category || '구인').trim() || '구인',
        page: '구인',
        matchSourcePage: '구인',
      };
    }
    if (req.body && typeof req.body === 'object') {
      const recruitMenus = new Set(['구인', '구직', '일당', '아르바이트']);
      const cat = String(req.body.category || '').trim();
      const page = String(req.body.matchSourcePage || req.body.page || '').trim();
      if (!page && recruitMenus.has(cat)) {
        req.body = { ...req.body, matchSourcePage: cat, page: cat };
      }
    }
    const menuKey = opts.menuKey;
    if (menuKey && req.body && typeof req.body === 'object') {
      const pageMap = {
        guin: '구인',
        recruit: '구인',
        gujik: '구직',
        search: '구직',
        daily: '일당',
        alba: '아르바이트',
        store: '부동산',
        storeTransfer: '부동산',
        auction: '상품판매',
        closeout: '상품판매',
        errand: '심부름',
      };
      const forcedPage = pageMap[menuKey];
      if (forcedPage) {
        req.body = {
          ...req.body,
          page: forcedPage,
          matchSourcePage: forcedPage,
        };
      }
      if (menuKey === 'search' || menuKey === 'gujik') {
        req.body = {
          ...req.body,
          type: 'seeker',
          category: String(req.body.category || '구직').trim() || '구직',
        };
      }
      if (menuKey === 'closeout') {
        req.body = { ...req.body, category: '폐업제품' };
      }
    }
    console.log(`[${routeLabel}] start`, {
      id: req.body?.id,
      category: req.body?.category,
      type: req.body?.type,
      forceRecruitListing,
    });
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) {
      return res.status(401).json({ message: '로그인이 필요합니다.' });
    }
    const incomingIsMatchHistory = req.body?.isMatchHistory === true;
    /**
     * MH 생성 시 목록 카드에 authorUserId 가 없어도 원글에서 등록자 스냅샷을 복원한다.
     * (신청자 Bearer 로 author* 를 덮어쓰면 등록자가 심부름진행에 안 보이고 기업→개인으로 오표시됨)
     */
    let mhOriginSnapshot = null;
    if (incomingIsMatchHistory) {
      const oid = String(req.body?.matchOriginId || '').trim();
      if (oid) {
        try {
          mhOriginSnapshot = await readJobByIdFromPostgres(oid);
        } catch (originErr) {
          console.warn(`[${routeLabel}] MH origin lookup failed`, originErr?.message || originErr);
        }
      }
    }
    const originAuthorUid = String(
      req.body?.matchOriginAuthorUserId ||
        mhOriginSnapshot?.authorUserId ||
        mhOriginSnapshot?.userId ||
        req.body?.authorUserId ||
        req.body?.userId ||
        '',
    ).trim();
    const uid = incomingIsMatchHistory
      ? originAuthorUid || String(loginId || '').trim()
      : String(req.body?.userId || req.body?.authorUserId || loginId || '').trim();
    /** Bearer 로그인 id → accounts.profile.memberNo / role 로 강제 주입.
     *  클라이언트가 memberNo 를 비워 보내도 jobs.json 에 즉시 채워서 저장 → 신규 데이터는 join 없이도 즉시 보입니다.
     */
    let serverFill = null;
    if (uid) {
      try {
        serverFill = await registrationApi.getMemberJoinInfoByLoginId(uid);
      } catch (joinErr) {
        console.error('[POST /api/jobs] member join lookup failed', joinErr);
      }
    }
    const bodyMemberNo = String(
      req.body?.matchOriginAuthorMemberNo ||
        req.body?.memberNo ||
        req.body?.authorMemberNo ||
        mhOriginSnapshot?.authorMemberNo ||
        mhOriginSnapshot?.memberNo ||
        '',
    ).trim();
    const bodyAuthorAccountType = String(
      req.body?.matchOriginAuthorAccountType ||
        req.body?.authorAccountType ||
        mhOriginSnapshot?.authorAccountType ||
        '',
    ).trim();
    const finalMemberNo = bodyMemberNo || serverFill?.memberNo || '';
    const finalAuthorAccountType = bodyAuthorAccountType || serverFill?.accountType || '';

    /** 구직 글(seeker) 등록 권한: 개인회원만 허용.
     *  - 클라이언트 PAGE_REGISTER_ROLE['구직'] === 'worker' 와 서버 측 강제 이중화.
     *  - 기업회원이 API 를 직접 호출해 seeker 글을 만들 수 없게 함.
     *  - 매칭내역/심부름 등은 이 검사에서 제외 (실제 “신규 구직 글” 만).
     */
    const incomingType = String(req.body?.type || '').trim();
    const incomingCategory = String(req.body?.category || '').trim();
    const incomingPage = String(req.body?.matchSourcePage || req.body?.page || '').trim();
    const incomingEmploymentType = String(req.body?.employmentType || '').trim();
    const seekerListingMenus = new Set(['구직', '일당', '아르바이트']);
    const isSeekerListingMenu =
      seekerListingMenus.has(incomingPage) ||
      seekerListingMenus.has(incomingCategory) ||
      seekerListingMenus.has(incomingEmploymentType);
    if (
      !forceRecruitListing &&
      incomingType === 'seeker' &&
      !incomingIsMatchHistory &&
      isSeekerListingMenu
    ) {
      const acct = String(finalAuthorAccountType || '').toUpperCase();
      const isCorporate =
        acct === 'CORPORATE' || acct === 'EMPLOYER' || acct === '기업' || acct === '기업회원';
      if (isCorporate) {
        console.warn(`[${routeLabel}] seeker listing denied for corporate account`, {
          loginId,
          uid,
          incomingCategory,
          accountType: acct,
        });
        return res
          .status(403)
          .json({ message: '구직 글은 개인회원만 등록할 수 있습니다.' });
      }
    }

    const signupListingImage = String(serverFill?.listingImage || '').trim();
    const corpAuthor = String(finalAuthorAccountType || '')
      .toUpperCase()
      .includes('EMPLOY');
    /** 신규 원글 — 클라이언트가 listingReceiptNo 를 빠뜨려도 PG body JSON 에 자동 부여(부동산 등) */
    if (req.body && typeof req.body === 'object' && req.body.isMatchHistory !== true) {
      const receiptExisting = String(req.body.listingReceiptNo || '').trim();
      if (!receiptExisting) {
        const receivedAt =
          req.body.listingReceivedAt != null && Number.isFinite(Number(req.body.listingReceivedAt))
            ? Number(req.body.listingReceivedAt)
            : Date.now();
        req.body = {
          ...req.body,
          listingReceiptNo: generateListingReceiptNo(new Date(receivedAt)),
          listingReceivedAt: receivedAt,
        };
      } else if (req.body.listingReceivedAt == null) {
        req.body = { ...req.body, listingReceivedAt: Date.now() };
      }
    }
    const originAuthorName = String(
      req.body?.matchOriginAuthorName ||
        mhOriginSnapshot?.name ||
        mhOriginSnapshot?.storeName ||
        mhOriginSnapshot?.businessName ||
        req.body?.name ||
        '',
    ).trim();
    /** MH 신청자 id — 클라이언트가 비워도 Bearer 로 강제 채움(진행 탭 신청자 노출) */
    let mhRequesterUid = '';
    let mhRequesterLoginId = '';
    if (incomingIsMatchHistory) {
      mhRequesterUid = normalizeLoginId(
        String(req.body?.matchRequesterUserId || req.body?.matchRequesterLoginId || loginId || ''),
      );
      mhRequesterLoginId = normalizeLoginId(
        String(req.body?.matchRequesterLoginId || req.body?.matchRequesterUserId || loginId || ''),
      );
    }
    const incoming = normalizeJob({
      ...req.body,
      ...(mhOriginSnapshot && typeof mhOriginSnapshot === 'object'
        ? {
            storeName: req.body?.storeName || mhOriginSnapshot.storeName,
            businessName: req.body?.businessName || mhOriginSnapshot.businessName,
            tradeName: req.body?.tradeName || mhOriginSnapshot.tradeName,
            companyName: req.body?.companyName || mhOriginSnapshot.companyName,
            storeMainPhoto: req.body?.storeMainPhoto || mhOriginSnapshot.storeMainPhoto,
            image: req.body?.image || mhOriginSnapshot.image,
            listingReceiptNo: req.body?.listingReceiptNo || mhOriginSnapshot.listingReceiptNo,
          }
        : {}),
      userId: uid || req.body?.userId,
      authorUserId: uid || req.body?.authorUserId || req.body?.userId,
      /** MH 는 신청자가 POST 하지만 등록자 소유 스냅샷을 유지 — authorLoginId 를 신청자로 덮지 않음 */
      ...(incomingIsMatchHistory
        ? {
            authorLoginId: uid || req.body?.authorLoginId || loginId,
            loginId: uid || loginId,
            ...(originAuthorUid ? { matchOriginAuthorUserId: originAuthorUid } : {}),
            ...(originAuthorName ? { matchOriginAuthorName: originAuthorName } : {}),
            ...(finalMemberNo ? { matchOriginAuthorMemberNo: finalMemberNo } : {}),
            ...(finalAuthorAccountType
              ? { matchOriginAuthorAccountType: finalAuthorAccountType }
              : {}),
            ...(mhRequesterUid ? { matchRequesterUserId: mhRequesterUid } : {}),
            ...(mhRequesterLoginId ? { matchRequesterLoginId: mhRequesterLoginId } : {}),
          }
        : {
            authorLoginId: loginId,
            loginId,
          }),
      createdAt: req.body?.createdAt || req.body?.date || nowIso(),
      date: req.body?.date || req.body?.createdAt || nowIso(),
      ...(finalMemberNo ? { memberNo: finalMemberNo, authorMemberNo: finalMemberNo } : {}),
      ...(finalAuthorAccountType ? { authorAccountType: finalAuthorAccountType } : {}),
      ...(signupListingImage
        ? {
            listingImage: signupListingImage,
            ...(corpAuthor && !String(req.body?.storeMainPhoto || '').trim()
              ? { storeMainPhoto: signupListingImage }
              : {}),
            ...(!corpAuthor ? { idPhoto: signupListingImage } : {}),
            ...(!String(req.body?.image || '').trim() ||
            String(req.body?.image || '').includes('unsplash.com') ||
            String(req.body?.image || '').includes('pravatar.cc')
              ? { image: signupListingImage }
              : {}),
          }
        : {}),
    });
    const { row: incomingWithMedia } = await materializeJobListingMedia(incoming);
    const existingForCreate = await findExistingJobForCreate(incomingWithMedia, {
      menuKey: opts.menuKey,
    });
    if (existingForCreate) {
      console.log(`[${routeLabel}] idempotent hit`, {
        id: existingForCreate.id,
        ms: Date.now() - reqT0,
      });
      return res.json(jobForPublicApiResponse(existingForCreate));
    }
    /**
     * 격리 테이블 보정 — 심부름 CRUD(`errandRepo.createErrandJob/updateErrandJob`)는 `/api/errand`
     * (menuKey='errand') 로 들어온다. 매칭내역(MH) 행은 `errand_match`(또는 메뉴별 *_match),
     * 심부름 원글은 `errand` 테이블에 있어야 매칭내역 목록·심부름 목록이 올바르게 읽는다.
     * (구인 등 5메뉴 MH 행은 전용 `/matches` 서브라우터로 들어오므로 이 경로를 타지 않는다.)
     */
    const createMenuKey =
      incomingIsMatchHistory
        ? matchMenuKeyForOriginMenuKey(
            isErrandCategoryRow(incomingWithMedia) || opts.menuKey === 'errand'
              ? 'errand'
              : resolveOriginMenuKey(incomingWithMedia),
          )
        : isErrandCategoryRow(incomingWithMedia)
          ? 'errand'
          : opts.menuKey;
    /**
     * 수수료 게이트 — 관리자 등록비관리에 금액이 설정돼 있으면 **결제 없이는 생성하지 않는다.**
     * (원글=건당등록비 / 심부름 매칭내역=건당매칭비용. 요금 0원·038 마이그레이션 전이면 통과)
     */
    const feeCtx = { deps: feeConfigDeps, pool: getRemoteConfigPool(), registrationApi };
    const feeGate = incomingIsMatchHistory
      ? await assertMatchFeePaid(
          {
            menuKey: createMenuKey === 'errand_match' ? 'errand' : opts.menuKey,
            category: incomingWithMedia.category,
            matchHistoryId: incomingWithMedia.id,
            originId: incomingWithMedia.matchOriginId,
            chargeId: incomingWithMedia.matchFeeChargeId,
            loginId: mhRequesterLoginId || loginId,
          },
          feeCtx,
        )
      : await assertListingFeePaid(
          {
            menuKey: opts.menuKey,
            category: incomingWithMedia.category,
            jobId: incomingWithMedia.id,
            chargeId: incomingWithMedia.feeChargeId,
            loginId,
          },
          feeCtx,
        );
    if (!feeGate.allowed) {
      console.warn(`[${routeLabel}] fee gate blocked`, {
        id: incomingWithMedia.id,
        code: feeGate.body?.code,
      });
      return res.status(feeGate.status).json(feeGate.body);
    }
    await upsertJobToPostgres(incomingWithMedia, { menuKey: createMenuKey });
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, {
        targetId: incomingWithMedia.id,
        originId: incomingWithMedia.matchOriginId,
      }).catch(() => {});
    }
    console.log(`[${routeLabel}] created`, { id: incomingWithMedia.id, ms: Date.now() - reqT0, menuKey: createMenuKey });
    try {
      await invalidateJobsCache(incomingWithMedia, 'CUD', {
        reason: forceRecruitListing ? 'job.sync-listing-recruit' : 'job.post',
      });
    } catch (cacheErr) {
      console.warn(`[${routeLabel}] cache invalidate failed`, cacheErr?.message || cacheErr);
    }
    res.json(jobForPublicApiResponse(incomingWithMedia));

    if (createMenuKey === 'errand' && !incomingIsMatchHistory) {
      prefetchErrandUiRouteForListing(String(incomingWithMedia.id || '').trim());
    }

    /**
     * 심부름 MH 생성 직후 원글 status·신청수 서버 측 보정.
     * 신청자 클라이언트가 원글 PATCH 403 을 내도 등록자 목록/진행에 매칭중이 보이게 한다.
     */
    if (
      incomingIsMatchHistory &&
      (isErrandCategoryRow(incomingWithMedia) || opts.menuKey === 'errand') &&
      mhOriginSnapshot &&
      typeof mhOriginSnapshot === 'object'
    ) {
      const oid = String(incomingWithMedia.matchOriginId || mhOriginSnapshot.id || '').trim();
      if (oid) {
        void (async () => {
          try {
            const origin =
              (await readJobByIdFromPostgres(oid, { menuKey: 'errand' })) ||
              (await readJobByIdFromPostgres(oid)) ||
              mhOriginSnapshot;
            if (!origin || origin.isMatchHistory === true) return;
            const prevN = Math.max(
              0,
              Number(origin.errandApplyCount ?? origin.recruitCurrent ?? 0) || 0,
            );
            const nextN = prevN + 1;
            const bumped = normalizeJob({
              ...origin,
              status: '매칭중',
              isMatching: false,
              errandStatus: String(origin.errandStatus || 'open').trim() || 'open',
              errandApplyCount: nextN,
              recruitCurrent: nextN,
              updatedAt: nowIso(),
            });
            await upsertJobToPostgres(bumped, { menuKey: 'errand' });
            try {
              await invalidateJobsCache(bumped, 'CUD', { reason: 'errand.mh.apply-bump' });
            } catch {
              /* ignore */
            }
          } catch (bumpErr) {
            console.warn(`[${routeLabel}] errand origin apply bump failed`, {
              oid,
              error: bumpErr?.message || bumpErr,
            });
          }
        })();
      }
    }

    /** 심부름 원글 등록 후 PostGIS 배차 엔진 — 응답 지연 없이 fire-and-forget */
    const shouldRunErrandDispatch =
      incomingIsMatchHistory !== true &&
      (createMenuKey === 'errand' || isErrandCategoryRow(incomingWithMedia));
    if (shouldRunErrandDispatch) {
      void enrichErrandJobGeocode(incomingWithMedia)
        .then(async (jobForDispatch) => {
          const hasDep =
            Number.isFinite(Number(jobForDispatch.errandDepartureLat)) &&
            Number.isFinite(Number(jobForDispatch.errandDepartureLng));
          /** geocode 보강·dep_geom 이중쓰기 — 재배차 ST_DWithin 이 body-only 에 의존하지 않게 */
          if (hasDep) {
            try {
              await upsertJobToPostgres(jobForDispatch, {
                menuKey: createMenuKey,
                skipGeocodeEnrich: true,
              });
            } catch (persistErr) {
              console.warn('[errand-geocode] post-dispatch persist failed', {
                id: jobForDispatch.id,
                error: persistErr?.message || persistErr,
              });
            }
          }
          return runErrandDispatchEngine(jobForDispatch);
        })
        .then((result) => {
          if (result?.skipped) {
            console.log('[ErrandDispatchEngine] skipped', {
              id: incomingWithMedia.id,
              reason: result.reason,
            });
          } else if (result?.ok) {
            console.log('[ErrandDispatchEngine] triggered', {
              id: incomingWithMedia.id,
              runId: result.runId,
              candidateCount: result.candidateCount,
            });
          } else {
            console.warn('[ErrandDispatchEngine] failed', {
              id: incomingWithMedia.id,
              error: result?.error || result?.reason,
            });
          }
        })
        .catch((err) => {
          console.error('[ErrandDispatchEngine] failed', {
            id: incomingWithMedia.id,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
  } catch (e) {
    console.error(`[${routeLabel}] failed`, e);
    if (!res.headersSent) {
      const detail = e instanceof Error ? e.message : String(e);
      res.status(500).json({
        message: '등록에 실패했습니다.',
        ...(detail ? { detail } : {}),
      });
    }
  }
}


// Very small subset used by frontend (jobsRepo.updateJob -> PATCH /jobs/:id/user?userId=)
async function patchJobUserHandler(req, res, opts = {}) {
  const id = String(req.params.id);
  const userId = req.query?.userId != null ? String(req.query.userId) : '';
  if (!userId) return res.status(400).json({ message: 'userId required' });
  const job = await readJobByIdFromPostgres(id, { menuKey: opts.menuKey });
  if (!job) {
    const fallback = await readJobByIdFromPostgres(id);
    if (!fallback) return res.status(404).json({ message: 'Not found' });
    const next = { ...fallback, userId, updatedAt: nowIso() };
    await upsertJobToPostgres(next, { oldMenuKey: jobToMenuKey(fallback), menuKey: opts.menuKey });
    void invalidateJobsCache(next, 'CUD', { reason: 'job.patch_user' });
    return res.json({ ok: true });
  }
  const next = { ...job, userId, updatedAt: nowIso() };
  await upsertJobToPostgres(next, { oldMenuKey: jobToMenuKey(job), menuKey: opts.menuKey });
  void invalidateJobsCache(next, 'CUD', { reason: 'job.patch_user' });
  res.json({ ok: true });
}

/** PC 관리자 대시보드 — 호스트 CPU·메모리·디스크·GPU, 모바일 동시 세션 시간대별 피크 */
router.post('/menu-perf/samples', (req, res) => {
  const ok = pushMenuPerfSample(req.body || {});
  if (!ok) return res.status(400).json({ ok: false, error: 'invalid sample' });
  return res.json({ ok: true });
});

router.get('/admin/menu-perf/summary', requireAdminApi, (req, res) => {
  const sinceMs = Number(req.query.sinceMs) || 0;
  const thresholdMs = Number(req.query.thresholdMs) || 50;
  return res.json(summarizeMenuPerfSamples({ sinceMs, thresholdMs }));
});

router.get('/admin/menu-perf/samples', requireAdminApi, (req, res) => {
  const sinceMs = Number(req.query.sinceMs) || 0;
  const limit = Number(req.query.limit) || 500;
  return res.json({ samples: listMenuPerfSamples({ sinceMs, limit }) });
});

router.get('/admin/menu-perf/slow-samples', requireAdminApi, (req, res) => {
  const sinceMs = Number(req.query.sinceMs) || 0;
  const thresholdMs = Number(req.query.thresholdMs) || 50;
  const limit = Number(req.query.limit) || 80;
  return res.json({
    thresholdMs,
    samples: listSlowMenuPerfSamples({ sinceMs, thresholdMs, limit }),
  });
});

router.get('/admin/system-overview', requireAdminApi, async (_req, res) => {
  const partialErrors = [];
  const safe = async (label, fn, fallback) => {
    try {
      const v = typeof fn === 'function' ? fn() : fn;
      return v instanceof Promise ? await v : v;
    } catch (e) {
      partialErrors.push(`${label}: ${e && e.message ? e.message : String(e)}`);
      console.error(`[system-overview/${label}]`, e);
      return fallback;
    }
  };

  hourlyConcurrentStore.bumpNow();
  const extras = await safe('extras', () => collectSystemOverviewExtras(), {});
  const mu = process.memoryUsage();
  const hourlyConcurrent = await safe('hourlyConcurrent', () => hourlyConcurrentStore.getChartPoints(), []);
  const sessionMetrics = await safe('sessionMetrics', () => registrationApi.getMobileSessionMetrics(), { activeMobileSessions: 0 });
  const activeMobileSessions = sessionMetrics.activeMobileSessions ?? 0;

  const load1 = extras.loadAverage?.[0] ?? 0;
  const cores = Math.max(1, extras.cpuCores || 1);
  const loadScore = Math.min(100, Math.round((load1 / cores) * 100));
  const heapPct =
    mu.heapTotal > 0 ? Math.min(100, Math.round((mu.heapUsed / mu.heapTotal) * 100)) : 0;
  const diskRadarPct = extras.disks?.length
    ? Math.max(...extras.disks.map((d) => Number(d?.usedPercent) || 0), 0)
    : extras.disk?.usedPercent ?? 0;
  const healthRadar = [
    { axis: 'CPU', score: extras.cpuUsagePercent ?? loadScore },
    { axis: '메모리', score: extras.memory?.usagePercent ?? 0 },
    { axis: '디스크', score: diskRadarPct },
    { axis: '부하', score: loadScore },
    { axis: 'Node힙', score: heapPct },
  ];

  const response = {
    ...extras,
    healthRadar,
    hourlyConcurrent,
    activeMobileSessions,
    node: {
      rss: mu.rss,
      heapUsed: mu.heapUsed,
      heapTotal: mu.heapTotal,
      external: mu.external,
      uptimeSec: Math.floor(process.uptime()),
    },
    serverTime: new Date().toISOString(),
  };
  if (partialErrors.length) {
    response._partialErrors = partialErrors;
  }
  res.json(response);
});

/** PC 관리자 실시간매칭 — 구인·구직·일당·아르바이트 원글(모바일과 동일 집계) + MH는 신청자 보강용만 */
router.get('/admin/live-matching', requireAdminApi, async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    let originList = [];
    let mhList = [];
    const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
    const narrowDeps = isolation || isJobsListNarrowReadEnabled() ? buildNarrowReadDeps() : null;
    originList = await readRecruitLiveMatchingAllSsot(jobsStorageDeps);
    if (narrowDeps) {
      const mhScopes = [
        { menuKey: 'recruit_match', wt: '_full' },
        { menuKey: 'search_match', wt: '_full' },
        { menuKey: 'daily_match', wt: '_full' },
        { menuKey: 'alba_match', wt: '_full' },
        { menuKey: 'match', wt: 'posting' },
        { menuKey: 'match', wt: 'seeker' },
      ];
      for (const { menuKey, wt } of mhScopes) {
        try {
          const part = await readJobsListNarrow(narrowDeps, menuKey, wt);
          mhList.push(...part);
        } catch (narrowErr) {
          console.error(`[admin/live-matching] narrow read failed for ${menuKey}/${wt}`, narrowErr);
        }
      }
    }
    if (!originList.length) {
      console.warn(
        '[admin/live-matching] SSOT 원글 0건 — 모바일 4메뉴 GET 과 동일 집계만 사용 (legacy jobs 폴백 없음)',
      );
    }
    const enrichIds = new Set();
    let list = [];
    for (const j of [...originList, ...mhList]) {
      if (!j?.id || enrichIds.has(j.id)) continue;
      enrichIds.add(j.id);
      list.push(j);
    }
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      list = enrichJobsWithMemberJoin(list, joinMap);
      const accounts = await registrationApi.getRegistrationAccountsSnapshot();
      list = attachActiveApplicantFromMatchHistory(list);
      list = enrichRecruitApplicantIdentityFromAccounts(list, accounts);
      list = enrichRecruitMatchHistoryApplicantPhotos(list, accounts);
    } catch (enrichErr) {
      console.error('[admin/live-matching] applicant enrich failed', enrichErr);
    }
    const ssotOriginIds = new Set(originList.map((j) => String(j.id)));
    const enrichedOrigins = list.filter(
      (j) => j && !j.isMatchHistory && ssotOriginIds.has(String(j.id)),
    );
    const now = Date.now();
    const personal = [];
    const corporate = [];
    const matchingByType = { 구인: 0, 구직: 0, 일당: 0, 아르바이트: 0 };
    const pushRow = (j) => {
      try {
        const row = mapJobToAdminLiveRow(j);
        /** 기업/개인 탭 분류 — 모바일 카드 라벨(isRecruitEmployerAuthorListing)과 동일 SSOT */
        if (isRecruitEmployerAuthorListing(j)) corporate.push(row);
        else personal.push(row);
      } catch (rowErr) {
        console.warn('[admin/live-matching] mapJobToAdminLiveRow failed', j?.id, rowErr);
      }
    };

    /** 목록은 모바일 4메뉴 라이브 목록과 동일 — MH는 attachActiveApplicantFromMatchHistory 로 원글에만 병합 */
    for (const j of enrichedOrigins) {
      if (!j) continue;
      if (!isAdminLiveMatchingListingVisible(j, now)) continue;
      const menuType = classifyRecruitLiveMatchingMenuType(j);
      if (menuType in matchingByType) matchingByType[menuType] += 1;
      pushRow(j);
    }
    res.json({ personal, corporate, matchingByType, serverTime: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '실시간매칭 목록을 불러오지 못했습니다.' });
  }
});

/**
 * PC 관리자 실시간완료 — 구인 원글(이관·저장분).
 * query: matchSourcePage=구인 (기본)
 */
router.get('/admin/jobs/realtime-complete', requireAdminApi, async (req, res) => {
  try {
    const page = String(req.query?.matchSourcePage || '구인').trim() || '구인';
    let list = [];
    if (page === '구인' && isJobsListNarrowReadEnabled()) {
      const narrowDeps = buildNarrowReadDeps();
      if (narrowDeps) {
        try {
          const origins = await readJobsListNarrow(narrowDeps, 'recruit', 'posting');
          let mhRows = [];
          try {
            mhRows = await readJobsListNarrow(narrowDeps, 'recruit_match', '_full');
          } catch (mhErr) {
            console.error('[admin/jobs/realtime-complete] recruit_match narrow read failed', mhErr);
          }
          list = [...origins, ...mhRows];
        } catch (narrowErr) {
          console.error('[admin/jobs/realtime-complete] narrow read failed', narrowErr);
        }
      }
    }
    if (!list.length) {
      list = await readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
    }
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      list = enrichJobsWithMemberJoin(list, joinMap);
      const accounts = await registrationApi.getRegistrationAccountsSnapshot();
      list = attachActiveApplicantFromMatchHistory(list);
      list = enrichRecruitApplicantIdentityFromAccounts(list, accounts);
      list = enrichRecruitMatchHistoryApplicantPhotos(list, accounts);
    } catch (enrichErr) {
      console.error('[admin jobs realtime-complete] member enrich failed', enrichErr);
    }
    const archivedOrigins = [];
    for (const j of list) {
      if (!j || j.isMatchHistory) continue;
      const src = String(j.matchSourcePage || j.page || '').trim();
      if (src !== page) continue;
      if (page === '구인' && !isGuinPostingOrigin(j)) continue;
      if (!isGuinArchivedForAdmin(j)) continue;
      archivedOrigins.push(j);
    }
    const postings = buildGuinRealtimeCompletePostings(list, archivedOrigins, {
      mapJobToAdminLiveRow,
    });
    res.json({
      postings,
      matchSourcePage: page,
      serverTime: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[admin jobs realtime-complete]', e);
    res.status(500).json({ message: '구인 실시간완료 목록을 불러오지 못했습니다.' });
  }
});

/** PC 관리자 실시간관제지도 메뉴별 API (8개 → 단일 parameterized route) */
const MONITOR_URL_SEGMENT_MAP = {
  recruit: '구인',
  seeker: '구직',
  daily: '일당',
  alba: '아르바이트',
  'store-transfer': '부동산',
  'product-auction': '상품판매',
  errand: ERRAND_CATEGORY_CANONICAL,
};

const monitorReadDeps = {
  getRemoteConfigPool,
  useMobileJobsIsolationStorage,
  readJobsForPublicApi,
  readJobsFile,
  applyPublicJobsOutputPipeline,
  menuTableName,
  jobFromPgRow,
};

router.get('/admin/realtime-monitoring/:segment', requireAdminApi, async (req, res) => {
  try {
    const key = String(req.params.segment || '').trim();
    const segment = MONITOR_URL_SEGMENT_MAP[key];
    if (!segment) {
      return res.status(404).json({ message: '지원하지 않는 관제 세그먼트입니다.' });
    }
    const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
    let list = await readMonitorSegmentList(segment, monitorReadDeps);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      list = enrichJobsWithMemberJoin(list, joinMap);
    } catch (enrichErr) {
      console.warn('[admin/realtime-monitoring] member join enrich failed', enrichErr);
    }
    const { postings, seekers } = filterMonitorJobsBySegment(list, segment, {
      trustTableScope: isolation,
    });
    res.json({ postings, seekers, segment, serverTime: new Date().toISOString() });
  } catch (e) {
    console.error('[admin/realtime-monitoring]', req.params.segment, e);
    res.status(500).json({
      message: '관제 데이터를 불러오지 못했습니다.',
      detail: e instanceof Error ? e.message : String(e),
    });
  }
});

router.get('/admin/realtime-monitoring/map-bundle', requireAdminApi, async (_req, res) => {
  try {
    const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
    if (isolation) {
      const segmentLists = {};
      for (const segment of [
        '구인', '구직', '일당', '아르바이트',
        '부동산', '상품판매',
        ERRAND_CATEGORY_CANONICAL,
      ]) {
        segmentLists[segment] = await readMonitorSegmentList(segment, monitorReadDeps);
      }
      res.json(buildRealtimeMonitoringMapBundle(null, { segmentLists, trustTableScope: true }));
      return;
    }
    const list = await readJobsForPublicApi({ readJobsFile, applyPublicJobsOutputPipeline });
    res.json(buildRealtimeMonitoringMapBundle(list));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '실시간관제 지도 데이터를 불러오지 못했습니다.' });
  }
});

/** 심부름 매칭 협상 PATCH 화이트리스트 — 신청자(matchRequesterUserId)·등록자(authorUserId) 양쪽이
 *  본인 글이 아니어도 협상·확정·완료 흐름을 진행할 수 있도록 허용하는 필드 목록.
 *  여기 외 필드(예: 제목·주소·payType 등 등록 콘텐츠)는 등록자만 수정 가능.
 *  - 신청자가 원글 status='매칭중' 으로 표시되도록 갱신 → 등록자 카드에 양방향 화살표 표시.
 *  - 신청자/등록자 모두 매칭 행(`isMatchHistory=true`) 의 협상·확정·완료 필드 갱신.
 *  - matchSourcePage: 구인·구직·일당 탭 구분(신청자 PATCH 허용)
 */
async function patchJobByIdHandler(req, res, opts = {}) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const id = String(req.params.id || '').trim();
    /** 심부름 MH(match)·원글(errand) 행은 라우트 menuKey('recruit')와 다른 격리 테이블에 있을 수
     *  있으므로, 라우트 테이블에서 못 찾으면 전체 격리 테이블 스캔으로 폴백한다. */
    let job = await readJobByIdFromPostgres(id, { menuKey: opts.menuKey });
    if (!job) job = await readJobByIdFromPostgres(id);
    if (!job) return res.status(404).json({ message: 'Not found' });
    const decision = assertJobWriteAllowed({ loginId, job, req, routeLabel: 'PATCH /api/jobs/:id' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (!decision.allowed) {
      /** 심부름 매칭 협상 흐름: 신청자도 본인이 당사자인 매칭 행(또는 본인이 매칭을 건 원글)의
       *  매칭·협상 필드만 갱신 가능. 그 외 콘텐츠 필드 변경 시도는 그대로 403.
       */
      const negotiationOnly = isErrandNegotiationOnlyPatch(body, job);
      const participant = isErrandNegotiationParticipant(job, loginId);
      let allowAsNegotiation = negotiationOnly && participant;
      let negotiationGrant = allowAsNegotiation ? 'stored_participant' : '';
      /**
       * 신청자가 남의 원글에 「매칭중」 표시만 남기는 경로 — 좁은 키/값 + **본인 MH 존재 증명**.
       * (증명 없이 body 선언만 믿으면 아무 로그인 사용자가 남의 글 상태를 바꿀 수 있다)
       */
      if (!allowAsNegotiation && isSelfDeclaredApplicantOriginPatch(job, loginId, body)) {
        const proof = await findActiveErrandApplicantMatchRow(getRemoteConfigPool(), {
          originId: id,
          requesterLoginId: loginId,
        });
        if (proof) {
          allowAsNegotiation = true;
          negotiationGrant = 'applicant_origin_flag';
        }
      }
      /** 레거시 MH 행(당사자 필드 누락) — 원글 소유자면 허용 */
      if (!allowAsNegotiation && negotiationOnly && job?.isMatchHistory === true) {
        const oid = String(job.matchOriginId || '').trim();
        if (oid) {
          const origin = await readJobByIdFromPostgres(oid);
          if (origin && isErrandNegotiationParticipant(origin, loginId)) {
            allowAsNegotiation = true;
            negotiationGrant = 'mh_origin_owner';
          }
        }
      }
      if (!allowAsNegotiation) {
        const bodyKeys = Object.keys(body || {});
        const offending = bodyKeys.filter(
          (k) => k !== 'id' && k !== 'userId' && k !== 'authorUserId' && !ERRAND_NEGOTIATION_PATCH_KEYS.has(k),
        );
        console.log('[403-debug] negotiation gate', {
          jobId: id,
          loginId,
          bodyKeys,
          offending,
          negotiationOnly,
          participant,
          isMatchHistory: !!job?.isMatchHistory,
          bodyMatchRequesterUserId: body?.matchRequesterUserId ?? '(missing)',
          storedMatchRequesterUserId: job?.matchRequesterUserId ?? '(missing)',
        });
        return res.status(403).json({ message: '본인 등록 글만 수정할 수 있습니다.' });
      }
      console.log('[jobs PATCH] negotiation grant', { jobId: id, loginId, grant: negotiationGrant });
    }
    if (decision.mode === 'legacy_relax') {
      console.warn('[jobs PATCH] owner ids missing — relaxed delete/update', { jobId: id, loginId });
    }
    const patch = { ...body };
    delete patch.id;
    delete patch.userId;
    delete patch.authorUserId;
    /** 레거시 원글 — 접수번호 없으면 PATCH 시 자동 부여(부동산 등) */
    if (
      job?.isMatchHistory !== true &&
      !String(job?.listingReceiptNo || '').trim() &&
      !String(patch.listingReceiptNo || '').trim()
    ) {
      const receivedAt =
        patch.listingReceivedAt != null && Number.isFinite(Number(patch.listingReceivedAt))
          ? Number(patch.listingReceivedAt)
          : job?.listingReceivedAt != null && Number.isFinite(Number(job.listingReceivedAt))
            ? Number(job.listingReceivedAt)
            : Date.parse(String(job?.createdAt || job?.date || '')) || Date.now();
      patch.listingReceiptNo = generateListingReceiptNo(new Date(receivedAt));
      if (patch.listingReceivedAt == null && job?.listingReceivedAt == null) {
        patch.listingReceivedAt = receivedAt;
      }
    }
    const merged = normalizeJob({
      ...job,
      ...patch,
      id: job.id,
      userId: job.userId || job.authorUserId || loginId,
    });
    let nextRow = { ...merged, updatedAt: nowIso() };
    const { row: nextRowWithMedia } = await materializeJobListingMedia(nextRow);
    nextRow = nextRowWithMedia;
    /** 저장 테이블도 행 종류로 결정 — MH 행은 match, 심부름 원글은 errand (라우트 menuKey 무시) */
    const patchMenuKey =
      nextRow?.isMatchHistory === true
        ? 'match'
        : isErrandCategoryRow(nextRow)
          ? 'errand'
          : opts.menuKey;
    await upsertJobToPostgres(nextRow, { oldMenuKey: jobToMenuKey(job), menuKey: patchMenuKey });
    if (!nextRow.isMatchHistory && isGuinPostingOrigin(nextRow)) {
      nextRow = await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, nextRow);
    } else if (nextRow.isMatchHistory) {
      const oid = String(nextRow.matchOriginId || '').trim();
      const st = String(patch.status || nextRow.status || '').trim();
      if (
        oid &&
        (st === '매칭완료' ||
          st === '구인확정' ||
          patch.recruitCompletedCount != null)
      ) {
        const origin =
          (await readJobByIdFromPostgres(oid)) ||
          null;
        if (origin) await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, origin);
      }
    }
    const matchLike =
      patch.status != null ||
      patch.matchedAt != null ||
      patch.matchRequesterUserId != null ||
      patch.recruitCurrent != null ||
      patch.recruitCompletedCount != null;
    void invalidateJobsCache(nextRow, matchLike ? 'MATCH' : 'CUD', { reason: 'job.patch' });
    res.json(jobForPublicApiResponse(nextRow));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '저장에 실패했습니다.' });
  }
}

/**
 * POST /api/jobs/match-confirm
 * 구인·구직 매칭 확정 — 원글 PATCH + MH INSERT 단일 PostgreSQL 트랜잭션(파일 잠금 없음).
 * body: { originId?, jobPatch?, matchHistory? } (모바일: originServerPatch / matchHistoryRow 별칭 허용)
 */
async function postJobsMatchConfirmHandler(req, res) {
  let menuSpec = GUIN_MENU_SPEC;
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const originPatch = body.jobPatch || body.originServerPatch || {};
    const mhRaw = body.matchHistory || body.matchHistoryRow || {};
    const originId = String(
      body.originId || originPatch.id || mhRaw.matchOriginId || '',
    ).trim();
    if (!originId) {
      return res.status(400).json({ message: 'originId 가 필요합니다.' });
    }
    let origin = await readJobByIdFromPostgres(originId);
    if (!origin) return res.status(404).json({ message: 'Not found' });
    const sourcePage = String(
      mhRaw.matchSourcePage || origin.matchSourcePage || origin.page || '구인',
    ).trim();
    menuSpec = resolveRecruitMenuSpecBySourcePage(sourcePage);
    if (!String(origin.matchSourcePage || origin.page || '').trim()) {
      origin = {
        ...origin,
        page: sourcePage,
        matchSourcePage: sourcePage,
        category: String(origin.category || '').trim() || sourcePage,
      };
    }
    const applicantUid = normalizeLoginId(
      String(mhRaw.matchRequesterUserId || loginId || ''),
    );
    if (applicantUid && !String(mhRaw.matchRequesterUserId || '').trim()) {
      mhRaw.matchRequesterUserId = applicantUid;
    }
    const decision = assertJobWriteAllowed({
      loginId,
      job: origin,
      req,
      routeLabel: 'POST /api/jobs/match-confirm',
    });
    if (!decision.allowed) {
      const participant = isErrandNegotiationParticipant(origin, loginId);
      /**
       * 심부름 신청자 경로 — 「본인이 신청자」라는 요청 body 선언 대신
       * **DB 에 본인 매칭내역이 있는지**로 확인한다(선언만 믿으면 아무 로그인 사용자가 확정 가능).
       */
      let applicantOk = Boolean(applicantUid) && applicantUid === normalizeLoginId(loginId);
      if (!participant && isErrandCategoryRow(origin)) {
        applicantOk = Boolean(
          await findActiveErrandApplicantMatchRow(getRemoteConfigPool(), {
            originId,
            requesterLoginId: loginId,
          }),
        );
      }
      if (!participant && !applicantOk) {
        return res.status(403).json({ message: '매칭 확정 권한이 없습니다.' });
      }
    }
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
    const reqUid = normalizeLoginId(
      String(mhRaw.matchRequesterUserId || loginId || ''),
    );
    if (reqUid) {
      let checkRows = [];
      if (isJobsListNarrowReadEnabled()) {
        const narrowDeps = buildNarrowReadDeps();
        if (narrowDeps) {
          const scopes = [
            { menuKey: 'guin', wt: 'posting' },
            { menuKey: 'gujik', wt: 'seeker' },
            { menuKey: 'daily', wt: 'posting' },
            { menuKey: 'alba', wt: 'posting' },
          ];
          for (const { menuKey, wt } of scopes) {
            try {
              const part = await readJobsListNarrow(narrowDeps, menuKey, wt);
              checkRows.push(...part);
            } catch (e) {
              /* ignore narrow failure */
            }
          }
        }
      }
      if (!checkRows.length) {
        try {
          checkRows = await readJobsFile();
        } catch (e) {
          checkRows = [];
        }
      }
      const dupActive = checkRows.some((j) => {
        if (j?.isMatchHistory !== true) return false;
        if (String(j.matchOriginId || '').trim() !== originId) return false;
        if (normalizeLoginId(String(j.matchRequesterUserId || '')) !== reqUid) return false;
        if (j.matchLost === true) return false;
        const st = String(j.status || '').trim();
        return RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st);
      });
      if (dupActive) {
        return res.status(409).json({
          message: '이미 진행 중인 매칭 신청이 있습니다.',
          error: 'DUPLICATE_ACTIVE_MATCH',
        });
      }
    }
    const confirmFn =
      menuSpec.id === 'gujik'
        ? confirmGujikMatchInTransaction
        : menuSpec.id === 'daily'
          ? confirmDailyMatchInTransaction
          : menuSpec.id === 'alba'
            ? confirmAlbaMatchInTransaction
            : menuSpec.id === 'storeTransfer'
              ? confirmStoreTransferMatchInTransaction
              : confirmGuinMatchInTransaction;
    const defaultOriginStatus =
      menuSpec.id === 'storeTransfer'
        ? undefined
        : menuSpec.id === 'guin'
          ? RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE
          : RECRUIT_DB_STATUS.ORIGIN_MATCHING;
    const result = await confirmFn(pool, {
      originId,
      originPatch: normalizeJob({
        ...originPatch,
        id: originId,
        matchSourcePage: sourcePage,
        page: sourcePage,
        ...(defaultOriginStatus != null
          ? { status: originPatch.status ?? defaultOriginStatus }
          : {}),
      }),
      matchHistoryRow: normalizeJob({
        ...mhRaw,
        isMatchHistory: true,
        matchOriginId: originId,
        matchSourcePage: sourcePage,
        category: String(mhRaw.category || '').trim() || sourcePage,
        page: sourcePage,
      }),
      readJobById: readJobByIdFromPostgres,
      storageFlags: await resolveJobsStorageFlags(jobsStorageDeps),
    });
    let originOut = result.origin;
    if (isGuinPostingOrigin(originOut)) {
      originOut = await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, originOut);
    }
    const mhPublic = jobForPublicApiResponse(result.matchHistory);
    const originPublic = jobForPublicApiResponse(originOut);
    try {
      await invalidateJobsCache(originOut, 'MATCH', { reason: 'job.match-confirm' });
    } catch (cacheErr) {
      console.warn('[jobs match-confirm] cache invalidate failed', cacheErr?.message || cacheErr);
    }
    broadcastRecruitMhSync({
      matchHistoryId: String(mhPublic?.id || result.matchHistory?.id || ''),
      matchHistory: mhPublic,
      origin: originPublic,
      reason: 'job.match-confirm',
    });
    res.json({
      ok: true,
      origin: originPublic,
      matchHistory: mhPublic,
    });
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (msg === 'ORIGIN_NOT_FOUND') {
      return res.status(404).json({ message: 'Not found' });
    }
    if (msg === 'DUPLICATE_ACTIVE_MATCH') {
      return res.status(409).json({
        message: '이미 진행 중인 매칭 신청이 있습니다.',
        error: 'DUPLICATE_ACTIVE_MATCH',
      });
    }
    if (msg === 'MENU_SCOPE_MISMATCH') {
      return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
    }
    console.error('[jobs match-confirm]', e);
    res.status(500).json({
      message: menuSpec?.matchApplyFailMessage || '구인매칭 신청에 실패했습니다.',
      error: 'DB_TRANSACTION_ERROR',
    });
  }
}
router.post('/jobs/match-confirm', postJobsMatchConfirmHandler);
router.post('/jobs/matches/confirm', postJobsMatchConfirmHandler);

/**
 * POST /api/jobs/match-registrant-ack
 * 구인·4메뉴 — 등록자 「매칭확인」(신청자 매칭확정 단계 대기)
 * body: { matchHistoryId }
 */
async function postJobsMatchRegistrantAckHandler(req, res) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
    if (!mhId) {
      return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
    }
    const mh = await readJobByIdFromPostgres(mhId);
    if (!mh) return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
    if (mh?.isMatchHistory !== true) {
      return res.status(400).json({ message: '매칭내역 행이 아닙니다.' });
    }
    const uid = normalizeLoginId(String(loginId));
    const owners = jobOwnerCandidates(mh);
    const snapOriginOwner = normalizeLoginId(String(mh.matchOriginAuthorUserId || ''));
    let isOriginOwner =
      (uid && owners.includes(uid)) || (uid && snapOriginOwner && uid === snapOriginOwner);
    if (!isOriginOwner) {
      const originId = String(mh.matchOriginId || '').trim();
      const origin = originId ? await readJobByIdFromPostgres(originId) : null;
      const originOwners = origin ? jobOwnerCandidates(origin) : [];
      if (!uid || !originOwners.includes(uid)) {
        return res.status(403).json({ message: '매칭 확인은 등록자만 할 수 있습니다.' });
      }
      isOriginOwner = true;
    }
    const prevAck = String(mh.matchRegistrantAckAt || '').trim();
    if (prevAck) {
      return res.json({
        ok: true,
        alreadyAcked: true,
        matchHistory: jobForPublicApiResponse(mh),
      });
    }
    const ackAt = nowIso();
    /** 등록자 「매칭확인」 — ack 만 기록. DB status·최종확정은 신청자 match-finalize 전용. */
    const nextRow = normalizeJob({
      ...mh,
      matchRegistrantAckAt: ackAt,
      updatedAt: ackAt,
    });
    await upsertJobToPostgres(nextRow, { oldMenuKey: jobToMenuKey(mh) });
    void invalidateJobsCache(nextRow, 'MATCH', { reason: 'job.match-registrant-ack' });
    const mhPublic = jobForPublicApiResponse(nextRow);
    const originId = String(mh.matchOriginId || '').trim();
    const originRow = originId ? await readJobByIdFromPostgres(originId) : null;
    broadcastRecruitMhSync({
      matchHistoryId: String(mhPublic?.id || mhId),
      matchHistory: mhPublic,
      origin: originRow ? jobForPublicApiResponse(originRow) : undefined,
      reason: 'job.match-registrant-ack',
    });
    res.json({
      ok: true,
      matchHistory: mhPublic,
    });
  } catch (e) {
    console.error('[jobs match-registrant-ack]', e);
    res.status(500).json({ message: '매칭 확인 저장에 실패했습니다.' });
  }
}
router.post('/jobs/match-registrant-ack', postJobsMatchRegistrantAckHandler);
router.post('/jobs/matches/registrant-ack', postJobsMatchRegistrantAckHandler);

/**
 * POST /api/jobs/match-cancel
 * 구인·4메뉴 매칭 취소 — 원글 recruitCurrent 감소 + MH DELETE 단일 트랜잭션
 * body: { matchHistoryId?, mhId?, originId?, originPatch? }
 */
async function postJobsMatchCancelHandler(req, res) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mhId = String(
      body.matchHistoryId || body.mhId || body.id || '',
    ).trim();
    if (!mhId) {
      return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
    }
    const mhProbe = await readJobByIdFromPostgres(mhId);
    if (!mhProbe || mhProbe.isMatchHistory !== true) {
      return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
    }
    const mhSt = String(mhProbe.status || '').trim();
    if (
      mhSt === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
      mhSt === RECRUIT_DB_STATUS.GUIN_CONFIRMED ||
      mhSt === '매칭완료' ||
      Boolean(String(mhProbe.matchCompletedAt || '').trim())
    ) {
      return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
    }
    const originId = String(
      body.originId || mhProbe.matchOriginId || '',
    ).trim();
    const originRow = originId ? await readJobByIdFromPostgres(originId) : null;
    const originProbe = originRow || mhProbe;
    const originPatch = body.originPatch || body.jobPatch || {};
    const decision = assertJobWriteAllowed({
      loginId,
      job: mhProbe,
      req,
      routeLabel: 'POST /api/jobs/match-cancel',
    });
    if (!decision.allowed) {
      /** 저장된 MH·원글 기준만 — 요청 body 로 「본인이 신청자」를 선언하는 우회 차단 */
      const participant =
        isErrandNegotiationParticipant(mhProbe, loginId) ||
        isErrandNegotiationParticipant(originProbe, loginId);
      if (!participant) {
        return res.status(403).json({ message: '매칭 취소 권한이 없습니다.' });
      }
    }
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
    const cancelSourcePage = String(
      mhProbe.matchSourcePage || mhProbe.page || mhProbe.category || '',
    ).trim();
    const isErrandCancel =
      isErrandCategoryRow(mhProbe) ||
      (originRow && isErrandCategoryRow(originRow)) ||
      jobToMenuKey(mhProbe) === 'errand_match' ||
      jobToMenuKey(originProbe) === 'errand' ||
      cancelSourcePage === '심부름' ||
      cancelSourcePage === '심부룸';
    let cancelMenuSpec = resolveRecruitMenuSpecBySourcePage(cancelSourcePage);
    if (originRow && typeof originRow === 'object' && originRow.isMatchHistory !== true) {
      const originMk = jobToMenuKey(originRow);
      const fromOrigin = ALL_RECRUIT_MENU_SPECS.find((spec) => spec.menuKey === originMk);
      if (fromOrigin) cancelMenuSpec = fromOrigin;
    }
    const cancelFn = isErrandCancel
      ? cancelErrandMatchInTransaction
      : cancelMenuSpec.id === 'gujik'
        ? cancelGujikMatchInTransaction
        : cancelMenuSpec.id === 'daily'
          ? cancelDailyMatchInTransaction
          : cancelMenuSpec.id === 'alba'
            ? cancelAlbaMatchInTransaction
            : cancelMenuSpec.id === 'storeTransfer'
              ? cancelStoreTransferMatchInTransaction
              : cancelGuinMatchInTransaction;
    const storageFlags = await resolveJobsStorageFlags(jobsStorageDeps);
    const result = await cancelFn(pool, {
      matchHistoryId: mhId,
      originId,
      originPatch: normalizeJob({ ...originPatch, id: originId }),
      readJobById: readJobByIdFromPostgres,
      storageFlags,
    });
    /**
     * 건당매칭비용 환급 — **신청자 본인 취소만**. 등록자가 취소한 경우는 환급하지 않는다.
     * (요구사항: 매칭 신청자만 취소 시 결제 포인트 자동 반환)
     */
    let feeRefund = null;
    const cancelUid = normalizeLoginId(String(loginId || ''));
    const applicantUid = normalizeLoginId(
      String(mhProbe.matchRequesterLoginId || mhProbe.matchRequesterUserId || ''),
    );
    if (cancelUid && applicantUid && cancelUid === applicantUid) {
      feeRefund = await refundMatchFeeForApplicantCancel(
        {
          originId,
          matchHistoryId: mhId,
          chargeId: mhProbe.matchFeeChargeId,
          applicantLoginId: cancelUid,
          reason: '매칭 신청 취소',
        },
        { pool, registrationApi },
      ).catch((refundErr) => {
        console.warn('[jobs match-cancel] 매칭비 환급 실패', refundErr?.message || refundErr);
        return null;
      });
    }
    let originOut = result.origin;
    if (isGuinPostingOrigin(originOut)) {
      originOut = await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, originOut);
    }
    const originPublic = jobForPublicApiResponse(originOut);
    try {
      await invalidateJobsCache(originOut, 'MATCH', { reason: 'job.match-cancel' });
      /** 매칭내역(MH) 자체도 캐시에서 제거 — 목록 즉시 반영 */
      if (mhProbe) {
        await invalidateJobsCache(mhProbe, 'MATCH', { reason: 'job.match-cancel.mh' });
      }
    } catch (cacheErr) {
      console.warn('[jobs match-cancel] cache invalidate failed', cacheErr?.message || cacheErr);
    }
    broadcastRecruitMhSync({
      matchHistoryId: String(result.matchHistoryId || mhId),
      matchHistory: mhProbe ? jobForPublicApiResponse(mhProbe) : undefined,
      origin: originPublic,
      cancelled: true,
      matchHistoryIdsToRemove: Array.isArray(result.matchHistoryIdsToRemove)
        ? result.matchHistoryIdsToRemove.map((id) => String(id || '').trim()).filter(Boolean)
        : [String(result.matchHistoryId || mhId)],
      reason: 'job.match-cancel',
    });
    res.json({
      ok: true,
      origin: originPublic,
      matchHistoryId: result.matchHistoryId,
      cancelled: true,
      ...(feeRefund?.refunded
        ? { feeRefunded: true, feeRefundWon: feeRefund.amountWon, feeChargeId: feeRefund.chargeId }
        : {}),
    });
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (msg === 'ORIGIN_NOT_FOUND' || msg === 'MATCH_HISTORY_NOT_FOUND') {
      return res.status(404).json({ message: 'Not found' });
    }
    if (msg === 'MATCH_ALREADY_FINALIZED') {
      return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
    }
    if (msg === 'MENU_SCOPE_MISMATCH') {
      return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
    }
    console.error('[jobs match-cancel]', e);
    res.status(500).json({ message: '매칭 취소에 실패했습니다.', error: 'DB_TRANSACTION_ERROR' });
  }
}
router.post('/jobs/match-cancel', postJobsMatchCancelHandler);
router.post('/jobs/matches/cancel', postJobsMatchCancelHandler);

/**
 * POST /api/jobs/store-match-complete
 * 부동산 진행완료(mode=progress) · 최종완료(mode=final)
 * body: { mode, matchHistoryId, originId?, matchHistoryPatch?, siblingPatches?, originPatch? }
 */
async function postJobsStoreMatchCompleteHandler(req, res) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mode = String(body.mode || '').trim() === 'final' ? 'final' : 'progress';
    const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
    if (!mhId) {
      return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
    }
    const mhProbe = await readJobByIdFromPostgres(mhId);
    if (!mhProbe || mhProbe.isMatchHistory !== true) {
      return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
    }
    const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
    const originRow = originId ? await readJobByIdFromPostgres(originId) : null;
    const originProbe = originRow || mhProbe;
    const decision = assertJobWriteAllowed({
      loginId,
      job: mhProbe,
      req,
      routeLabel: 'POST /api/jobs/store-match-complete',
    });
    if (!decision.allowed) {
      const originDecision = originRow
        ? assertJobWriteAllowed({
            loginId,
            job: originRow,
            req,
            routeLabel: 'POST /api/jobs/store-match-complete.origin',
          })
        : { allowed: false };
      const participant =
        isErrandNegotiationParticipant(mhProbe, loginId) ||
        isErrandNegotiationParticipant(originProbe, loginId);
      if (!originDecision.allowed && !participant) {
        return res.status(403).json({ message: '진행 완료 권한이 없습니다.' });
      }
    }
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
    const storageFlags = await resolveJobsStorageFlags(jobsStorageDeps);
    const result = await completeStoreTransferMatchInTransaction(pool, {
      mode,
      matchHistoryId: mhId,
      originId,
      matchHistoryPatch: body.matchHistoryPatch || {},
      siblingPatches: Array.isArray(body.siblingPatches) ? body.siblingPatches : [],
      originPatch: body.originPatch || {},
      readJobById: readJobByIdFromPostgres,
      storageFlags,
    });
    const mhPublic = jobForPublicApiResponse(result.matchHistory);
    const originPublic = result.origin ? jobForPublicApiResponse(result.origin) : null;
    try {
      if (result.origin) {
        await invalidateJobsCache(result.origin, 'MATCH', { reason: 'job.store-match-complete' });
      }
      if (result.matchHistory) {
        await invalidateJobsCache(result.matchHistory, 'MATCH', {
          reason: 'job.store-match-complete.mh',
        });
      }
    } catch (cacheErr) {
      console.warn('[jobs store-match-complete] cache invalidate failed', cacheErr?.message || cacheErr);
    }
    broadcastRecruitMhSync({
      matchHistoryId: String(mhPublic?.id || mhId),
      matchHistory: mhPublic,
      origin: originPublic,
      reason: 'job.store-match-complete',
    });
    res.json({
      ok: true,
      mode,
      matchHistory: mhPublic,
      siblings: Array.isArray(result.siblings)
        ? result.siblings.map((r) => jobForPublicApiResponse(r))
        : [],
      origin: originPublic,
    });
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (msg === 'MATCH_HISTORY_NOT_FOUND' || msg === 'ORIGIN_NOT_FOUND') {
      return res.status(404).json({ message: 'Not found' });
    }
    console.error('[jobs store-match-complete]', e);
    res.status(500).json({
      message: '진행 완료 처리에 실패했습니다.',
      error: 'DB_TRANSACTION_ERROR',
      detail: msg || undefined,
    });
  }
}
router.post('/jobs/store-match-complete', postJobsStoreMatchCompleteHandler);
router.post('/jobs/matches/store-complete', postJobsStoreMatchCompleteHandler);

/**
 * POST /api/jobs/match-finalize
 * 신청자 최종 매칭확정 — 승자 MH 매칭완료 + 동일 원글 다른 진행 MH 삭제 + 원글 슬롯 반영
 * body: { matchHistoryId, originId?, siblingMatchHistoryIds? }
 */
async function postJobsMatchFinalizeHandler(req, res) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mhId = String(
      body.matchHistoryId || body.mhId || body.id || '',
    ).trim();
    if (!mhId) {
      return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
    }
    const mhProbe = await readJobByIdFromPostgres(mhId);
    if (!mhProbe || mhProbe.isMatchHistory !== true) {
      return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
    }
    const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
    const userName = String(body.userName || '').trim();
    const siblingFromBody = Array.isArray(body.siblingMatchHistoryIds)
      ? body.siblingMatchHistoryIds.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const siblingMatchHistoryIds = [...new Set(siblingFromBody)];

    /** 신청자 직접 확인을 먼저 — assertJobWriteAllowed의 owner-candidate 타입 불일치 우회 */
    const recruitApplicant =
      isRecruitMatchHistoryRow(mhProbe) &&
      applicantMatchesRow(mhProbe, loginId, userName);
    const isParticipant =
      recruitApplicant || isErrandNegotiationParticipant(mhProbe, loginId);

    if (!isParticipant) {
      const decision = assertJobWriteAllowed({
        loginId,
        job: mhProbe,
        req,
        routeLabel: 'POST /api/jobs/match-finalize',
      });
      if (!decision.allowed) {
        return res.status(403).json({ message: '매칭 확정은 신청자만 할 수 있습니다.' });
      }
    }

    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
    const storageFlags = await resolveJobsStorageFlags(jobsStorageDeps);
    const result = await finalizeGuinMatchInTransaction(pool, {
      matchHistoryId: mhId,
      loginId,
      userName,
      siblingMatchHistoryIds,
      readJobById: readJobByIdFromPostgres,
      storageFlags,
    });
    let originOut = result.origin;
    if (isGuinPostingOrigin(originOut)) {
      originOut = await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, originOut);
    }
    void invalidateJobsCache(originOut, 'MATCH', { reason: 'job.match-finalize' });
    const mhPublic = jobForPublicApiResponse(result.matchHistory);
    const originPublic = jobForPublicApiResponse(originOut);
    broadcastRecruitMhSync({
      matchHistoryId: String(mhPublic?.id || mhId),
      matchHistory: mhPublic,
      origin: originPublic,
      reason: 'job.match-finalize',
    });
    res.json({
      ok: true,
      alreadyComplete: !!result.alreadyComplete,
      origin: originPublic,
      matchHistory: mhPublic,
    });
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (msg === 'MATCH_HISTORY_NOT_FOUND' || msg === 'ORIGIN_NOT_FOUND') {
      return res.status(404).json({ message: 'Not found' });
    }
    if (msg === 'REGISTRANT_ACK_REQUIRED') {
      return res.status(400).json({
        message: '등록자가 매칭확인한 뒤에 구인확정할 수 있습니다.',
      });
    }
    if (msg === 'APPLICANT_ONLY') {
      return res.status(403).json({ message: '매칭 확정은 신청자만 할 수 있습니다.' });
    }
    console.error('[jobs match-finalize]', e);
    res.status(500).json({
      message: '매칭 확정에 실패했습니다.',
      error: 'DB_TRANSACTION_ERROR',
      detail: msg || undefined,
    });
  }
}
router.post('/jobs/match-finalize', postJobsMatchFinalizeHandler);
router.post('/jobs/matches/finalize', postJobsMatchFinalizeHandler);

/** 모바일: 등록자 본인 글 삭제 — PATCH와 동일한 소유권·예외(ILKKUN_RELAX_OWNER_CHECK·관리자 Bearer) */
async function deleteRelatedMatchHistoryForOrigin(originId) {
  const oid = String(originId || '').trim();
  if (!oid) return;
  const pool = getRemoteConfigPool();
  if (!pool) return;
  try {
    if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
      const matchTables = [
        'mobile_jobs_recruit_match',
        'mobile_jobs_search_match',
        'mobile_jobs_daily_match',
        'mobile_jobs_alba_match',
        'mobile_jobs_errand_match',
        'mobile_jobs_closeout_match',
        'mobile_jobs_store_transfer_match',
        
        'mobile_jobs_match',
      ];
      const originReady = await getMatchTablesWithOriginIdReady(pool);
      for (const tn of matchTables) {
        try {
          const originPred = originIdPred(tn, originReady, false);
          await pool.query(`DELETE FROM ${tn} WHERE ${originPred}`, [oid]);
        } catch (e) {
          if (e?.code !== '42P01') throw e;
        }
      }
    }
  } catch (e) {
    console.warn('[jobs DELETE] match history cleanup failed', oid, e?.message || e);
  }
}

async function deleteJobByIdHandler(req, res, opts = {}) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const id = String(req.params.id || '').trim();
    /** 심부름 MH(match)·원글(errand) 행은 라우트 menuKey 와 다른 테이블에 있을 수 있어 전체 스캔 폴백 */
    let job = await readJobByIdFromPostgres(id, { menuKey: opts.menuKey });
    if (!job) job = await readJobByIdFromPostgres(id);
    if (!job) return res.status(404).json({ message: 'Not found' });
    /** 타입 안전한 직접 비교 — userId(문자열) vs loginId(문자열) */
    const jobOwnerId = String(job?.userId ?? job?.authorUserId ?? '').trim();
    if (jobOwnerId && String(loginId).trim() !== jobOwnerId) {
      return res.status(403).json({ message: '본인 등록 글만 삭제할 수 있습니다.' });
    }
    const decision = assertJobWriteAllowed({ loginId, job, req, routeLabel: 'DELETE /api/jobs/:id' });
    if (!decision.allowed) {
      return res.status(403).json({ message: '본인 등록 글만 삭제할 수 있습니다.' });
    }
    if (decision.mode === 'legacy_relax') {
      console.warn('[jobs DELETE] owner ids missing — relaxed', { jobId: id, loginId });
    }
    /** menuKey 미지정 → 모든 격리 테이블에서 id 로 삭제.
     *  id 는 전역 유일이라 안전하며, 마이그레이션 유령행·분류 오차로 다른 메뉴 테이블에
     *  같은 id 가 남아 목록이 계속 노출되는 문제(웹 삭제 후 앱에 잔존)를 방지한다. */
    await deleteJobFromPostgres(id);
    await deleteRelatedMatchHistoryForOrigin(id);
    try {
      await invalidateJobsCache(job, 'CUD', { reason: 'job.delete' });
    } catch (cacheErr) {
      console.warn('[jobs DELETE] cache invalidate failed', cacheErr?.message || cacheErr);
    }
    return res.json({ ok: true, id });
  } catch (e) {
    console.error('[jobs DELETE]', e);
    return res.status(500).json({ message: '삭제에 실패했습니다.' });
  }
}

/**
 * POST /api/jobs/purge-my-recruit-matches
 * 로그인 사용자 본인의 구인·4메뉴 매칭내역(MH) DB 삭제 + 원글 모집인원·상태 복구.
 * body: { matchSourcePage?: '구인'|..., matchRequesterName?: string, dryRun?: boolean }
 */
async function purgeMyRecruitMatchesHandler(req, res) {
  try {
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const matchSourcePage = String(body.matchSourcePage || '').trim() || undefined;
    const userName = String(body.matchRequesterName || body.userName || '').trim();
    const dryRun = body.dryRun === true;
    const readJobsList = async () => {
      let rows = [];
      if (isJobsListNarrowReadEnabled()) {
        const narrowDeps = buildNarrowReadDeps();
        if (narrowDeps) {
          const scopes = [
            { menuKey: 'guin', wt: 'posting' },
            { menuKey: 'gujik', wt: 'seeker' },
            { menuKey: 'daily', wt: 'posting' },
            { menuKey: 'alba', wt: 'posting' },
          ];
          for (const { menuKey, wt } of scopes) {
            try {
              const part = await readJobsListNarrow(narrowDeps, menuKey, wt);
              rows.push(...part);
            } catch (e) {
              /* ignore narrow failure */
            }
          }
        }
      }
      if (!rows.length) {
        rows = await readJobsFile();
      }
      return rows;
    };
    const result = await purgeRecruitMatchesForApplicant({
      loginId,
      userName,
      matchSourcePage,
      dryRun,
      readJobsList,
      deleteJob: deleteJobFromPostgres,
      upsertJob: upsertJobToPostgres,
    });
    res.json({ ok: true, ...result });
  } catch (e) {
    console.error('[purge-my-recruit-matches]', e);
    res.status(500).json({ message: '매칭 데이터 삭제에 실패했습니다.' });
  }
}

/**
 * POST /api/jobs/purge-by-listing-receipt
 * 접수번호 기준 원글·연결 MH 완전 삭제 (등록자·신청자·관리자 Bearer).
 * body: { listingReceiptNo: string, dryRun?: boolean }
 */
let purgeListingReceiptAuthRevLogged = false;

async function purgeByListingReceiptHandler(req, res) {
  try {
    if (!purgeListingReceiptAuthRevLogged) {
      purgeListingReceiptAuthRevLogged = true;
      console.log(
        `[purge-by-listing-receipt] auth engine ${PURGE_LISTING_RECEIPT_AUTH_REV}`,
      );
    }
    const loginId = registrationApi.getBearerLoginId(req);
    if (!loginId && !isAdminBearerRequest(req)) {
      return res.status(401).json({ message: '로그인이 필요합니다.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const receiptRaw = String(body.listingReceiptNo || '').trim();
    if (!receiptRaw) {
      return res.status(400).json({ message: 'listingReceiptNo 가 필요합니다.' });
    }
    const receiptNorm = normReceiptKey(receiptRaw);
    const dryRun = body.dryRun === true;
    const optionalOriginId = normJobId(
      body.originJobId || body.jobId || body.originId || '',
    );
    const bearerMemberNo = loginId ? await resolveBearerMemberNo(loginId, { getMemberJoinInfoByLoginId: (lid) => registrationApi.getMemberJoinInfoByLoginId(lid) }) : '';
    const routeLabel = 'POST /api/jobs/purge-by-listing-receipt';
    const list = await readJobsFile();
    const seedOriginIds = collectSeedOriginIds(list, receiptNorm, optionalOriginId);

    const { ownedOriginIds, ultimateCleanup } = await resolveOwnedOriginIdsForPurge({
      list,
      seedOriginIds,
      optionalOriginId,
      loginId,
      bearerMemberNo,
      req,
      routeLabel,
      assertJobWriteAllowed,
      isAdminBearerRequest,
      readJobById: readJobByIdFromPostgres,
    });

    const targets = [];
    const deleteIds = new Set();
    for (const j of list) {
      if (!j || typeof j !== 'object') continue;
      const id = normJobId(j.id);
      const oid = normJobId(j.matchOriginId);
      const hit =
        purgeTargetRowHit(j, receiptNorm, seedOriginIds, optionalOriginId) ||
        (optionalOriginId &&
          j?.isMatchHistory === true &&
          sameJobId(j.matchOriginId, optionalOriginId));
      if (!hit || !id || deleteIds.has(id)) continue;
      if (!isAdminBearerRequest(req)) {
        const underOwnedOrigin = oid && jobIdInSet(oid, ownedOriginIds);
        const isOwnedOrigin = id && jobIdInSet(id, ownedOriginIds);
        if (!underOwnedOrigin && !isOwnedOrigin) {
          const decision = assertJobWriteAllowed({
            loginId,
            job: j,
            req,
            routeLabel,
            bearerMemberNo,
          });
          if (!decision.allowed) continue;
        }
      }
      deleteIds.add(id);
      targets.push(j);
    }
    if (!isAdminBearerRequest(req) && targets.length === 0 && !ultimateCleanup) {
      const mhUnderOpt = optionalOriginId
        ? list.filter(
            (row) =>
              row?.isMatchHistory === true &&
              sameJobId(row.matchOriginId, optionalOriginId),
          ).length
        : 0;
      if (optionalOriginId && mhUnderOpt === 0) {
        return res.json({
          ok: true,
          dryRun,
          listingReceiptNo: receiptRaw,
          listingReceiptKey: receiptNorm,
          ultimateCleanup: false,
          removed: 0,
          sample: [],
          note: 'origin already removed',
        });
      }
      console.warn('[purge-by-listing-receipt] denied', {
        authRev: PURGE_LISTING_RECEIPT_AUTH_REV,
        loginId,
        bearerMemberNo: bearerMemberNo || '(none)',
        receiptNorm,
        receiptRaw,
        optionalOriginId: optionalOriginId || '(none)',
        seedOriginIds: [...seedOriginIds],
        ownedOriginIds: [...ownedOriginIds],
        seedOriginCount: seedOriginIds.size,
        ownedOriginCount: ownedOriginIds.size,
        listSize: list.length,
        mhUnderOptionalOrigin: mhUnderOpt,
        ultimateCleanup: false,
      });
      return res.status(403).json({ message: '해당 접수번호를 삭제할 권한이 없습니다.' });
    }
    if (!dryRun) {
      for (const row of targets) {
        await deleteJobFromPostgres(String(row.id));
      }
    }
    res.json({
      ok: true,
      dryRun,
      listingReceiptNo: receiptRaw,
      listingReceiptKey: receiptNorm,
      ultimateCleanup: ultimateCleanup === true,
      removed: targets.length,
      sample: targets.slice(0, 20).map((j) => ({
        id: j.id,
        isMatchHistory: j.isMatchHistory,
        matchOriginId: j.matchOriginId,
        status: j.status,
      })),
    });
  } catch (e) {
    console.error('[purge-by-listing-receipt]', e);
    res.status(500).json({ message: '접수번호 삭제에 실패했습니다.' });
  }
}

/**
 * POST /api/admin/jobs/purge-all-match-history
 * 매칭내역(MH) 행 전부 삭제 + 연결 원글 모집·매칭 상태 초기화 (ILKKUN_ADMIN_TOKEN).
 * body: { dryRun?: boolean }
 */
/**
 * POST /api/admin/jobs/purge-by-listing-receipt
 * 접수번호 기준 원글·연결 MH 완전 삭제 (PC 관리자 ILKKUN_ADMIN_TOKEN 전용).
 * body: { listingReceiptNo: string, dryRun?: boolean }
 */
router.post('/admin/jobs/purge-by-listing-receipt', requireAdminApi, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const receiptNorm = String(body.listingReceiptNo || '')
      .trim()
      .toUpperCase();
    if (!receiptNorm) {
      return res.status(400).json({ message: 'listingReceiptNo 가 필요합니다.' });
    }
    const dryRun = body.dryRun === true;
    const list = await readJobsFile();
    const seedOriginIds = new Set();
    for (const j of list) {
      if (!j || typeof j !== 'object') continue;
      if (String(j.listingReceiptNo || '').trim().toUpperCase() === receiptNorm) {
        seedOriginIds.add(String(j.id ?? '').trim());
      }
    }
    const targets = [];
    const deleteIds = new Set();
    for (const j of list) {
      if (!j || typeof j !== 'object') continue;
      const id = String(j.id ?? '').trim();
      const oid = String(j.matchOriginId || '').trim();
      const rc = String(j.listingReceiptNo || '').trim().toUpperCase();
      const hit =
        rc === receiptNorm ||
        (id && seedOriginIds.has(id)) ||
        (oid && seedOriginIds.has(oid));
      if (!hit || !id || deleteIds.has(id)) continue;
      deleteIds.add(id);
      targets.push(j);
    }
    if (!dryRun) {
      for (const row of targets) {
        await deleteJobFromPostgres(String(row.id));
      }
      for (const row of targets) {
        try {
          await invalidateJobsCache(row, 'CUD', { reason: 'admin.purge-by-listing-receipt' });
        } catch (cacheErr) {
          console.warn(
            '[admin purge-by-listing-receipt] cache invalidate failed',
            row?.id,
            cacheErr?.message || cacheErr,
          );
        }
      }
    }
    return res.json({
      ok: true,
      dryRun,
      listingReceiptNo: receiptNorm,
      removed: targets.length,
      sample: targets.slice(0, 20).map((j) => ({
        id: j.id,
        isMatchHistory: j.isMatchHistory,
        matchOriginId: j.matchOriginId,
        status: j.status,
        name: j.name,
      })),
    });
  } catch (e) {
    console.error('[admin purge-by-listing-receipt]', e);
    return res.status(500).json({ message: '접수번호 삭제에 실패했습니다.' });
  }
});

router.post('/admin/jobs/purge-all-match-history', requireAdminApi, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const dryRun = body.dryRun === true;
    const result = await purgeAllMatchHistory({
      dryRun,
      readJobsList: readJobsFile,
      deleteJob: deleteJobFile,
      upsertJob: upsertJobFile,
    });
    res.json({ ok: true, ...result });
  } catch (e) {
    console.error('[admin purge-all-match-history]', e);
    res.status(500).json({ message: '매칭내역 일괄 삭제에 실패했습니다.' });
  }
});

/**
 * POST /api/admin/jobs/purge-match-history-by-parties
 * 등록자·신청자로 특정 MH 만 삭제 (ILKKUN_ADMIN_TOKEN).
 * body: { ownerName?, ownerLogin?, applicantName?, applicantLogin?, dryRun?: boolean }
 */
router.post('/admin/jobs/purge-match-history-by-parties', requireAdminApi, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const dryRun = body.dryRun === true;
    const { purgeMatchHistoryByParties } = await import('./lib/purgeMatchHistoryByParties.mjs');
    const result = await purgeMatchHistoryByParties({
      ownerName: String(body.ownerName || '').trim(),
      ownerLogin: String(body.ownerLogin || '').trim(),
      applicantName: String(body.applicantName || '').trim(),
      applicantLogin: String(body.applicantLogin || '').trim(),
      dryRun,
      readJobsList: readJobsFile,
      deleteJob: deleteJobFile,
      upsertJob: upsertJobFile,
    });
    res.json({ ok: true, ...result });
  } catch (e) {
    console.error('[admin purge-match-history-by-parties]', e);
    const msg = String(e?.message || '');
    res.status(msg.includes('필요') ? 400 : 500).json({
      message: msg || '매칭내역 삭제에 실패했습니다.',
    });
  }
});

/** PC 관리자 — 구인·구직·일당·아르바이트 원글 상세 (ILKKUN_ADMIN_TOKEN) */
router.get('/admin/jobs/:id', requireAdminApi, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    const routeId = String(req.params.id || '').trim();
    let job = await readJobByIdFromPostgres(routeId);
    if (!job) {
      const parsed = parseAdminJobRouteId(routeId);
      for (const cand of [parsed.originId, parsed.mhId, ...parsed.allIds]) {
        if (!cand) continue;
        const row = await readJobByIdFromPostgres(cand);
        if (row) {
          job = row;
          break;
        }
      }
    }
    if (!job) {
      return res.status(404).json({ message: 'Not found', routeId });
    }
    if (job.isMatchHistory === true) {
      const originId = String(job.matchOriginId || '').trim();
      const origin = originId ? await readJobByIdFromPostgres(originId) : null;
      return res.json({
        origin: origin ? jobForPublicApiResponse(origin) : undefined,
        matchHistory: jobForPublicApiResponse(job),
      });
    }
    return res.json({ origin: jobForPublicApiResponse(job) });
  } catch (e) {
    console.error('[admin GET job]', e);
    res.status(500).json({ message: '공고 상세를 불러오지 못했습니다.' });
  }
});

/** PC 관리자 — jobs 원글·매칭내역 수정 (ILKKUN_ADMIN_TOKEN) */
router.patch('/admin/jobs/:id', requireAdminApi, async (req, res) => {
  try {
    const routeId = String(req.params.id || '').trim();
    let id = routeId;
    let job = await readJobByIdFromPostgres(routeId);
    if (!job) {
      const parsed = parseAdminJobRouteId(routeId);
      for (const cand of [parsed.originId, parsed.mhId, ...parsed.allIds]) {
        if (!cand) continue;
        const row = await readJobByIdFromPostgres(cand);
        if (row) {
          id = cand;
          job = row;
          break;
        }
      }
    }
    if (!job) {
      return res.status(404).json({ message: 'Not found', routeId });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const patch = { ...body };
    delete patch.id;
    delete patch.userId;
    delete patch.authorUserId;
    const merged = normalizeJob({
      ...job,
      ...patch,
      id: job.id,
      userId: job.userId || job.authorUserId,
    });
    const nextRow = { ...merged, updatedAt: nowIso() };
    await upsertJobToPostgres(nextRow, { oldMenuKey: jobToMenuKey(job) });
    res.json(jobForPublicApiResponse(nextRow));
  } catch (e) {
    console.error('[admin PATCH job]', e);
    res.status(500).json({ message: '저장에 실패했습니다.' });
  }
});

function resolveRecruitMenuCancelFn(sourcePage, mhProbe) {
  const sp = String(sourcePage || '').trim();
  if (
    sp === '심부름' ||
    sp === '심부룸' ||
    (mhProbe && isErrandCategoryRow(mhProbe))
  ) {
    return cancelErrandMatchInTransaction;
  }
  if (sp === '구직') return cancelGujikMatchInTransaction;
  if (sp === '일당') return cancelDailyMatchInTransaction;
  if (sp === '아르바이트') return cancelAlbaMatchInTransaction;
  return cancelGuinMatchInTransaction;
}

/** PC 관리자 — 매칭내역(MH) 취소 → 원글 구인중/대기중 복귀 (ILKKUN_ADMIN_TOKEN) */
router.post('/admin/jobs/:id/match-cancel', requireAdminApi, async (req, res) => {
  try {
    const routeId = String(req.params.id || '').trim();
    if (!routeId) return res.status(400).json({ message: 'id 가 필요합니다.' });
    const parsed = parseAdminJobRouteId(routeId);
    let mhId = String(parsed.mhId || '').trim();
    if (!mhId) {
      const probe = await readJobByIdFromPostgres(parsed.routeId);
      if (probe?.isMatchHistory === true) mhId = parsed.routeId;
    }
    if (!mhId) {
      return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.', routeId });
    }
    const mhProbe = await readJobByIdFromPostgres(mhId);
    if (!mhProbe || mhProbe.isMatchHistory !== true) {
      return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.', routeId, mhId });
    }
    const mhSt = String(mhProbe.status || '').trim();
    if (
      mhSt === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
      mhSt === RECRUIT_DB_STATUS.GUIN_CONFIRMED ||
      mhSt === '매칭완료' ||
      Boolean(String(mhProbe.matchCompletedAt || '').trim())
    ) {
      return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
    }
    const originId = String(parsed.originId || mhProbe.matchOriginId || '').trim();
    const sourcePage = String(mhProbe.matchSourcePage || mhProbe.page || '구인').trim();
    const cancelFn = resolveRecruitMenuCancelFn(sourcePage, mhProbe);
    const pool = getRemoteConfigPool();
    if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
    const storageFlags = await resolveJobsStorageFlags(jobsStorageDeps);
    const result = await cancelFn(pool, {
      matchHistoryId: mhId,
      originId,
      originPatch: normalizeJob({ id: originId, matchSourcePage: sourcePage }),
      readJobById: readJobByIdFromPostgres,
      storageFlags,
    });
    let originOut = result.origin;
    if (isGuinPostingOrigin(originOut)) {
      originOut = await applyGuinLifecycleAfterOriginUpsert(applyGuinLifecycleDeps, originOut);
    }
    const originPublic = jobForPublicApiResponse(originOut);
    try {
      await invalidateJobsCache(originOut, 'MATCH', { reason: 'admin.job.match-cancel' });
      await invalidateJobsCache(mhProbe, 'MATCH', { reason: 'admin.job.match-cancel.mh' });
    } catch (cacheErr) {
      console.warn('[admin match-cancel] cache invalidate failed', cacheErr?.message || cacheErr);
    }
    broadcastRecruitMhSync({
      matchHistoryId: String(result.matchHistoryId || mhId),
      matchHistory: jobForPublicApiResponse(mhProbe),
      origin: originPublic,
      cancelled: true,
      matchHistoryIdsToRemove: [String(result.matchHistoryId || mhId)],
      reason: 'admin.job.match-cancel',
    });
    res.json({
      ok: true,
      origin: originPublic,
      matchHistoryId: result.matchHistoryId || mhId,
      cancelled: true,
    });
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (msg === 'ORIGIN_NOT_FOUND' || msg === 'MATCH_HISTORY_NOT_FOUND') {
      return res.status(404).json({ message: 'Not found' });
    }
    if (msg === 'MATCH_ALREADY_FINALIZED') {
      return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
    }
    console.error('[admin match-cancel]', e);
    res.status(500).json({ message: '매칭 취소에 실패했습니다.' });
  }
});

/** PC 관리자 — jobs 원글·매칭내역 삭제 (ILKKUN_ADMIN_TOKEN) */
router.delete('/admin/jobs/:id', requireAdminApi, async (req, res) => {
  try {
    const routeId = String(req.params.id || '').trim();
    if (!routeId) return res.status(400).json({ message: 'id 가 필요합니다.' });
    const parsed = parseAdminJobRouteId(routeId);
    const attempt = new Set(parsed.allIds.filter(Boolean));
    if (parsed.originId) attempt.add(parsed.originId);
    if (parsed.mhId) attempt.add(parsed.mhId);

    try {
      for (const extra of await resolveAdminJobDeleteIdsAsync(
        readMatchHistoryIdsByOriginFromPostgres,
        routeId,
      )) {
        attempt.add(extra);
      }
    } catch (listErr) {
      console.warn('[admin DELETE job] resolve ids from DB failed', listErr);
    }

    let removed = 0;
    const touched = [];
    /** 삭제 전 행 — SSE 에 jobId·originId·menuKey 를 실어 모바일 구인 목록 즉시 제거 */
    const deletedRows = [];
    const deletedRowIds = new Set();
    for (const id of attempt) {
      const rowBefore =
        (await readJobByIdFromPostgres(id, { includeDeleted: false })) ||
        (await readJobByIdFromPostgres(id, { includeDeleted: true }));
      let n = await softDeleteJobFromPostgres(id);
      if (n <= 0) {
        const row = rowBefore || (await readJobByIdFromPostgres(id, { includeDeleted: true }));
        if (row) {
          const alreadyDeleted =
            row.isDeleted === true ||
            String(row.isDeleted || '').toLowerCase() === 'true';
          if (alreadyDeleted) {
            n = 1;
          } else {
            await deleteJobFromPostgres(id);
            n = 1;
          }
        }
      }
      if (n > 0) {
        removed += n;
        touched.push(id);
        if (rowBefore) {
          const rid = String(rowBefore.id ?? '').trim();
          if (rid && !deletedRowIds.has(rid)) {
            deletedRowIds.add(rid);
            deletedRows.push(rowBefore);
          }
        }
      }
      const receipt = String(
        rowBefore?.listingReceiptNo ||
          rowBefore?.listing_receipt_no ||
          '',
      )
        .trim()
        .toUpperCase();
      if (receipt) {
        try {
          const byReceipt = await softDeleteJobsByListingReceipt(receipt);
          if (byReceipt > 0) removed += byReceipt;
        } catch (receiptErr) {
          console.warn('[admin DELETE job] receipt cascade soft-delete failed', {
            id,
            receipt,
            error: receiptErr?.message || receiptErr,
          });
        }
      }
    }

    if (removed === 0) {
      return res.status(404).json({
        message: 'Not found',
        routeId,
        attempt: [...attempt],
      });
    }

    for (const row of deletedRows) {
      try {
        await invalidateJobsCache(row, 'CUD', { reason: 'admin.job.delete' });
      } catch (cacheErr) {
        console.warn(
          '[admin DELETE job] cache invalidate failed',
          row?.id,
          cacheErr?.message || cacheErr,
        );
      }
      if (row?.isMatchHistory === true) {
        broadcastRecruitMhSync({
          matchHistoryId: String(row.id || ''),
          cancelled: true,
          matchHistoryIdsToRemove: [String(row.id || '').trim()].filter(Boolean),
          reason: 'admin.job.delete',
        });
      }
    }
    
    try {
      void invalidateAllJobsListCacheScopes();
    } catch {
      /* ignore */
    }

    res.json({ ok: true, removed, ids: touched, routeId });
  } catch (e) {
    console.error('[admin DELETE job]', e);
    res.status(500).json({ message: '삭제에 실패했습니다.' });
  }
});

/**
 * 관리자: 레거시 구인 글 일괄 정리
 * POST /api/admin/jobs/purge-legacy-recruit
 * body:
 *  - dryRun?: boolean (기본 false)
 *  - before?: ISO date string (해당 시각 이전만)
 *  - onlyMissingOwner?: boolean (기본 true)
 *  - includeErrand?: boolean (기본 false)
 */
router.post('/admin/jobs/purge-legacy-recruit', requireAdminApi, async (req, res) => {
  try {
    const dryRun = req.body?.dryRun === true;
    const onlyMissingOwner = req.body?.onlyMissingOwner !== false;
    const includeErrand = req.body?.includeErrand === true;
    const beforeRaw = String(req.body?.before || '').trim();
    const beforeMs = beforeRaw ? new Date(beforeRaw).getTime() : NaN;
    if (beforeRaw && !Number.isFinite(beforeMs)) {
      return res.status(400).json({ message: 'before 는 ISO 날짜 문자열이어야 합니다.' });
    }

    const list = await readJobsFile();
    const targets = list.filter((j) => {
      if (!j || typeof j !== 'object') return false;
      if (String(j.type || 'posting') !== 'posting') return false;
      if (!includeErrand && isErrandCategoryRow(j)) return false;
      if (onlyMissingOwner && !isLegacyOwnerMissingJob(j)) return false;
      if (Number.isFinite(beforeMs)) {
        const createdMs = new Date(String(j.createdAt || j.date || '')).getTime();
        if (!Number.isFinite(createdMs) || createdMs >= beforeMs) return false;
      }
      return true;
    });

    let removed = 0;
    if (!dryRun && targets.length > 0) {
      for (const t of targets) {
        const tid = String(t.id ?? '').trim();
        if (!tid) continue;
        let n = await softDeleteJobFromPostgres(tid);
        if (n <= 0) {
          const row = await readJobByIdFromPostgres(tid, { includeDeleted: true });
          if (row) {
            const alreadyDeleted =
              row.isDeleted === true ||
              String(row.isDeleted || '').toLowerCase() === 'true';
            if (alreadyDeleted) {
              n = 1;
            } else {
              await deleteJobFromPostgres(tid);
              n = 1;
            }
          }
        }
        if (n > 0) removed += 1;
      }
    }
    return res.json({
      ok: true,
      dryRun,
      totalBefore: list.length,
      candidateCount: targets.length,
      removed,
      sample: targets.slice(0, 10).map((j) => ({
        id: j.id,
        category: j.category,
        userId: j.userId ?? null,
        authorUserId: j.authorUserId ?? null,
        createdAt: j.createdAt ?? null,
      })),
    });
  } catch (e) {
    console.error('[admin purge legacy recruit]', e);
    res.status(500).json({ message: '레거시 구인 글 정리에 실패했습니다.' });
  }
});

const purgeMobileDataDeps = {
  collectMobileDataCounts: () => collectMobileDataCounts({
    readJobsFile,
    readCommunityPostsStore,
    readTradeChatStore,
    readSplitBannerFile,
    readPageBannersMap,
    summarizePageBannerMap: (pages) => summarizePageBannerMap(pages, PAGE_BANNER_SLOT_KEYS),
    registrationApi,
    MOBILE_BANNERS_TOP_FILE,
    MOBILE_BANNERS_BOTTOM_FILE,
  }),
  writeJobsFile,
  writeCommunityPostsStore,
  writeTradeChatStore,
  writeTopBannersFile,
  writeBottomBannersFile,
  writePageBannersMap,
  PAGE_BANNER_SLOT_KEYS,
  registrationApi,
};

router.post('/admin/data/purge-mobile-all', requireAdminApi, async (req, res) => {
  try {
    const dryRun = req.body?.dryRun !== false;
    const includeRegistrations = req.body?.includeRegistrations !== false;
    const report = await purgeAllMobileData(purgeMobileDataDeps, { dryRun, includeRegistrations });
    res.json({ ok: true, ...report });
  } catch (e) {
    console.error('[admin purge mobile all]', e);
    res.status(500).json({ message: '모바일 데이터 전체 정리에 실패했습니다.' });
  }
});
  const recruitMenuMatchDeps = {
    registrationApi,
    readJobsFile,
    readJobByIdFromPostgres,
    upsertJobToPostgres,
    normalizeJob,
    normalizeLoginId,
    jobOwnerCandidates,
    assertJobWriteAllowed,
    isErrandNegotiationParticipant,
    invalidateJobsCache,
    broadcastRecruitMhSync,
    jobForPublicApiResponse,
    getRemoteConfigPool,
    resolveJobsStorageFlags,
    useMobileJobsIsolationStorage,
    useMobileJobsByMenuStorage,
    useLegacyJobsTableStorage,
    isJobsListNarrowReadEnabled,
    readJobsListNarrow,
    jobsStorageDeps,
    jobFromPgRow,
    nowIso,
    applyGuinLifecycleDepsExtra: applyGuinLifecycleDeps,
  };

  const recruitMenuMatchRouters = {
    guin: createGuinMatchRouter(recruitMenuMatchDeps),
    gujik: createGujikMatchRouter(recruitMenuMatchDeps),
    daily: createDailyMatchRouter(recruitMenuMatchDeps),
    alba: createAlbaMatchRouter(recruitMenuMatchDeps),
  };

  const crudHandlers = {
    handlePublicJobsListRoute,
    handlePostJobsCreate,
    handlePostJobsCreateRecruit: (req, res) =>
      handlePostJobsCreate(req, res, {
        forceRecruitListing: true,
        routeLabel: 'POST /api/guin/sync-listing-recruit',
        menuKey: 'guin',
      }),
    getJobByIdHandler,
    patchJobHandler: patchJobByIdHandler,
    deleteJobHandler: deleteJobByIdHandler,
    patchJobUserHandler,
    purgeMyRecruitMatchesHandler,
    purgeByListingReceiptHandler,
    recruitMenuMatchRouters,
  };

  return { router, crudHandlers };
}
