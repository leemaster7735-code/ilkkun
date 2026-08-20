/**
 * 구인·4메뉴 원글 등록자(소유자) login id — 메뉴 격리 후에도
 * MH.matchOriginAuthorUserId · SQL owner EXISTS · 목록 필터가 동일 규칙을 쓰도록 통일.
 */

export function normalizeRecruitOwnerLoginId(raw) {
  return String(raw || '').trim().toLowerCase();
}

/** 원글 body 에서 등록자 login id 후보 (레거시 필드 포함) */
export function collectOriginOwnerLoginIds(origin) {
  if (!origin || typeof origin !== 'object') return [];
  const ids = [
    origin.authorUserId,
    origin.userId,
    origin.createdBy,
    origin.authorLoginId,
    origin.loginId,
  ];
  return [...new Set(ids.map(normalizeRecruitOwnerLoginId).filter(Boolean))];
}

/**
 * memberNo 만 있는 레거시 원글 → 승인 계정 맵에서 login id 역조회.
 * @param {Record<string, unknown>} origin
 * @param {{ getApprovedMemberNoByLoginIdMap?: () => Promise<Record<string, string>> }} deps
 */
export async function resolveOriginOwnerLoginId(origin, deps = {}) {
  const direct = collectOriginOwnerLoginIds(origin);
  if (direct.length) return direct[0];

  const memberNo = String(origin?.memberNo || origin?.authorMemberNo || '').trim();
  if (!memberNo || typeof deps.getApprovedMemberNoByLoginIdMap !== 'function') return '';

  try {
    const map = await deps.getApprovedMemberNoByLoginIdMap();
    if (!map || typeof map !== 'object') return '';
    for (const [loginId, mn] of Object.entries(map)) {
      if (String(mn || '').trim() === memberNo) {
        return normalizeRecruitOwnerLoginId(loginId);
      }
    }
  } catch {
    /* ignore */
  }
  return '';
}

/**
 * 원글에 소유자 login id 가 비어 있으면 memberNo 역조회 등으로 채움.
 * @param {Record<string, unknown>} origin
 * @param {{ getApprovedMemberNoByLoginIdMap?: () => Promise<Record<string, string>> }} deps
 */
export async function ensureOriginOwnerFields(origin, deps = {}) {
  if (!origin || typeof origin !== 'object') return origin;
  const existing = collectOriginOwnerLoginIds(origin);
  const loginId = existing[0] || (await resolveOriginOwnerLoginId(origin, deps));
  if (!loginId) return origin;
  return {
    ...origin,
    userId: String(origin.userId || loginId).trim() || loginId,
    authorUserId: String(origin.authorUserId || loginId).trim() || loginId,
    authorLoginId: String(origin.authorLoginId || loginId).trim() || loginId,
    loginId: String(origin.loginId || loginId).trim() || loginId,
  };
}

/** MH 행·원글에서 등록자 스냅샷용 login id (동기) */
export function pickOriginOwnerLoginIdForMhStamp(origin) {
  if (!origin || typeof origin !== 'object') return '';
  return (
    collectOriginOwnerLoginIds(origin)[0] ||
    normalizeRecruitOwnerLoginId(origin.authorUserId || origin.userId || origin.createdBy)
  );
}

/**
 * 구인 POST/PATCH — jobsRoutes 와 동일한 소유자·회원 메타 주입.
 * @param {string} loginId — Bearer login id (normalized)
 * @param {Record<string, unknown>} payload
 * @param {{ getMemberJoinInfoByLoginId?: (id: string) => Promise<Record<string, unknown>|null> }} registrationApi
 */
export async function buildGuinPostingOwnerFields(loginId, payload, registrationApi) {
  const uid = normalizeRecruitOwnerLoginId(
    payload?.userId || payload?.authorUserId || loginId,
  );
  let serverFill = null;
  if (uid && registrationApi?.getMemberJoinInfoByLoginId) {
    try {
      serverFill = await registrationApi.getMemberJoinInfoByLoginId(uid);
    } catch {
      /* ignore */
    }
  }
  const memberNo = String(
    payload?.memberNo || payload?.authorMemberNo || serverFill?.memberNo || '',
  ).trim();
  const accountType = String(
    payload?.authorAccountType || serverFill?.accountType || '',
  ).trim();
  return {
    userId: uid,
    authorUserId: uid,
    authorLoginId: loginId,
    loginId,
    ...(memberNo ? { memberNo, authorMemberNo: memberNo } : {}),
    ...(accountType ? { authorAccountType: accountType } : {}),
  };
}

/** in-memory MH 가시성 — 원글 풀에 있을 때 등록자 판정 */
export function originOwnerLoginMatches(origin, loginId) {
  const uid = normalizeRecruitOwnerLoginId(loginId);
  if (!uid || !origin) return false;
  return collectOriginOwnerLoginIds(origin).includes(uid);
}
