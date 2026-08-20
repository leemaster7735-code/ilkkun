/**
 * 심부름 매칭내역 POST — mobile_jobs_errand_match 만. handlePostJobsCreate 사용 금지.
 */
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { normalizeLoginId } from '../auth.mjs';
import { nowIso } from '../commonUtils.mjs';
import { normalizeJob } from '../jobUtils.mjs';
import { materializeJobListingMedia } from '../jobListingImageFiles.mjs';
import { invalidateJobsCache } from '../jobsCacheInvalidator.mjs';
import { assertMatchFeePaid, consumeFeeCharge } from '../fee/feeChargeService.mjs';
import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { jobForPublicApiResponse } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { findActiveErrandApplicantMatchRow } from './errandApplicantMatchLookup.mjs';
import { enrichErrandJobGeocode } from '../geocode/errandGeocodeEnrich.mjs';
import { getErrandJobById, getErrandMatchById, updateErrandJob } from './errandOriginDbOps.mjs';
import { upsertErrandMatch } from './errandMatchWrite.mjs';

function makeUniqueId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

/**
 * @param {Record<string, unknown>} registrationApi
 */
export function bindErrandMatchCreate(registrationApi) {
  return wrapAsyncRoute(async (req, res) => {
    const routeLabel = 'POST /api/errand (match)';
    const reqT0 = Date.now();
    try {
    const loginId = registrationApi?.getBearerLoginId ? registrationApi.getBearerLoginId(req) : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });

    const payload = req.body && typeof req.body === 'object' ? { ...req.body } : {};
    payload.isMatchHistory = true;
    payload.page = '심부름';
    payload.matchSourcePage = '심부름';
    payload.category = String(payload.category || '심부름').trim() || '심부름';

    const oid = String(payload.matchOriginId || '').trim();
    let mhOriginSnapshot = null;
    if (oid) {
      try {
        mhOriginSnapshot = await getErrandJobById(oid);
      } catch (originErr) {
        console.warn(`[${routeLabel}] origin lookup failed`, originErr?.message || originErr);
      }
    }

    const originAuthorUid = String(
      payload.matchOriginAuthorUserId ||
        mhOriginSnapshot?.authorUserId ||
        mhOriginSnapshot?.userId ||
        payload.authorUserId ||
        payload.userId ||
        '',
    ).trim();
    const uid = originAuthorUid || String(loginId || '').trim();

    let serverFill = null;
    if (uid) {
      try {
        serverFill = await registrationApi.getMemberJoinInfoByLoginId(uid);
      } catch (joinErr) {
        console.error(`[${routeLabel}] member join lookup failed`, joinErr);
      }
    }
    const bodyMemberNo = String(
      payload.matchOriginAuthorMemberNo ||
        payload.memberNo ||
        payload.authorMemberNo ||
        mhOriginSnapshot?.authorMemberNo ||
        mhOriginSnapshot?.memberNo ||
        '',
    ).trim();
    const bodyAuthorAccountType = String(
      payload.matchOriginAuthorAccountType ||
        payload.authorAccountType ||
        mhOriginSnapshot?.authorAccountType ||
        '',
    ).trim();
    const finalMemberNo = bodyMemberNo || serverFill?.memberNo || '';
    const finalAuthorAccountType = bodyAuthorAccountType || serverFill?.accountType || '';
    const signupListingImage = String(serverFill?.listingImage || '').trim();
    const corpAuthor = String(finalAuthorAccountType || '')
      .toUpperCase()
      .includes('EMPLOY');

    const originAuthorName = String(
      payload.matchOriginAuthorName ||
        mhOriginSnapshot?.name ||
        mhOriginSnapshot?.storeName ||
        mhOriginSnapshot?.businessName ||
        payload.name ||
        '',
    ).trim();
    const mhRequesterUid = normalizeLoginId(
      String(payload.matchRequesterUserId || payload.matchRequesterLoginId || loginId || ''),
    );
    const mhRequesterLoginId = normalizeLoginId(
      String(payload.matchRequesterLoginId || payload.matchRequesterUserId || loginId || ''),
    );

    const clientId = String(payload.id || '').trim();
    if (clientId) {
      const byId = await getErrandMatchById(clientId);
      if (byId && byId.isDeleted !== true && String(byId.isDeleted || '').toLowerCase() !== 'true') {
        return res.json(jobForPublicApiResponse(byId));
      }
    }
    if (oid && mhRequesterLoginId) {
      const dup = await findActiveErrandApplicantMatchRow(getRemoteConfigPool(), {
        originId: oid,
        requesterLoginId: mhRequesterLoginId,
      });
      if (dup?.id) {
        const row = await getErrandMatchById(dup.id);
        if (row) return res.json(jobForPublicApiResponse(row));
      }
    }

    const incoming = normalizeJob({
      ...payload,
      ...(mhOriginSnapshot && typeof mhOriginSnapshot === 'object'
        ? {
            storeName: payload.storeName || mhOriginSnapshot.storeName,
            businessName: payload.businessName || mhOriginSnapshot.businessName,
            tradeName: payload.tradeName || mhOriginSnapshot.tradeName,
            companyName: payload.companyName || mhOriginSnapshot.companyName,
            storeMainPhoto: payload.storeMainPhoto || mhOriginSnapshot.storeMainPhoto,
            image: payload.image || mhOriginSnapshot.image,
            listingReceiptNo: payload.listingReceiptNo || mhOriginSnapshot.listingReceiptNo,
          }
        : {}),
      id: clientId || makeUniqueId(),
      isMatchHistory: true,
      userId: uid || payload.userId,
      authorUserId: uid || payload.authorUserId || payload.userId,
      authorLoginId: uid || payload.authorLoginId || loginId,
      loginId: uid || loginId,
      ...(originAuthorUid ? { matchOriginAuthorUserId: originAuthorUid } : {}),
      ...(originAuthorName ? { matchOriginAuthorName: originAuthorName } : {}),
      ...(finalMemberNo ? { matchOriginAuthorMemberNo: finalMemberNo } : {}),
      ...(finalAuthorAccountType ? { matchOriginAuthorAccountType: finalAuthorAccountType } : {}),
      ...(mhRequesterUid ? { matchRequesterUserId: mhRequesterUid } : {}),
      ...(mhRequesterLoginId ? { matchRequesterLoginId: mhRequesterLoginId } : {}),
      createdAt: payload.createdAt || payload.date || nowIso(),
      date: payload.date || payload.createdAt || nowIso(),
      ...(finalMemberNo ? { memberNo: finalMemberNo, authorMemberNo: finalMemberNo } : {}),
      ...(finalAuthorAccountType ? { authorAccountType: finalAuthorAccountType } : {}),
      ...(signupListingImage
        ? {
            listingImage: signupListingImage,
            ...(corpAuthor && !String(payload.storeMainPhoto || '').trim()
              ? { storeMainPhoto: signupListingImage }
              : {}),
            ...(!corpAuthor ? { idPhoto: signupListingImage } : {}),
            ...(!String(payload.image || '').trim() ||
            String(payload.image || '').includes('unsplash.com') ||
            String(payload.image || '').includes('pravatar.cc')
              ? { image: signupListingImage }
              : {}),
          }
        : {}),
    });
    const { row: incomingWithMedia } = await materializeJobListingMedia(incoming);
    const jobId = String(incomingWithMedia.id || '').trim();
    if (!jobId) return res.status(400).json({ message: 'id 가 필요합니다.' });

    const feeCtx = {
      deps: { isRemoteConfigPostgres, getRemoteConfigPool },
      pool: getRemoteConfigPool(),
      registrationApi,
    };
    const feeGate = await assertMatchFeePaid(
      {
        menuKey: 'errand',
        category: incomingWithMedia.category,
        matchHistoryId: incomingWithMedia.id,
        originId: incomingWithMedia.matchOriginId,
        chargeId: incomingWithMedia.matchFeeChargeId,
        loginId: mhRequesterLoginId || loginId,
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

    const toStore = await enrichErrandJobGeocode(incomingWithMedia);
    await upsertErrandMatch(jobId, toStore);
    if (feeGate.charge) {
      void consumeFeeCharge(feeCtx.pool, feeGate.charge, {
        targetId: jobId,
        originId: toStore.matchOriginId,
      }).catch(() => {});
    }
    console.log(`[${routeLabel}] created`, { id: jobId, ms: Date.now() - reqT0 });
    try {
      await invalidateJobsCache(toStore, 'CUD', { reason: 'errand.mh.post' });
    } catch (cacheErr) {
      console.warn(`[${routeLabel}] cache invalidate failed`, cacheErr?.message || cacheErr);
    }
    res.json(jobForPublicApiResponse(toStore));

    if (mhOriginSnapshot && typeof mhOriginSnapshot === 'object' && oid) {
      void (async () => {
        try {
          const origin = (await getErrandJobById(oid)) || mhOriginSnapshot;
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
          await updateErrandJob(oid, bumped);
          try {
            await invalidateJobsCache(bumped, 'CUD', { reason: 'errand.mh.apply-bump' });
          } catch {
            /* ignore */
          }
        } catch (bumpErr) {
          console.warn(`[${routeLabel}] origin apply bump failed`, {
            oid,
            error: bumpErr?.message || bumpErr,
          });
        }
      })();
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
  });
}
