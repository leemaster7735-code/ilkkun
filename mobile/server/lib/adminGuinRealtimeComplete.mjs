/**
 * PC 관리자 구인 실시간완료 — 원글 + 완료 MH 조인
 * 원글 finalize 시 matchRequester* 가 비워지므로 신청자는 MH 행에서 복원한다.
 * 행 매핑은 실시간매칭과 동일한 mapJobToAdminLiveRow(forceShowApplicant) SSOT.
 */

import { RECRUIT_DB_STATUS } from './recruitUiCanonical.mjs';
import {
  isRecruitMhOwnerRowId,
  recruitMhPairBaseId,
} from './match/recruitMhViewerRows.mjs';
import { isGuinPostingOrigin, isGuinArchivedForAdmin } from './guinListingLifecycle.mjs';

const COMPLETED_MH_STATUSES = new Set([
  RECRUIT_DB_STATUS.GUIN_CONFIRMED,
  '매칭완료',
  RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
  RECRUIT_DB_STATUS.ORIGIN_CONFIRMED,
]);

function normLogin(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function guinOriginRegistrantDisplayName(j) {
  return String(
    j?.tradeName ||
      j?.storeName ||
      j?.businessName ||
      j?.companyName ||
      j?.sellerStoreName ||
      j?.name ||
      j?.title ||
      '—',
  ).trim();
}

export function isGuinCompletedMhForOrigin(j, originId) {
  if (!j || j.isMatchHistory !== true) return false;
  if (String(j.matchOriginId || '').trim() !== String(originId || '').trim()) return false;
  if (j.matchLost === true) return false;
  const st = String(j.status || '').trim();
  if (COMPLETED_MH_STATUSES.has(st)) return true;
  return Boolean(String(j.matchCompletedAt || '').trim());
}

/** 완료 MH — 신청자 base 행 우선(__own mirror 제외) */
export function findCompletedMhsForOrigin(list, originId) {
  const oid = String(originId || '').trim();
  if (!oid) return [];
  /** @type {Map<string, Record<string, unknown>>} */
  const byPair = new Map();
  for (const j of list) {
    if (!isGuinCompletedMhForOrigin(j, oid)) continue;
    const pairBase = recruitMhPairBaseId(String(j.id || '')) || String(j.id || '');
    const prev = byPair.get(pairBase);
    if (!prev) {
      byPair.set(pairBase, j);
      continue;
    }
    const prevIsOwner = isRecruitMhOwnerRowId(prev.id);
    const curIsOwner = isRecruitMhOwnerRowId(j.id);
    if (prevIsOwner && !curIsOwner) byPair.set(pairBase, j);
  }
  const out = [...byPair.values()];
  out.sort((a, b) => {
    const ta = new Date(a.matchCompletedAt || a.updatedAt || a.matchedAt || 0).getTime();
    const tb = new Date(b.matchCompletedAt || b.updatedAt || b.matchedAt || 0).getTime();
    return tb - ta;
  });
  return out;
}

function toIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : s;
}

/**
 * 완료 MH에서 신청자 login id — 등록자(원글 소유자) id 는 제외.
 * finalize 후 원글 matchRequester* 가 비워져도 MH·mhViewerUserId 로 복원.
 */
export function resolveCompletedMhApplicantLoginId(mh, origin) {
  if (!mh || typeof mh !== 'object') return '';
  const partner =
    mh.matchedPartner && typeof mh.matchedPartner === 'object' ? mh.matchedPartner : {};
  const authorIds = new Set(
    [
      origin?.authorUserId,
      origin?.authorLoginId,
      origin?.userId,
      origin?.loginId,
      origin?.createdBy,
      mh.matchOriginAuthorUserId,
      mh.authorUserId,
    ]
      .map(normLogin)
      .filter(Boolean),
  );
  const pick = (...candidates) => {
    for (const c of candidates) {
      const s = String(c || '').trim();
      if (s && !authorIds.has(normLogin(s))) return s;
    }
    return '';
  };
  const viewerRole = String(mh.mhViewerRole || '').trim().toLowerCase();
  const viewerId = String(mh.mhViewerUserId || '').trim();
  if (viewerRole === 'applicant') {
    const fromViewer = pick(viewerId);
    if (fromViewer) return fromViewer;
  }
  if (!isRecruitMhOwnerRowId(mh.id) && viewerId) {
    const fromBaseViewer = pick(viewerId);
    if (fromBaseViewer) return fromBaseViewer;
  }
  return (
    pick(
      mh.matchRequesterUserId,
      mh.applicantId,
      partner.id,
      partner.userId,
    ) || String(mh.matchRequesterUserId || mh.applicantId || partner.id || '').trim()
  );
}

