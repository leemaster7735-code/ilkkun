/**
 * 구인 매칭 HTTP — /api/guin/matches (전용 코어)
 * 구인 전용 생명주기·1:1 채팅은 deps 훅으로만 주입한다.
 */
import express from 'express';
import { RECRUIT_LIVE_MATCH_ACTIVE_STATUSES } from '../recruitUiCanonical.mjs';
import {
  applicantMatchesRow,
  isRecruitMatchHistoryRow,
} from '../recruitApplicantMatchPurge.mjs';
import { assertRecruitMenuRow } from '../match/recruitMenuAssert.mjs';
import { readUserMatchHistoryFromPostgres } from '../match/readUserMatchHistoryFromPostgres.mjs';
import { enrichRecruitMatchHistoriesFromOrigins } from '../match/enrichRecruitMhFromOrigin.mjs';
import {
  ensureOriginOwnerFields,
  pickOriginOwnerLoginIdForMhStamp,
} from '../recruitOriginOwner.mjs';
import {
  recruitMhPairRowIds,
  recruitMhPairBaseId,
  recruitMhOwnerRowId,
  ensureRecruitMhViewerFieldsForLogin,
} from '../match/recruitMhViewerRows.mjs';
import { broadcastJobsListRefresh } from '../jobsEventsSse.mjs';
import {
  assertMatchFeePaid,
  consumeFeeCharge,
  refundMatchFeeForApplicantCancel,
} from '../fee/feeChargeService.mjs';
import { isRemoteConfigPostgres } from '../dbUtils.mjs';
import { GUIN_MENU_SPEC } from '../match/recruitMenuSpecs.mjs';
import { confirmGuinMatchInTransaction } from './guinMatchConfirmPg.mjs';
import { cancelGuinMatchInTransaction } from './guinMatchCancelPg.mjs';
import { finalizeGuinMatchInTransaction } from './guinMatchFinalizePg.mjs';
import { getGuinJobById, getGuinMatchById } from './guinDbOps.mjs';
import {
  notifyGuinMatchCancelledAsync,
  notifyGuinMatchRequestedAsync,
} from './guinMatchPush.mjs';

