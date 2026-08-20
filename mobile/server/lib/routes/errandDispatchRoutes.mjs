import express from 'express';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { isAdminBearerRequest } from '../auth.mjs';
import {
  upsertDriverLocation,
  errandDispatchSchemaReady,
  readDriverLocationRow,
} from '../errand/errandDriverLocationDb.mjs';
import { maybeRerouteActiveTrip } from '../errand/errandLiveReroute.mjs';
import {
  errandDispatchAcceptancesReady,
  listErrandDispatchInboxListingIds,
  listNearbyUnmatchedErrandOrigins,
} from '../errand/errandDispatchDb.mjs';
import {
  runErrandDispatchEngine,
  getErrandDispatchResult,
  acceptErrandDispatchOptimistic,
  parseErrandListingGeo,
} from '../errand/errandDispatchEngine.mjs';
import {
  proposeErrandPrice,
  confirmErrandMatch,
  errandProposalsSchemaReady,
} from '../errand/errandMatchFlow.mjs';
import {
  defaultErrandAiDispatchConfigPayload,
  getErrandAiDispatchConfigResolved,
  saveErrandAiDispatchConfig,
} from '../errand/errandAiDispatchConfigUtils.mjs';
import {
  ERRAND_DISPATCH_RADIUS_DEP_M,
  ERRAND_DRIVER_LOCATION_MAX_AGE_MS,
  ERRAND_DRIVER_LOCATION_MIN_INTERVAL_MS,
  ERRAND_REDISPATCH_THROTTLE_MS,
} from '../errand/errandDispatchConstants.mjs';
import {
  tryAcquireRedispatchSlot,
  tryAcquireDriverLocationSlot,
} from '../errand/errandRedispatchThrottle.mjs';
import {
  ERRAND_AI_ONLINE_WARMUP_MS,
  noteDriverOnlineState,
  scheduleWarmupThenRedispatch,
} from '../errand/errandDriverOnlineWarmup.mjs';
import {
  errandDispatchOffersReady,
  listActiveOffersForDriver,
  rejectOfferForDriver,
  fetchErrandListingJob,
} from '../errand/errandDispatchOfferDb.mjs';
import {
  advanceErrandDispatchOfferWave,
  buildActiveOfferPayload,
} from '../errand/errandDispatchOfferWave.mjs';
import { getMemberPushTokenStore } from '../fcmPush.mjs';

const REDISPATCH_MAX_LISTINGS = 5;

/**
 * 늦은 기사 GPS 갱신 후 근처 미매칭 원글 재배차 (fire-and-forget).
 *
 * `force` — 기사가 **새로 온라인**(10초 워밍업) 이거나 클라이언트가 강제 요청한 경우.
 * 이때는 listing 20초 스로틀을 건너뛴다. 등록 직후(등록 시점 엔진 실행) 곧바로 AI 를 ON 하면
 * 그 슬롯이 아직 점유돼 있어 워밍업 재배차가 통째로 스킵되고, 「10초 후 배차」가
 * 다음 하트비트(수십 초 뒤)까지 오지 않았다.
 * @param {{ lat: number, lng: number, radiusM?: number }} pos
 * @param {{ force?: boolean, trigger?: string }} [opts]
 */
function scheduleNearbyRedispatch(pos, opts = {}) {
  const force = opts.force === true;
  const trigger = String(opts.trigger || 'driver_location');
  const lat = Number(pos.lat);
  const lng = Number(pos.lng);
  const radiusM =
    Number.isFinite(Number(pos.radiusM)) && Number(pos.radiusM) > 0
      ? Number(pos.radiusM)
      : ERRAND_DISPATCH_RADIUS_DEP_M;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  void (async () => {
    try {
      if (!(await errandDispatchSchemaReady())) return;
      const nearby = await listNearbyUnmatchedErrandOrigins({
        lat,
        lng,
        radiusM,
        limit: REDISPATCH_MAX_LISTINGS,
      });
      console.info('[errand-redispatch] nearby unmatched listings', {
        lat,
        lng,
        radiusM,
        trigger,
        force,
        count: nearby.length,
        listingIds: nearby.map((j) => String(j?.id || '').trim()).filter(Boolean),
      });
      if (!nearby.length) {
        console.warn(
          '[errand-redispatch] no unmatched errands in radius — AI offer/FCM will not fire',
          { lat, lng, radiusM },
        );
        return;
      }
      for (const job of nearby) {
        const listingId = String(job?.id || '').trim();
        if (!listingId) continue;
        if (!force) {
          const allowed = await tryAcquireRedispatchSlot(listingId, ERRAND_REDISPATCH_THROTTLE_MS);
          if (!allowed) continue;
        }
        void runErrandDispatchEngine(job)
          .then((result) => {
            if (result?.skipped) {
              console.log('[ErrandDispatchEngine] skipped', {
                id: listingId,
                reason: result.reason,
                trigger,
              });
            } else if (result?.ok) {
              console.log('[ErrandDispatchEngine] triggered', {
                id: listingId,
                runId: result.runId,
                candidateCount: result.candidateCount,
                trigger,
              });
            } else {
              console.warn('[ErrandDispatchEngine] failed', {
                id: listingId,
                error: result?.error || result?.reason,
                trigger,
              });
            }
          })
          .catch((err) => {
            console.error('[ErrandDispatchEngine] failed', {
              id: listingId,
              trigger,
              error: err instanceof Error ? err.message : String(err),
            });
          });
      }
    } catch (e) {
      console.warn(
        '[ErrandDispatchEngine] nearby redispatch skipped',
        e instanceof Error ? e.message : e,
      );
    }
  })();
}