/** 원글 + 완료 MH — 실시간매칭 attachActiveApplicantFromMatchHistory 와 동일 필드 병합 */
export function mergeGuinOriginWithCompletedMh(origin, mh) {
  if (!mh) return origin;
  const partner =
    mh.matchedPartner && typeof mh.matchedPartner === 'object' ? mh.matchedPartner : {};
  const applicantLoginId = resolveCompletedMhApplicantLoginId(mh, origin);
  const applicantName = String(
    mh.matchRequesterName || partner.name || '',
  ).trim();
  const applicantRole = String(
    mh.matchRequesterRole || partner.role || 'Worker',
  ).trim();
  const nextPartner =
    partner && Object.keys(partner).length
      ? {
          ...partner,
          ...(applicantLoginId ? { id: applicantLoginId, userId: applicantLoginId } : {}),
          ...(applicantName ? { name: applicantName } : {}),
          ...(applicantRole ? { role: applicantRole } : {}),
        }
      : applicantLoginId || applicantName
        ? {
            id: applicantLoginId,
            userId: applicantLoginId,
            name: applicantName || applicantLoginId,
            role: applicantRole,
          }
        : null;
  return {
    ...origin,
    matchRequesterName: applicantName || origin.matchRequesterName,
    matchRequesterUserId: applicantLoginId || origin.matchRequesterUserId,
    matchRequesterRole: applicantRole || origin.matchRequesterRole,
    matchRequesterPhotoUrl:
      mh.matchRequesterPhotoUrl || partner.image || origin.matchRequesterPhotoUrl,
    matchRequesterSignupAddress:
      mh.matchRequesterSignupAddress ||
      partner.loc ||
      partner.address ||
      origin.matchRequesterSignupAddress,
    matchRequesterMemberNo: mh.matchRequesterMemberNo || origin.matchRequesterMemberNo,
    matchedPartner: nextPartner || mh.matchedPartner || origin.matchedPartner,
    applicantRating:
      mh.applicantRating ?? mh.matchRequesterRating ?? origin.applicantRating,
    matchRequesterRating:
      mh.matchRequesterRating ?? mh.applicantRating ?? origin.matchRequesterRating,
    matchedAt: mh.matchedAt ?? origin.matchedAt,
    matchCompletedAt: mh.matchCompletedAt || origin.matchCompletedAt,
    matchWindowExpiresAt: mh.matchWindowExpiresAt || origin.matchWindowExpiresAt,
    matchHistoryId: String(mh.id || origin.matchHistoryId || ''),
    activeMatchHistoryId: String(mh.id || origin.activeMatchHistoryId || ''),
  };
}

/**
 * @param {Record<string, unknown>} origin — 구인 원글(이관)
 * @param {Record<string, unknown>|null} mh — 완료 매칭내역(신청자 base 행)
 * @param {{
 *   mapJobToAdminLiveRow: (j: Record<string, unknown>, nowMs?: number, opts?: { forceShowApplicant?: boolean }) => Record<string, unknown>;
 * }} deps
 */
export function mapGuinRealtimeCompleteAdminRow(origin, mh, deps) {
  const { mapJobToAdminLiveRow } = deps;
  const merged = mergeGuinOriginWithCompletedMh(origin, mh);
  const base = mapJobToAdminLiveRow(merged, Date.now(), { forceShowApplicant: !!mh });
  const employerName = guinOriginRegistrantDisplayName(origin);
  const completedRaw =
    (mh && mh.matchCompletedAt) ||
    origin.matchCompletedAt ||
    origin.archivedAt ||
    origin.updatedAt ||
    origin.createdAt;
  const dateIso = toIsoDate(completedRaw) || base.date;
  const applicantLoginId = mh
    ? resolveCompletedMhApplicantLoginId(mh, origin)
    : String(base.applicantLoginId || '').trim();

  return {
    ...base,
    id: mh ? `${String(origin.id)}::${String(mh.id)}` : String(origin.id),
    name: employerName || base.name,
    date: dateIso,
    isMatchHistory: false,
    guinRealtimeCompleteOriginId: String(origin.id || ''),
    matchHistoryId: mh ? String(mh.id || '') : undefined,
    applicantLoginId: applicantLoginId || base.applicantLoginId,
    status: RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE,
    ...(base.target && applicantLoginId
      ? {
          target: {
            ...base.target,
            id: applicantLoginId,
          },
        }
      : {}),
  };
}

/**
 * 구인 실시간완료 목록 — 최종확정 MH 는 원글이 아직 라이브여도 1건씩 노출.
 * @param {Record<string, unknown>[]} list — 전체 jobs (MH 포함)
 * @param {Record<string, unknown>[]} [_archivedOrigins] — 하위호환(미사용)
 * @param {Parameters<typeof mapGuinRealtimeCompleteAdminRow>[2]} deps
 */
export function buildGuinRealtimeCompletePostings(list, _archivedOrigins, deps) {
  const origins = [];
  const originById = new Map();
  for (const j of list) {
    if (!j || j.isMatchHistory === true) continue;
    const src = String(j.matchSourcePage || j.page || '').trim();
    if (src !== '구인') continue;
    if (!isGuinPostingOrigin(j)) continue;
    origins.push(j);
    originById.set(String(j.id || '').trim(), j);
  }

  const postings = [];
  const seenIds = new Set();
  const originsWithCompletedMh = new Set();

  for (const origin of origins) {
    const oid = String(origin.id || '').trim();
    const mhs = findCompletedMhsForOrigin(list, oid);
    if (!mhs.length) continue;
    originsWithCompletedMh.add(oid);
    for (const mh of mhs) {
      const row = mapGuinRealtimeCompleteAdminRow(origin, mh, deps);
      const rowId = String(row.id || '').trim();
      if (rowId && seenIds.has(rowId)) continue;
      if (rowId) seenIds.add(rowId);
      postings.push(row);
    }
  }

  for (const origin of origins) {
    const oid = String(origin.id || '').trim();
    if (originsWithCompletedMh.has(oid)) continue;
    if (!isGuinArchivedForAdmin(origin)) continue;
    const row = mapGuinRealtimeCompleteAdminRow(origin, null, deps);
    const rowId = String(row.id || '').trim();
    if (rowId && seenIds.has(rowId)) continue;
    if (rowId) seenIds.add(rowId);
    postings.push(row);
  }

  return postings;
}