export function createGuinMatchHttp(deps) {
  const menuSpec = GUIN_MENU_SPEC;
  const pgOps = {
    confirmInTransaction: confirmGuinMatchInTransaction,
    cancelInTransaction: cancelGuinMatchInTransaction,
    finalizeInTransaction: finalizeGuinMatchInTransaction,
  };
  const {
    registrationApi,
    readJobsFile,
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
    isJobsListNarrowReadEnabled,
    readJobsListNarrow,
    jobsStorageDeps,
    jobFromPgRow,
    nowIso,
    isGuinPostingOrigin: isGuinPostingOriginFn = () => false,
    applyGuinLifecycleAfterOriginUpsert: applyGuinLifecycleFn = async (_deps, originOut) => originOut,
    ensureMatchTradeChat = null,
    closeMatchTradeChat = null,
    assertMatchFinalizeOwner = null,
  } = deps;

  async function readMenuRowById(id) {
    const sid = String(id || '').trim();
    if (!sid) return null;
    return (await getGuinMatchById(sid)) || (await getGuinJobById(sid));
  }

  const applyGuinLifecycleDeps = {
    isGuinPostingOrigin: isGuinPostingOriginFn,
    nowIso,
    invalidateJobsCache,
    ...(deps.applyGuinLifecycleDepsExtra || {}),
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

  async function storageFlags() {
    return resolveJobsStorageFlags(jobsStorageDeps);
  }

  async function maybeApplyGuinLifecycle(originOut) {
    if (!menuSpec.applyGuinLifecycle || !isGuinPostingOriginFn(originOut)) {
      return originOut;
    }
    return applyGuinLifecycleFn(applyGuinLifecycleDeps, originOut);
  }

  function parseRecruitAppointmentRequestMs(body) {
    const direct = Date.parse(String(body?.matchAppointmentAt || '').trim());
    if (Number.isFinite(direct)) return direct;
    const date = String(body?.matchAppointmentDate || '').trim();
    const amPm = String(body?.matchAppointmentAmPm || '').trim();
    const time = String(body?.matchAppointmentTime || '').trim();
    const dm = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const tm = time.match(/^(\d{1,2}):(\d{2})/);
    if (!dm || !tm) return NaN;
    let hour = Number(tm[1]);
    const minute = Number(tm[2]);
    if (amPm === '오후' && hour < 12) hour += 12;
    if (amPm === '오전' && hour === 12) hour = 0;
    const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), hour, minute, 0, 0);
    const ms = d.getTime();
    return Number.isFinite(ms) ? ms : NaN;
  }

  const router = express.Router();
  const routePrefix = `${menuSpec.apiPrefix}/matches`;

  router.get('/', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

      const pool = getRemoteConfigPool();
      if (!pool) return res.status(503).json({ message: 'DB Unavailable' });
      const uid = normalizeLoginId(String(loginId));
      let items = await readUserMatchHistoryFromPostgres(
        pool,
        uid,
        (row) => jobFromPgRow(row),
        {
          sourcePage: menuSpec.sourcePage,
          matchMenuKey: menuSpec.matchMenuKey,
          originMenuKey: menuSpec.menuKey,
        },
      );
      items = await enrichRecruitMatchHistoriesFromOrigins(
        (id) => getGuinJobById(id),
        items,
      );
      items = items.map((row) => ensureRecruitMhViewerFieldsForLogin(row, uid));
      res.json(items);
    } catch (e) {
      console.error(`[${menuSpec.logTag} get-matches]`, e);
      res.status(500).json({ message: '매칭내역 조회 실패' });
    }
  });

  async function postMatchConfirmHandler(req, res) {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      /** 구직매칭 — 기업회원만 신청 */
      if (menuSpec.id === 'gujik' && typeof registrationApi.getMemberJoinInfoByLoginId === 'function') {
        try {
          const info = await registrationApi.getMemberJoinInfoByLoginId(loginId);
          const acct = String(info?.accountType || info?.memberType || '')
            .trim()
            .toUpperCase();
          const isCorporate =
            acct === 'CORPORATE' ||
            acct === 'EMPLOYER' ||
            acct === 'COMPANY' ||
            acct.includes('EMPLOY') ||
            acct === '기업' ||
            acct === '기업회원';
          if (!isCorporate) {
            return res.status(403).json({
              message: '기업회원만 매칭 신청할 수 있습니다.',
              error: 'GUJIK_MATCH_EMPLOYER_ONLY',
            });
          }
        } catch (roleErr) {
          console.warn(`[${menuSpec.logTag} match-confirm] applicant role check failed`, roleErr);
        }
      }
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const originPatch = body.jobPatch || body.originServerPatch || {};
      const mhRaw = body.matchHistory || body.matchHistoryRow || {};
      const originId = String(
        body.originId || originPatch.id || mhRaw.matchOriginId || '',
      ).trim();
      if (!originId) {
        return res.status(400).json({ message: 'originId 가 필요합니다.' });
      }
      let origin = await readMenuRowById(originId);
      if (!origin) return res.status(404).json({ message: 'Not found' });
      if (!String(origin.matchSourcePage || origin.page || '').trim()) {
        origin = {
          ...origin,
          page: menuSpec.sourcePage,
          matchSourcePage: menuSpec.sourcePage,
          category:
            String(origin.category || '').trim() || menuSpec.sourcePage,
        };
      }
      try {
        assertRecruitMenuRow(origin, menuSpec, 'origin');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
      }
      /** 레거시 원글(소유자 id 누락) — memberNo 역조회로 등록자 스탬프·MH 조회 연결 */
      origin = await ensureOriginOwnerFields(origin, {
        getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
      });
      const originOwnerLogin = pickOriginOwnerLoginIdForMhStamp(origin);
      if (originOwnerLogin && !String(mhRaw.matchOriginAuthorUserId || '').trim()) {
        mhRaw.matchOriginAuthorUserId = originOwnerLogin;
      }
      /** 신청자 본인 매칭 — 클라이언트 authUserId 누락 시에도 Bearer loginId 를 신청자로 인정 */
      const applicantUid = normalizeLoginId(
        String(mhRaw.matchRequesterUserId || loginId || ''),
      );
      if (applicantUid && !String(mhRaw.matchRequesterUserId || '').trim()) {
        mhRaw.matchRequesterUserId = applicantUid;
      }
      const patchProbe = { ...originPatch, matchRequesterUserId: mhRaw.matchRequesterUserId || applicantUid };
      const decision = assertJobWriteAllowed({
        loginId,
        job: origin,
        req,
        routeLabel: `POST ${routePrefix}/confirm`,
      });
      if (!decision.allowed) {
        const participant = isErrandNegotiationParticipant(origin, loginId, patchProbe);
        const isMatchApplicant =
          Boolean(applicantUid) && applicantUid === normalizeLoginId(loginId);
        if (!participant && !isMatchApplicant) {
          return res.status(403).json({ message: '매칭 신청 권한이 없습니다.' });
        }
      }
      const pool = getRemoteConfigPool();
      if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
      const reqUid = normalizeLoginId(String(mhRaw.matchRequesterUserId || loginId || ''));
      if (reqUid) {
        let checkRows = [];
        if (isJobsListNarrowReadEnabled()) {
          const narrowDeps = buildNarrowReadDeps();
          if (narrowDeps) {
            try {
              checkRows = await readJobsListNarrow(
                narrowDeps,
                menuSpec.menuKey,
                menuSpec.narrowWantType,
              );
            } catch {
              checkRows = [];
            }
          }
        }
        if (!checkRows.length) {
          try {
            checkRows = await readJobsFile();
          } catch {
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
      const reqUidForAddr = normalizeLoginId(
        String(mhRaw.matchRequesterUserId || loginId || ''),
      );
      if (
        reqUidForAddr &&
        !String(mhRaw.matchRequesterSignupAddress || '').trim() &&
        typeof registrationApi.getMemberSignupAddressByLoginId === 'function'
      ) {
        const signupAddr = await registrationApi.getMemberSignupAddressByLoginId(reqUidForAddr);
        if (signupAddr) {
          mhRaw.matchRequesterSignupAddress = signupAddr;
        }
      }
      /**
       * 건당매칭비용 게이트 — 관리자 「모바일매칭비용」에 금액이 있으면 결제 없이 신청 불가.
       * (매칭내역 id 는 재시도마다 달라질 수 있어 (원글, 신청자) 조합으로도 결제를 찾는다)
       */
      const feeCtx = {
        deps: { isRemoteConfigPostgres, getRemoteConfigPool },
        pool,
        registrationApi,
      };
      const feeGate = await assertMatchFeePaid(
        {
          menuKey: menuSpec.menuKey,
          category: mhRaw.category || menuSpec.sourcePage,
          matchHistoryId: mhRaw.id,
          originId,
          chargeId: mhRaw.matchFeeChargeId || req.body?.matchFeeChargeId,
          loginId: reqUidForAddr || loginId,
        },
        feeCtx,
      );
      if (!feeGate.allowed) {
        console.warn(`[${menuSpec.logTag} match-confirm] fee gate blocked`, {
          originId,
          code: feeGate.body?.code,
        });
        return res.status(feeGate.status).json(feeGate.body);
      }

      const result = await pgOps.confirmInTransaction(pool, {
        originId,
        registrantLoginId: originOwnerLogin || pickOriginOwnerLoginIdForMhStamp(origin),
        ensureOriginOwnerFields: async (row) =>
          ensureOriginOwnerFields(row, {
            getApprovedMemberNoByLoginIdMap: () =>
              registrationApi.getApprovedMemberNoByLoginIdMap(),
          }),
        originPatch: normalizeJob({
          ...originPatch,
          id: originId,
          matchSourcePage: menuSpec.sourcePage,
          ...(originOwnerLogin
            ? {
                userId: origin.userId || originOwnerLogin,
                authorUserId: origin.authorUserId || originOwnerLogin,
                authorLoginId: origin.authorLoginId || originOwnerLogin,
                loginId: origin.loginId || originOwnerLogin,
              }
            : {}),
        }),
        matchHistoryRow: normalizeJob({
          ...mhRaw,
          isMatchHistory: true,
          matchOriginId: originId,
          matchSourcePage: menuSpec.sourcePage,
          category:
            String(mhRaw.category || '').trim() || menuSpec.sourcePage,
          page: menuSpec.sourcePage,
        }),
        readJobById: readMenuRowById,
        storageFlags: await storageFlags(),
      });
      if (feeGate.charge) {
        void consumeFeeCharge(pool, feeGate.charge, {
          targetId: String(result.matchHistory?.id || mhRaw.id || ''),
          originId,
        }).catch(() => {});
      }
      let originOut = await maybeApplyGuinLifecycle(result.origin);
      const mhPublic = jobForPublicApiResponse(result.matchHistory) || {};
      const ownerPublic = result.ownerMatchHistory
        ? jobForPublicApiResponse(result.ownerMatchHistory) || {}
        : null;
      const originPublic = jobForPublicApiResponse(originOut) || {};

      try {
        if (deps.registrationApi && typeof deps.registrationApi.getMemberJoinInfoByLoginId === 'function') {
          const ownerId = mhPublic.matchOriginAuthorUserId || originPublic.userId || originPublic.authorUserId;
          const reqId = mhPublic.matchRequesterUserId;
          if (ownerId) {
            const info = await deps.registrationApi.getMemberJoinInfoByLoginId(ownerId);
            if (info && info.name) {
              mhPublic.ownerName = info.name;
              mhPublic.matchOriginAuthorName = info.name;
            }
          }
          if (reqId) {
            const info = await deps.registrationApi.getMemberJoinInfoByLoginId(reqId);
            if (info && info.name) {
              mhPublic.requesterName = info.name;
              mhPublic.matchRequesterName = info.name;
            }
          }
        }
      } catch (hydrateErr) {
        console.warn(`[${menuSpec.logTag} match-confirm] hydration failed`, hydrateErr);
      }

      try {
        await invalidateJobsCache(originOut, 'MATCH', {
          reason: `${menuSpec.id}.match-confirm`,
        });
      } catch (cacheErr) {
        console.warn(`[${menuSpec.logTag} match-confirm] cache invalidate failed`, cacheErr?.message);
      }
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || result.matchHistory?.id || ''),
        matchHistory: mhPublic,
        ...(ownerPublic ? { ownerMatchHistory: ownerPublic } : {}),
        origin: originPublic,
        reason: `${menuSpec.id}.match-confirm`,
      });
      notifyGuinMatchRequestedAsync({
        ownerLoginId:
          originOwnerLogin ||
          mhPublic.matchOriginAuthorUserId ||
          pickOriginOwnerLoginIdForMhStamp(originPublic),
        applicantLoginId:
          mhPublic.matchRequesterLoginId ||
          mhPublic.matchRequesterUserId ||
          applicantUid,
        originId,
        matchHistoryId: mhPublic?.id || result.matchHistory?.id,
      });
      if (typeof ensureMatchTradeChat === 'function') {
        const reqId = String(mhPublic.matchRequesterUserId || mhRaw.matchRequesterUserId || loginId || '').trim();
        void ensureMatchTradeChat({
          originId,
          requesterUserId: reqId,
          requesterName: String(mhPublic.matchRequesterName || mhPublic.requesterName || '').trim(),
          origin: originPublic,
        }).catch((chatErr) => {
          console.warn(`[${menuSpec.logTag} match-confirm] trade chat ensure failed`, chatErr?.message || chatErr);
        });
      }
      res.json({
        ok: true,
        origin: originPublic,
        matchHistory: mhPublic,
        ...(ownerPublic ? { ownerMatchHistory: ownerPublic } : {}),
      });
    } catch (e) {
      const msg = String(e?.message || e || '');
      if (msg === 'ORIGIN_NOT_FOUND') {
        return res.status(404).json({ message: 'Not found' });
      }
      if (msg === 'MENU_SCOPE_MISMATCH') {
        return res.status(403).json({ message: '해당 메뉴의 글이 아닙니다.' });
      }
      if (msg === 'DUPLICATE_ACTIVE_MATCH') {
        return res.status(409).json({
          message: '이미 진행 중인 매칭 신청이 있습니다.',
          error: 'DUPLICATE_ACTIVE_MATCH',
        });
      }
      console.error(`[${menuSpec.logTag} match-confirm]`, e);
      res.status(500).json({
        message: menuSpec.matchApplyFailMessage || '매칭 신청에 실패했습니다.',
        error: 'DB_TRANSACTION_ERROR',
      });
    }
  }

  async function postMatchRegistrantAckHandler(req, res) {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const mh = await readMenuRowById(mhId);
      if (!mh) return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      if (mh?.isMatchHistory !== true) {
        return res.status(400).json({ message: '매칭내역 행이 아닙니다.' });
      }
      try {
        assertRecruitMenuRow(mh, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      const uid = normalizeLoginId(String(loginId));
      const owners = jobOwnerCandidates(mh);
      const snapOriginOwner = normalizeLoginId(String(mh.matchOriginAuthorUserId || ''));
      let isOriginOwner =
        (uid && owners.includes(uid)) || (uid && snapOriginOwner && uid === snapOriginOwner);
      if (!isOriginOwner) {
        const originId = String(mh.matchOriginId || '').trim();
        const origin = originId ? await readMenuRowById(originId) : null;
        const originOwners = origin ? jobOwnerCandidates(origin) : [];
        if (!uid || !originOwners.includes(uid)) {
          return res.status(403).json({ message: '매칭 확인은 등록자만 할 수 있습니다.' });
        }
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
      /**
       * 등록자·신청자 독립 2행(pair) 모두에 ack 반영.
       * 신청자 base 행이 ack 를 봐야 「구인확정(finalize)」이 가능하다.
       */
      let primaryRow = null;
      let applicantRow = null;
      let ownerRow = null;
      for (const pid of recruitMhPairRowIds(mhId)) {
        const row = pid === mhId ? mh : await readMenuRowById(pid);
        if (!row || row.isMatchHistory !== true) continue;
        const patched = normalizeJob({
          ...row,
          matchRegistrantAckAt: ackAt,
          updatedAt: ackAt,
        });
        await upsertJobToPostgres(patched, { oldMenuKey: menuSpec.menuKey });
        const baseId = recruitMhPairBaseId(pid);
        if (baseId && pid === baseId) applicantRow = patched;
        else if (String(pid).endsWith('__own')) ownerRow = patched;
        if (pid === mhId || !primaryRow) primaryRow = patched;
      }
      const nextRow = primaryRow || normalizeJob({
        ...mh,
        matchRegistrantAckAt: ackAt,
        updatedAt: ackAt,
      });
      void invalidateJobsCache(nextRow, 'MATCH', { reason: `${menuSpec.id}.match-registrant-ack` });
      const broadcastApplicant =
        applicantRow ||
        (await readMenuRowById(recruitMhPairBaseId(mhId))) ||
        nextRow;
      const mhPublic = jobForPublicApiResponse(broadcastApplicant);
      const ownerPublic = ownerRow ? jobForPublicApiResponse(ownerRow) : null;
      const originId = String(mh.matchOriginId || '').trim();
      const originRow = originId ? await readMenuRowById(originId) : null;
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || recruitMhPairBaseId(mhId) || mhId),
        matchHistory: mhPublic,
        ...(ownerPublic ? { ownerMatchHistory: ownerPublic } : {}),
        origin: originRow ? jobForPublicApiResponse(originRow) : undefined,
        reason: `${menuSpec.id}.match-registrant-ack`,
      });
      res.json({ ok: true, matchHistory: mhPublic });
    } catch (e) {
      console.error(`[${menuSpec.logTag} match-registrant-ack]`, e);
      res.status(500).json({ message: '매칭 확인 저장에 실패했습니다.' });
    }
  }

  /** 구인 V2 — 신청자 매칭확정 (등록자 일정 등록 후) */
  async function postMatchApplicantAckHandler(req, res) {
    if (menuSpec.id !== 'guin') {
      return res.status(403).json({ message: '구인 메뉴 전용 기능입니다.' });
    }
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const mh = await readMenuRowById(mhId);
      if (!mh || mh.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      try {
        assertRecruitMenuRow(mh, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      const userName = String(body.userName || '').trim();
      if (!applicantMatchesRow(mh, loginId, userName)) {
        return res.status(403).json({ message: '매칭 확인은 신청자만 할 수 있습니다.' });
      }
      if (!String(mh.matchOwnerScheduleAt || '').trim()) {
        return res.status(400).json({ message: '등록자 매칭확인 후 매칭확정할 수 있습니다.' });
      }
      const prevAck = String(mh.matchApplicantAckAt || '').trim();
      if (prevAck) {
        return res.json({
          ok: true,
          alreadyAcked: true,
          matchHistory: jobForPublicApiResponse(mh),
        });
      }
      const ackAt = nowIso();
      let primaryRow = null;
      let applicantRow = null;
      let ownerRow = null;
      for (const pid of recruitMhPairRowIds(mhId)) {
        const row = pid === mhId ? mh : await readMenuRowById(pid);
        if (!row || row.isMatchHistory !== true) continue;
        const patched = normalizeJob({
          ...row,
          matchApplicantAckAt: ackAt,
          matchOwnerReviewConfirmAt: ackAt,
          updatedAt: ackAt,
        });
        await upsertJobToPostgres(patched, { oldMenuKey: menuSpec.menuKey });
        const baseId = recruitMhPairBaseId(pid);
        if (baseId && pid === baseId) applicantRow = patched;
        else if (String(pid).endsWith('__own')) ownerRow = patched;
        if (pid === mhId || !primaryRow) primaryRow = patched;
      }
      const nextRow = applicantRow || primaryRow || mh;
      void invalidateJobsCache(nextRow, 'MATCH', { reason: `${menuSpec.id}.match-applicant-ack` });
      const mhPublic = jobForPublicApiResponse(nextRow);
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || recruitMhPairBaseId(mhId) || mhId),
        matchHistory: mhPublic,
        ...(ownerRow ? { ownerMatchHistory: jobForPublicApiResponse(ownerRow) } : {}),
        reason: `${menuSpec.id}.match-applicant-ack`,
      });
      res.json({
        ok: true,
        matchHistory: mhPublic,
        ...(ownerRow ? { ownerMatchHistory: jobForPublicApiResponse(ownerRow) } : {}),
      });
    } catch (e) {
      console.error(`[${menuSpec.logTag} match-applicant-ack]`, e);
      res.status(500).json({ message: '매칭 확인 저장에 실패했습니다.' });
    }
  }

  /** 구인 V2 — 등록자 선행 매칭확인(면접·출근 일정) */
  async function postMatchOwnerScheduleHandler(req, res) {
    if (menuSpec.id !== 'guin') {
      return res.status(403).json({ message: '구인 메뉴 전용 기능입니다.' });
    }
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const mh = await readMenuRowById(mhId);
      if (!mh || mh.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      try {
        assertRecruitMenuRow(mh, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      const uid = normalizeLoginId(String(loginId));
      const owners = jobOwnerCandidates(mh);
      const snapOriginOwner = normalizeLoginId(String(mh.matchOriginAuthorUserId || ''));
      let isOriginOwner =
        (uid && owners.includes(uid)) || (uid && snapOriginOwner && uid === snapOriginOwner);
      if (!isOriginOwner) {
        const originId = String(mh.matchOriginId || '').trim();
        const origin = originId ? await readMenuRowById(originId) : null;
        const originOwners = origin ? jobOwnerCandidates(origin) : [];
        if (!uid || !originOwners.includes(uid)) {
          return res.status(403).json({ message: '면접·출근 일정은 등록자만 등록할 수 있습니다.' });
        }
      }
      const prevSchedule = String(mh.matchOwnerScheduleAt || '').trim();
      if (prevSchedule) {
        return res.json({
          ok: true,
          alreadyScheduled: true,
          matchHistory: jobForPublicApiResponse(mh),
        });
      }
      const apptMs = parseRecruitAppointmentRequestMs(body);
      if (Number.isFinite(apptMs) && apptMs <= Date.now()) {
        return res.status(400).json({ message: '현재 시각 이전 일정은 등록할 수 없습니다.' });
      }
      const scheduleAt = nowIso();
      const appointmentPatch = {
        matchAppointmentDate: String(body.matchAppointmentDate || '').trim(),
        matchAppointmentWeekday: String(body.matchAppointmentWeekday || '').trim(),
        matchAppointmentAmPm: String(body.matchAppointmentAmPm || '').trim(),
        matchAppointmentTime: String(body.matchAppointmentTime || '').trim(),
        matchAppointmentAt: String(body.matchAppointmentAt || '').trim(),
        matchOwnerScheduleAt: scheduleAt,
        matchRegistrantAckAt: scheduleAt,
        status: '일정협의중',
        updatedAt: scheduleAt,
      };
      let primaryRow = null;
      let applicantRow = null;
      let ownerRow = null;
      for (const pid of recruitMhPairRowIds(mhId)) {
        const row = pid === mhId ? mh : await readMenuRowById(pid);
        if (!row || row.isMatchHistory !== true) continue;
        const patched = normalizeJob({ ...row, ...appointmentPatch });
        await upsertJobToPostgres(patched, { oldMenuKey: menuSpec.menuKey });
        const baseId = recruitMhPairBaseId(pid);
        if (baseId && pid === baseId) applicantRow = patched;
        else if (String(pid).endsWith('__own')) ownerRow = patched;
        if (pid === mhId || !primaryRow) primaryRow = patched;
      }
      const nextRow = applicantRow || primaryRow || mh;
      void invalidateJobsCache(nextRow, 'MATCH', { reason: `${menuSpec.id}.match-owner-schedule` });
      const mhPublic = jobForPublicApiResponse(nextRow);
      const ownerPublic = ownerRow ? jobForPublicApiResponse(ownerRow) : undefined;
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || recruitMhPairBaseId(mhId) || mhId),
        matchHistory: mhPublic,
        ...(ownerPublic ? { ownerMatchHistory: ownerPublic } : {}),
        reason: `${menuSpec.id}.match-owner-schedule`,
      });
      res.json({
        ok: true,
        matchHistory: mhPublic,
        ...(ownerPublic ? { ownerMatchHistory: ownerPublic } : {}),
      });
    } catch (e) {
      console.error(`[${menuSpec.logTag} match-owner-schedule]`, e);
      res.status(500).json({ message: '면접·출근 일정 저장에 실패했습니다.' });
    }
  }

  async function resolveRecruitMhProbeById(mhId, alternateIds = []) {
    const candidates = [
      String(mhId || '').trim(),
      ...(Array.isArray(alternateIds) ? alternateIds : []),
    ]
      .map((x) => String(x || '').trim())
      .filter(Boolean);
    const seen = new Set();
    for (const id of candidates) {
      if (seen.has(id)) continue;
      seen.add(id);
      let row = await readMenuRowById(id);
      if (row?.isMatchHistory === true) return row;
    }
    for (const id of candidates) {
      const base = recruitMhPairBaseId(id);
      if (!base || seen.has(base)) continue;
      seen.add(base);
      const row = await readMenuRowById(base);
      if (row?.isMatchHistory === true) return row;
      const ownerId = recruitMhOwnerRowId(base);
      if (ownerId && !seen.has(ownerId)) {
        seen.add(ownerId);
        const ownerRow = await readMenuRowById(ownerId);
        if (ownerRow?.isMatchHistory === true) return ownerRow;
      }
    }
    return null;
  }

  function recruitMatchCancelParticipant(mhRow, originRow, loginId, patchProbe, req) {
    const uid = normalizeLoginId(String(loginId || ''));
    if (!uid || !mhRow) return false;
    const viewerId = normalizeLoginId(String(mhRow.mhViewerUserId || ''));
    if (viewerId && viewerId === uid) return true;
    const decision = assertJobWriteAllowed({
      loginId,
      job: mhRow,
      req,
      routeLabel: 'recruit-match-cancel-participant',
    });
    if (decision.allowed) return true;
    const originProbe = originRow || mhRow;
    return isErrandNegotiationParticipant(originProbe, loginId, patchProbe);
  }

  async function postMatchCancelHandler(req, res) {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const altIds = [
        ...(Array.isArray(body.pairRowIds) ? body.pairRowIds : []),
        String(body.mhStableId || '').trim(),
      ].filter(Boolean);
      const mhProbe = await resolveRecruitMhProbeById(mhId, altIds);
      if (!mhProbe || mhProbe.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      try {
        assertRecruitMenuRow(mhProbe, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      const mhSt = String(mhProbe.status || '').trim();
      if (
        mhSt === '매칭완료' ||
        mhSt === '구인확정' ||
        Boolean(String(mhProbe.matchCompletedAt || '').trim())
      ) {
        return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
      }
      const originId = String(body.originId || mhProbe.matchOriginId || '').trim();
      const originRow = originId ? await readMenuRowById(originId) : null;
      const originPatch = body.originPatch || body.jobPatch || {};
      const patchProbe = { ...originPatch, matchRequesterUserId: mhProbe.matchRequesterUserId };
      if (
        !recruitMatchCancelParticipant(mhProbe, originRow, loginId, patchProbe, req)
      ) {
        return res.status(403).json({ message: '매칭 취소 권한이 없습니다.' });
      }
      const pool = getRemoteConfigPool();
      if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
      const resolvedMhId = String(mhProbe.id || mhId).trim();
      const result = await pgOps.cancelInTransaction(pool, {
        matchHistoryId: resolvedMhId,
        originId,
        originPatch: normalizeJob({ ...originPatch, id: originId, matchSourcePage: menuSpec.sourcePage }),
        readJobById: readMenuRowById,
        storageFlags: await storageFlags(),
      });
      /** 건당매칭비용 환급 — 신청자 본인 취소만 (등록자 취소는 환급 없음) */
      let feeRefund = null;
      const cancelUid = normalizeLoginId(String(loginId || ''));
      const applicantUid = normalizeLoginId(
        String(mhProbe.matchRequesterLoginId || mhProbe.matchRequesterUserId || ''),
      );
      if (cancelUid && applicantUid && cancelUid === applicantUid) {
        feeRefund = await refundMatchFeeForApplicantCancel(
          {
            originId,
            matchHistoryId: resolvedMhId,
            chargeId: mhProbe.matchFeeChargeId,
            applicantLoginId: cancelUid,
            reason: '매칭 신청 취소',
          },
          { pool, registrationApi },
        ).catch((refundErr) => {
          console.warn(
            `[${menuSpec.logTag} match-cancel] 매칭비 환급 실패`,
            refundErr?.message || refundErr,
          );
          return null;
        });
      }
      let originOut = await maybeApplyGuinLifecycle(result.origin);
      const originPublic = jobForPublicApiResponse(originOut);
      try {
        await invalidateJobsCache(originOut, 'MATCH', { reason: `${menuSpec.id}.match-cancel` });
        if (mhProbe) {
          await invalidateJobsCache(mhProbe, 'MATCH', { reason: `${menuSpec.id}.match-cancel.mh` });
        }
      } catch (cacheErr) {
        console.warn(`[${menuSpec.logTag} match-cancel] cache invalidate failed`, cacheErr?.message);
      }
      const pairRemoveIds = [
        ...recruitMhPairRowIds(resolvedMhId),
        ...(Array.isArray(result.matchHistoryIdsToRemove)
          ? result.matchHistoryIdsToRemove
          : []),
      ].filter(Boolean);
      const uniqueRemoveIds = [...new Set(pairRemoveIds.map((x) => String(x).trim()).filter(Boolean))];
      broadcastRecruitMhSync({
        matchHistoryId: String(result.matchHistoryId || resolvedMhId),
        matchHistory: mhProbe ? jobForPublicApiResponse(mhProbe) : undefined,
        origin: originPublic,
        cancelled: true,
        matchHistoryIdsToRemove: uniqueRemoveIds,
        reason: `${menuSpec.id}.match-cancel`,
      });
      notifyGuinMatchCancelledAsync({
        cancelledByLoginId: cancelUid,
        ownerLoginId:
          mhProbe.matchOriginAuthorUserId ||
          pickOriginOwnerLoginIdForMhStamp(originRow) ||
          pickOriginOwnerLoginIdForMhStamp(originPublic),
        ownerLoginIds: [
          mhProbe.matchOriginAuthorUserId,
          ...(originRow ? jobOwnerCandidates(originRow) : []),
          pickOriginOwnerLoginIdForMhStamp(originPublic),
        ],
        applicantLoginId:
          mhProbe.matchRequesterLoginId || mhProbe.matchRequesterUserId,
        applicantLoginIds: [
          mhProbe.matchRequesterLoginId,
          mhProbe.matchRequesterUserId,
        ],
        originId,
        matchHistoryId: result.matchHistoryId || resolvedMhId,
      });
      if (typeof closeMatchTradeChat === 'function') {
        const reqId = String(
          mhProbe.matchRequesterUserId || mhProbe.matchRequesterLoginId || '',
        ).trim();
        void closeMatchTradeChat({
          originId,
          requesterUserId: reqId,
          reason: `${menuSpec.id}.match-cancel`,
        }).catch((chatErr) => {
          console.warn(`[${menuSpec.logTag} match-cancel] trade chat close failed`, chatErr?.message || chatErr);
        });
      }
      broadcastJobsListRefresh(`${menuSpec.id}.match-cancel`, {
        menuKey: menuSpec.menuKey,
        action: 'cancel',
        jobId: resolvedMhId,
        originId,
      }, menuSpec.menuKey);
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
      if (msg === 'MENU_SCOPE_MISMATCH') {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      if (msg === 'MATCH_ALREADY_FINALIZED') {
        return res.status(409).json({ message: '매칭확정된 건은 취소할 수 없습니다.' });
      }
      console.error(`[${menuSpec.logTag} match-cancel]`, e);
      res.status(500).json({ message: '매칭 취소에 실패했습니다.', error: 'DB_TRANSACTION_ERROR' });
    }
  }

  /** 구인 V2 — 등록자 일정 재확인(신청자 매칭확정 후) */
  async function postMatchOwnerReviewConfirmHandler(req, res) {
    if (menuSpec.id !== 'guin') {
      return res.status(403).json({ message: '구인 메뉴 전용 기능입니다.' });
    }
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const mh = await readMenuRowById(mhId);
      if (!mh || mh.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      try {
        assertRecruitMenuRow(mh, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      if (!String(mh.matchOwnerScheduleAt || '').trim()) {
        return res.status(400).json({ message: '등록자 매칭확인(일정) 후 확인할 수 있습니다.' });
      }
      if (!String(mh.matchApplicantAckAt || '').trim()) {
        return res.status(400).json({ message: '신청자 매칭확정 후 확인할 수 있습니다.' });
      }
      const uid = normalizeLoginId(String(loginId));
      const owners = jobOwnerCandidates(mh);
      const snapOriginOwner = normalizeLoginId(String(mh.matchOriginAuthorUserId || ''));
      let isOriginOwner =
        (uid && owners.includes(uid)) || (uid && snapOriginOwner && uid === snapOriginOwner);
      if (!isOriginOwner) {
        const originId = String(mh.matchOriginId || '').trim();
        const origin = originId ? await readMenuRowById(originId) : null;
        const originOwners = origin ? jobOwnerCandidates(origin) : [];
        if (!uid || !originOwners.includes(uid)) {
          return res.status(403).json({ message: '일정 확인은 등록자만 할 수 있습니다.' });
        }
      }
      const prev = String(mh.matchOwnerReviewConfirmAt || '').trim();
      if (prev) {
        return res.json({
          ok: true,
          alreadyConfirmed: true,
          matchHistory: jobForPublicApiResponse(mh),
        });
      }
      const confirmAt = nowIso();
      let primaryRow = null;
      let applicantRow = null;
      let ownerRow = null;
      for (const pid of recruitMhPairRowIds(mhId)) {
        const row = pid === mhId ? mh : await readMenuRowById(pid);
        if (!row || row.isMatchHistory !== true) continue;
        const patched = normalizeJob({
          ...row,
          matchOwnerReviewConfirmAt: confirmAt,
          updatedAt: confirmAt,
        });
        await upsertJobToPostgres(patched, { oldMenuKey: menuSpec.menuKey });
        const baseId = recruitMhPairBaseId(pid);
        if (baseId && pid === baseId) applicantRow = patched;
        else if (String(pid).endsWith('__own')) ownerRow = patched;
        if (pid === mhId || !primaryRow) primaryRow = patched;
      }
      const nextRow = ownerRow || applicantRow || primaryRow || mh;
      void invalidateJobsCache(nextRow, 'MATCH', { reason: `${menuSpec.id}.match-owner-review-confirm` });
      const mhPublic = jobForPublicApiResponse(nextRow);
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || recruitMhPairBaseId(mhId) || mhId),
        matchHistory: mhPublic,
        ...(ownerRow ? { ownerMatchHistory: jobForPublicApiResponse(ownerRow) } : {}),
        reason: `${menuSpec.id}.match-owner-review-confirm`,
      });
      res.json({
        ok: true,
        matchHistory: mhPublic,
        ...(ownerRow ? { ownerMatchHistory: jobForPublicApiResponse(ownerRow) } : {}),
      });
    } catch (e) {
      console.error(`[${menuSpec.logTag} match-owner-review-confirm]`, e);
      res.status(500).json({ message: '일정 확인 저장에 실패했습니다.' });
    }
  }

  async function postMatchFinalizeHandler(req, res) {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mhId = String(body.matchHistoryId || body.mhId || body.id || '').trim();
      if (!mhId) {
        return res.status(400).json({ message: 'matchHistoryId 가 필요합니다.' });
      }
      const mhProbe = await readMenuRowById(mhId);
      if (!mhProbe || mhProbe.isMatchHistory !== true) {
        return res.status(404).json({ message: '매칭내역을 찾을 수 없습니다.' });
      }
      try {
        assertRecruitMenuRow(mhProbe, menuSpec, 'mh');
      } catch {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      const userName = String(body.userName || '').trim();
      const siblingFromBody = Array.isArray(body.siblingMatchHistoryIds)
        ? body.siblingMatchHistoryIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const siblingMatchHistoryIds = [...new Set(siblingFromBody)];
      if (typeof assertMatchFinalizeOwner === 'function') {
        const uid = normalizeLoginId(String(loginId));
        const owners = jobOwnerCandidates(mhProbe);
        const snapOriginOwner = normalizeLoginId(String(mhProbe.matchOriginAuthorUserId || ''));
        let isOriginOwner =
          (uid && owners.includes(uid)) || (uid && snapOriginOwner && uid === snapOriginOwner);
        if (!isOriginOwner) {
          const originId = String(mhProbe.matchOriginId || '').trim();
          const origin = originId ? await readMenuRowById(originId) : null;
          const originOwners = origin ? jobOwnerCandidates(origin) : [];
          isOriginOwner = !!(uid && originOwners.includes(uid));
        }
        const allowed = await assertMatchFinalizeOwner({
          loginId,
          uid,
          mhProbe,
          isOriginOwner,
        });
        if (allowed === false) {
          return res.status(403).json({ message: '최종확정은 등록자만 할 수 있습니다.' });
        }
      } else {
      const recruitApplicant =
        isRecruitMatchHistoryRow(mhProbe) &&
        applicantMatchesRow(mhProbe, loginId, userName);
      const isParticipant =
        recruitApplicant || isErrandNegotiationParticipant(mhProbe, loginId, body);
      if (!isParticipant) {
        const decision = assertJobWriteAllowed({
          loginId,
          job: mhProbe,
          req,
          routeLabel: `POST ${routePrefix}/finalize`,
        });
        if (!decision.allowed) {
          return res.status(403).json({ message: '매칭 확정은 신청자만 할 수 있습니다.' });
        }
      }
      }
      const pool = getRemoteConfigPool();
      if (!pool) return res.status(503).json({ message: 'DB를 사용할 수 없습니다.' });
      const result = await pgOps.finalizeInTransaction(pool, {
        matchHistoryId: mhId,
        loginId,
        userName,
        siblingMatchHistoryIds,
        readJobById: readMenuRowById,
        storageFlags: await storageFlags(),
      });
      let originOut = await maybeApplyGuinLifecycle(result.origin);
      void invalidateJobsCache(originOut, 'MATCH', { reason: `${menuSpec.id}.match-finalize` });
      const mhPublic = jobForPublicApiResponse(result.matchHistory);
      const originPublic = jobForPublicApiResponse(originOut);
      broadcastRecruitMhSync({
        matchHistoryId: String(mhPublic?.id || mhId),
        matchHistory: mhPublic,
        origin: originPublic,
        reason: `${menuSpec.id}.match-finalize`,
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
      if (msg === 'MENU_SCOPE_MISMATCH') {
        return res.status(403).json({ message: '해당 메뉴의 매칭내역이 아닙니다.' });
      }
      if (msg === 'REGISTRANT_ACK_REQUIRED') {
        return res.status(400).json({
          message: '등록자가 매칭확인한 뒤에 구인확정할 수 있습니다.',
        });
      }
      if (msg === 'APPLICANT_ACK_REQUIRED') {
        return res.status(400).json({
          message: '신청자 매칭확정 후에 최종확정할 수 있습니다.',
        });
      }
      if (msg === 'OWNER_SCHEDULE_REQUIRED') {
        return res.status(400).json({
          message: '등록자 매칭확인(일정) 후에 최종확정할 수 있습니다.',
        });
      }
      if (msg === 'OWNER_REVIEW_REQUIRED') {
        return res.status(400).json({
          message: '등록자 일정 확인 후에 최종확정할 수 있습니다.',
        });
      }
      if (msg === 'OWNER_ONLY') {
        return res.status(403).json({ message: '최종확정은 등록자만 할 수 있습니다.' });
      }
      if (msg === 'APPLICANT_ONLY') {
        return res.status(403).json({ message: '매칭 확정은 신청자만 할 수 있습니다.' });
      }
      console.error(`[${menuSpec.logTag} match-finalize]`, e);
      res.status(500).json({
        message: '매칭 확정에 실패했습니다.',
        error: 'DB_TRANSACTION_ERROR',
        detail: msg || undefined,
      });
    }
  }

  router.post('/confirm', postMatchConfirmHandler);
  router.post('/registrant-ack', postMatchRegistrantAckHandler);
  router.post('/applicant-ack', postMatchApplicantAckHandler);
  router.post('/owner-schedule', postMatchOwnerScheduleHandler);
  router.post('/owner-review-confirm', postMatchOwnerReviewConfirmHandler);
  router.post('/cancel', postMatchCancelHandler);
  router.post('/finalize', postMatchFinalizeHandler);

  return router;
}