/**
 * @param {Record<string, unknown> | null} snapshot
 * @param {string} loginId
 * @param {boolean} isAdmin
 */
function canViewDispatchSnapshot(snapshot, loginId, isAdmin) {
  if (isAdmin) return true;
  const login = String(loginId || '').trim().toLowerCase();
  if (!login || !snapshot) return false;
  const accepted = String(snapshot.run?.accepted_driver_login_id || '').toLowerCase();
  if (accepted && accepted === login) return true;
  const cands = Array.isArray(snapshot.candidates) ? snapshot.candidates : [];
  if (cands.some((c) => String(c.driver_login_id || '').toLowerCase() === login)) return true;
  return false;
}

/**
 * errandDispatch 도메인 — menuRegistry.mjs `routerKey: errandDispatch`
 */
export function createErrandDispatchRouter(deps) {
  const {
    registrationApi,
    requireAdminApi,
    isRemoteConfigPostgres,
    getRemoteConfigPool,
    assertDbOnlyMode,
  } = deps;
  const router = express.Router();

  const aiDispatchConfigReadDeps = { isRemoteConfigPostgres, getRemoteConfigPool };
  const aiDispatchConfigWriteDeps = { getRemoteConfigPool, assertDbOnlyMode };

  router.get('/errand/ai-dispatch-config', async (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      return res.json(await getErrandAiDispatchConfigResolved(aiDispatchConfigReadDeps));
    } catch (e) {
      console.error('[GET /api/errand/ai-dispatch-config]', e);
      return res.json(defaultErrandAiDispatchConfigPayload());
    }
  });

  router.put('/errand/ai-dispatch-config', requireAdminApi, (req, res) =>
    saveErrandAiDispatchConfig(aiDispatchConfigWriteDeps, req, res),
  );
  router.post('/errand/ai-dispatch-config', requireAdminApi, (req, res) =>
    saveErrandAiDispatchConfig(aiDispatchConfigWriteDeps, req, res),
  );

  router.get('/errand/dispatch/health', async (_req, res) => {
    const ready = await errandDispatchSchemaReady();
    const acceptancesReady = await errandDispatchAcceptancesReady();
    const proposalsReady = await errandProposalsSchemaReady();
    const offerWaveReady = await errandDispatchOffersReady();
    res.json({
      ok: true,
      domain: 'errandDispatch',
      postgisReady: ready,
      acceptancesReady,
      proposalsReady,
      offerWaveReady,
      osrmBase: String(process.env.OSRM_BASE_URL || 'https://router.project-osrm.org'),
    });
  });

  /**
   * 기사 자체 진단 — 「AI 를 켰는데 배차가 안 온다」의 이유를 서버가 한 줄로 알려준다.
   *
   * 계산은 전부 여기(DB)에서 하고 모바일은 문구만 보여준다. 배차 조건이 안 맞는 흔한
   * 이유(위치 없음·오프라인·오래된 GPS·반경 내 심부름 없음·본인 등록글뿐)를 구분한다.
   */
  router.get(
    '/errand/dispatch/self-check',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      res.setHeader('Cache-Control', 'no-store');

      const me = String(loginId).trim().toLowerCase();
      const reply = (reason, message, extra = {}) =>
        res.json({ ok: true, reason, message, ...extra });

      if (!(await errandDispatchSchemaReady())) {
        return reply('schema_not_ready', '서버 배차 준비 안 됨');
      }

      const cfg = await getErrandAiDispatchConfigResolved(aiDispatchConfigReadDeps);
      if (cfg?.config?.enabled === false) {
        return reply('ai_disabled', '관리자가 AI 자동배차 중지');
      }
      const radiusKm = Number(cfg?.config?.radiusKm);
      const radiusM =
        Number.isFinite(radiusKm) && radiusKm > 0
          ? Math.round(radiusKm * 1000)
          : ERRAND_DISPATCH_RADIUS_DEP_M;

      const row = await readDriverLocationRow(me);
      if (!row) {
        return reply('no_location', '위치 없음 — AI 를 다시 ON 해 주세요', { radiusM });
      }
      if (row.is_online !== true) {
        return reply('offline', '오프라인 — AI 를 다시 ON 해 주세요', { radiusM });
      }
      const ageMs = Number(row.age_ms) || 0;
      if (ageMs > ERRAND_DRIVER_LOCATION_MAX_AGE_MS) {
        return reply('stale_location', '위치가 오래됨 — 위치 서비스 확인', { radiusM, ageMs });
      }

      const offer = await buildActiveOfferPayload(me).catch(() => null);
      if (offer?.offer) {
        return reply('offer_active', '배차 제안 도착', { radiusM });
      }

      const nearby = await listNearbyUnmatchedErrandOrigins({
        lat: Number(row.lat),
        lng: Number(row.lng),
        radiusM,
        limit: REDISPATCH_MAX_LISTINGS,
      });
      const radiusKmLabel = Math.round((radiusM / 1000) * 10) / 10;
      if (!nearby.length) {
        return reply('no_nearby', `반경 ${radiusKmLabel}km 내 심부름 없음`, {
          radiusM,
          nearbyCount: 0,
        });
      }
      /** 엔진 exclude 와 동일한 등록자 판정(parseErrandListingGeo) */
      const mine = nearby.filter(
        (job) => parseErrandListingGeo(job).posterLoginId === me,
      );
      if (mine.length === nearby.length) {
        return reply('only_my_listings', '내가 등록한 심부름만 있음 — 본인 글 배차 제외', {
          radiusM,
          nearbyCount: nearby.length,
          myCount: mine.length,
        });
      }

      if (ageMs < ERRAND_AI_ONLINE_WARMUP_MS) {
        return reply('warming', '배차 준비 중', {
          radiusM,
          nearbyCount: nearby.length,
        });
      }
      return reply('waiting', `근처 심부름 ${nearby.length}건 — 배차 대기`, {
        radiusM,
        nearbyCount: nearby.length,
        myCount: mine.length,
      });
    }),
  );

  /**
   * 내 활성 AI 제안 — 파라미터 라우트보다 먼저 등록.
   */
  router.get(
    '/errand/dispatch/offer/active',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      res.setHeader('Cache-Control', 'no-store');
      try {
        const payload = await buildActiveOfferPayload(loginId);
        return res.json(payload);
      } catch (e) {
        console.warn('[GET /api/errand/dispatch/offer/active]', e instanceof Error ? e.message : e);
        return res.json({ ok: true, offer: null, listing: null });
      }
    }),
  );

  router.post(
    '/errand/dispatch/offer/reject',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const listingId = String(body.listingId || body.errandListingId || '').trim();
      const offerId = body.offerId;

      try {
        const result = await rejectOfferForDriver({
          driverLoginId: loginId,
          listingId,
          offerId,
        });
        if (!result.ok) {
          return res.status(result.status || 400).json({ ok: false, message: result.message });
        }
        void advanceErrandDispatchOfferWave({
          listingId: result.listingId,
          runId: result.runId,
        }).catch((e) => {
          console.warn(
            '[offer/reject] advance wave',
            e instanceof Error ? e.message : e,
          );
        });
        return res.json({ ok: true, listingId: result.listingId, offer: result.offer });
      } catch (e) {
        console.error('[POST /api/errand/dispatch/offer/reject]', e);
        return res.status(500).json({ message: '제안 거절에 실패했습니다.' });
      }
    }),
  );

  router.get(
    '/errand/dispatch/inbox',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      res.setHeader('Cache-Control', 'no-store');
      try {
        const [listingIds, offers] = await Promise.all([
          listErrandDispatchInboxListingIds(loginId),
          listActiveOffersForDriver(loginId),
        ]);
        return res.json({
          ok: true,
          listingIds,
          offers: offers.map((o) => ({
            id: o.id,
            listingId: o.errand_listing_id,
            runId: o.run_id,
            wave: o.wave,
            score: o.score,
            expiresAt: o.expires_at,
            offeredAt: o.offered_at,
          })),
        });
      } catch (e) {
        console.warn('[GET /api/errand/dispatch/inbox]', e instanceof Error ? e.message : e);
        return res.json({ ok: true, listingIds: [], offers: [] });
      }
    }),
  );

  /**
   * nginx `^~ /api/errand` → Node. `/api/driver/*` 는 Spring 으로 가서 404 남.
   * 경로: POST /api/errand/driver/location
   */
  router.post(
    '/errand/driver/location',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      try {
        /**
         * 위치 geom 은 ST_DWithin(출발지↔기사) 에 항상 최신이어야 한다.
         * 예전엔 GPS POST 전체를 15초 스로틀해 upsert 자체가 건너뛰어져
         * 반경 3km 안인데도 배차가 안 되는 경우가 있었다.
         * 스로틀은 근처 재배차 스케줄에만 적용한다.
         */
        const row = await upsertDriverLocation({
          driverLoginId: loginId,
          lat: body.lat,
          lng: body.lng,
          isOnline: body.isOnline,
          headingDeg: body.headingDeg,
          speedMps: body.speedMps,
          accuracyM: body.accuracyM,
          deviceId: body.deviceId,
          appVersion: body.appVersion,
        });
        const isOnline = body.isOnline !== false;
        const onlineGate = noteDriverOnlineState(loginId, isOnline);
        const forceRedispatch = body.forceRedispatch === true || body.force === true;
        const cfg = isOnline
          ? await getErrandAiDispatchConfigResolved(aiDispatchConfigReadDeps)
          : null;
        const radiusKm = Number(cfg?.config?.radiusKm);
        const radiusM =
          Number.isFinite(radiusKm) && radiusKm > 0
            ? Math.round(radiusKm * 1000)
            : ERRAND_DISPATCH_RADIUS_DEP_M;
        const pos = { lat: body.lat, lng: body.lng, radiusM };

        /**
         * 규칙(서버):
         * - 첫 online → 10초 워밍업 후 재배차
         * - 이후 하트비트 → 스로틀된 재배차
         * 모바일은 위치·ON/OFF 만 보고한다.
         */
        let scheduled = false;
        if (isOnline) {
          if (onlineGate.newlyOnline || !onlineGate.warmed) {
            scheduleWarmupThenRedispatch(loginId, pos, scheduleNearbyRedispatch);
            scheduled = true;
          } else if (
            forceRedispatch ||
            tryAcquireDriverLocationSlot(loginId, ERRAND_DRIVER_LOCATION_MIN_INTERVAL_MS)
          ) {
            scheduleNearbyRedispatch(pos, {
              force: forceRedispatch,
              trigger: forceRedispatch ? 'driver_force' : 'driver_heartbeat',
            });
            scheduled = true;
          }
        }

        let fcmTokenCount = 0;
        try {
          const store = getMemberPushTokenStore();
          if (store?.listTokensForLoginIds) {
            const tokens = await store.listTokensForLoginIds([loginId]);
            fcmTokenCount = Array.isArray(tokens) ? tokens.length : 0;
          }
        } catch {
          fcmTokenCount = 0;
        }
        const aiEnabled = !isOnline ? false : cfg?.config?.enabled !== false;

        void maybeRerouteActiveTrip({
          driverLoginId: loginId,
          lat: body.lat,
          lng: body.lng,
        });

        res.json({
          ok: true,
          location: row,
          warmupMs: onlineGate.newlyOnline || !onlineGate.warmed ? 10_000 : 0,
          throttled: isOnline && !scheduled && onlineGate.warmed,
          forceRedispatch,
          /** 클라 디버그 — DB is_online + AI 설정 + FCM 토큰 보유 */
          aiEligible: isOnline && aiEnabled && !!row?.is_online,
          aiEnabled,
          fcmTokenCount,
          radiusM: isOnline ? radiusM : 0,
        });
        if (isOnline) {
          console.log('[errand-driver-location] upsert', {
            loginId,
            lat: Number(body.lat),
            lng: Number(body.lng),
            isOnline: row?.is_online === true,
            updatedAt: row?.updated_at,
            scheduled,
            forceRedispatch,
            aiEnabled,
            fcmTokenCount,
            radiusM,
            warmupMs: onlineGate.newlyOnline || !onlineGate.warmed ? 10_000 : 0,
          });
          if (fcmTokenCount === 0) {
            console.warn(
              '[errand-driver-location] driver has no FCM token — offer SSE may work but push will noTokens',
              { loginId },
            );
          }
          if (aiEnabled === false) {
            console.warn('[errand-driver-location] AI dispatch disabled by admin config', {
              loginId,
            });
          }
        } else {
          console.info('[errand-driver-location] offline', {
            loginId,
            lat: Number(body.lat),
            lng: Number(body.lng),
            updatedAt: row?.updated_at,
            fcmTokenCount,
          });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/required|out of range/i.test(msg)) return res.status(400).json({ message: msg });
        console.error('[POST /api/errand/driver/location]', e);
        return res.status(500).json({ message: '위치 저장에 실패했습니다.' });
      }
    }),
  );

  router.get(
    '/errand/dispatch/:listingId',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const listingId = String(req.params.listingId || '').trim();
      const snapshot = await getErrandDispatchResult(listingId);
      if (!snapshot) return res.status(404).json({ message: '배차 결과가 없습니다.' });

      const admin = isAdminBearerRequest(req);
      let allowed = canViewDispatchSnapshot(snapshot, loginId, admin);
      if (!allowed) {
        const listing = await fetchErrandListingJob(listingId);
        const poster = parseErrandListingGeo(listing || {}).posterLoginId;
        if (poster && poster === String(loginId).toLowerCase()) allowed = true;
      }
      if (!allowed) {
        return res.status(403).json({ message: '배차 결과를 볼 권한이 없습니다.' });
      }

      res.json({
        ok: true,
        listingId: snapshot.run.errand_listing_id,
        run: {
          id: snapshot.run.id,
          status: snapshot.run.status,
          candidateCount: snapshot.run.candidate_count,
          startedAt: snapshot.run.started_at,
          completedAt: snapshot.run.completed_at,
          errorMessage: snapshot.run.error_message || null,
          acceptedDriverLoginId: snapshot.run.accepted_driver_login_id || null,
          acceptedAt: snapshot.run.accepted_at || null,
        },
        candidates: snapshot.candidates,
      });
    }),
  );

  router.post(
    '/errand/dispatch/accept',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const listingId = String(req.body?.listingId || req.body?.errandListingId || '').trim();
      if (!listingId) return res.status(400).json({ message: 'listingId 가 필요합니다.' });

      try {
        const result = await acceptErrandDispatchOptimistic({
          listingId,
          driverLoginId: loginId,
        });
        if (!result.ok) {
          return res.status(result.status || 409).json({
            ok: false,
            message: result.message,
            acceptedBy: result.acceptedBy ?? undefined,
          });
        }
        res.json({
          ok: true,
          listingId,
          acceptance: result.acceptance,
          runId: result.runId,
        });
      } catch (e) {
        console.error('[POST /api/errand/dispatch/accept]', e);
        return res.status(500).json({ message: '배차 수락에 실패했습니다.' });
      }
    }),
  );

  router.post(
    '/errand/propose',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const listingId = String(body.listingId || body.errandListingId || '').trim();
      const price = body.price ?? body.priceKrw ?? body.amount;

      try {
        const result = await proposeErrandPrice({
          driverLoginId: loginId,
          listingId,
          price,
        });
        if (!result.ok) {
          return res.status(result.status || 400).json({
            ok: false,
            message: result.message,
            matchedDriverLoginId: result.matchedDriverLoginId ?? undefined,
          });
        }
        res.json(result);
      } catch (e) {
        console.error('[POST /api/errand/propose]', e);
        return res.status(500).json({ message: '금액 제시에 실패했습니다.' });
      }
    }),
  );

  router.post(
    '/errand/match/confirm',
    wrapAsyncRoute(async (req, res) => {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const listingId = String(body.listingId || body.errandListingId || '').trim();
      const driverId = String(body.driverId || body.driverLoginId || '').trim();
      const finalPrice = body.finalPrice ?? body.price ?? body.priceKrw;

      if (!listingId) return res.status(400).json({ message: 'listingId 가 필요합니다.' });
      if (!driverId) return res.status(400).json({ message: 'driverId 가 필요합니다.' });

      try {
        const result = await confirmErrandMatch({
          posterLoginId: loginId,
          listingId,
          driverId,
          finalPrice,
        });
        if (!result.ok) {
          return res.status(result.status || 409).json({
            ok: false,
            message: result.message,
            matchedDriverLoginId: result.matchedDriverLoginId ?? undefined,
          });
        }
        res.json(result);
      } catch (e) {
        console.error('[POST /api/errand/match/confirm]', e);
        return res.status(500).json({ message: '매칭 확정에 실패했습니다.' });
      }
    }),
  );

  return router;
}

export default createErrandDispatchRouter;
