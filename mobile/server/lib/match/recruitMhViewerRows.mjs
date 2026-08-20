/**
 * 구인·구직·일당·아르바이트 — 매칭내역(MH) 등록자/신청자 독립 2행 방식.
 *
 * 매칭 신청 시 공통 1행을 공유하지 않고, 각 시점마다 두 행을 저장한다.
 *  - 신청자 행:  id = base            , mhViewerUserId = 신청자 login
 *  - 등록자 행:  id = base + "__own"  , mhViewerUserId = 등록자 login
 * 두 행은 id suffix 로 짝(pair)이며, 취소/확정/확인 시 함께 처리한다.
 *
 * 읽기(`readUserMatchHistoryFromPostgres`)는 scoped 행이면 오직
 * `mhViewerUserId == 로그인 id` 로만 필터 → 등록자 노출이 원글 조인 없이 확정된다.
 */

export const RECRUIT_MH_OWNER_SUFFIX = '__own';

/** 신청자·등록자 두 행 공통 base id (신청자 행 id) */
export function recruitMhPairBaseId(id) {
  const s = String(id || '').trim();
  if (!s) return '';
  return s.endsWith(RECRUIT_MH_OWNER_SUFFIX)
    ? s.slice(0, -RECRUIT_MH_OWNER_SUFFIX.length)
    : s;
}

/** 등록자(mirror) 행 id */
export function recruitMhOwnerRowId(baseId) {
  const base = recruitMhPairBaseId(baseId);
  return base ? `${base}${RECRUIT_MH_OWNER_SUFFIX}` : '';
}

/** 짝을 이루는 두 행 id (신청자 base + 등록자 __own) — 중복 제거 */
export function recruitMhPairRowIds(id) {
  const base = recruitMhPairBaseId(id);
  if (!base) return [];
  return [...new Set([base, recruitMhOwnerRowId(base)])];
}

export function isRecruitMhOwnerRowId(id) {
  return String(id || '').trim().endsWith(RECRUIT_MH_OWNER_SUFFIX);
}

function norm(raw) {
  return String(raw || '').trim().toLowerCase();
}

/** JSON/DB — boolean true 또는 문자열 'true' */
export function isRecruitMhViewerScopedRow(row) {
  if (!row || typeof row !== 'object') return false;
  const v = row.mhViewerScoped;
  return v === true || String(v ?? '').trim().toLowerCase() === 'true';
}

/**
 * scoped 행인데 mhViewerUserId 가 비어 있으면 조회 login id 로 보강.
 * (레거시·부분 저장·SSE mirror 대비 — SQL/legacy 로 이미 본인 행만 걸러진 뒤 호출)
 * @param {Record<string, unknown>} row
 * @param {string} loginId — normalizeLoginId 적용된 값
 */
export function ensureRecruitMhViewerFieldsForLogin(row, loginId) {
  if (!row || typeof row !== 'object' || row.isMatchHistory !== true) return row;
  const uid = norm(loginId);
  if (!uid) return row;

  const id = String(row.id || '').trim();
  const base = recruitMhPairBaseId(id);
  const existing = norm(row.mhViewerUserId);
  const scoped = isRecruitMhViewerScopedRow(row);

  if (!scoped) {
    /** 레거시 단일 행 — scoped 필드 없음 */
    return row;
  }

  if (existing) {
    return {
      ...row,
      mhViewerScoped: true,
      mhViewerUserId: existing,
      mhPairId: row.mhPairId || base || id,
      mhViewerRole:
        row.mhViewerRole ||
        (isRecruitMhOwnerRowId(id) ? 'registrant' : 'applicant'),
    };
  }

  let role = String(row.mhViewerRole || '').trim().toLowerCase();
  if (!role && isRecruitMhOwnerRowId(id)) role = 'registrant';
  if (!role) role = 'applicant';

  const authorUid = norm(
    row.matchOriginAuthorUserId || row.authorUserId || row.userId || row.createdBy,
  );
  const reqUid = norm(row.matchRequesterUserId);

  let viewerId = uid;
  if (role === 'registrant' && authorUid) viewerId = authorUid;
  else if (role === 'applicant' && reqUid) viewerId = reqUid;
  else if (isRecruitMhOwnerRowId(id) && authorUid) viewerId = authorUid;
  else if (!isRecruitMhOwnerRowId(id) && reqUid) viewerId = reqUid;

  return {
    ...row,
    mhViewerScoped: true,
    mhViewerUserId: viewerId,
    mhViewerRole: role,
    mhPairId: base || id,
  };
}

/**
 * 신청자 행에 viewer 스코프 필드 주입.
 * @param {Record<string, unknown>} mh
 * @param {string} applicantLoginId
 */
export function stampApplicantViewerRow(mh, applicantLoginId) {
  const base = recruitMhPairBaseId(mh?.id);
  const applicant = norm(applicantLoginId);
  const row = {
    ...mh,
    id: base || mh?.id,
    mhPairId: base || String(mh?.id || ''),
  };
  if (!applicant) return row;
  return {
    ...row,
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: applicant,
  };
}

/**
 * 신청자 행을 복제해 등록자용 mirror 행 생성.
 * @param {Record<string, unknown>} applicantRow — 이미 stampApplicantViewerRow 적용
 * @param {string} registrantLoginId
 */
export function buildOwnerMirrorRow(applicantRow, registrantLoginId) {
  const base = recruitMhPairBaseId(applicantRow?.id);
  const registrant = norm(registrantLoginId);
  if (!base || !registrant) return null;
  return {
    ...applicantRow,
    id: recruitMhOwnerRowId(base),
    mhViewerScoped: true,
    mhViewerRole: 'registrant',
    mhViewerUserId: registrant,
    mhPairId: base,
  };
}

/**
 * 읽기 쿼리 WHERE 절 — scoped 행은 viewer id 로만, 레거시 행은 기존 넓은 조건.
 * @param {string} legacyClause — 레거시 행용 OR 조건 (괄호 포함)
 */
export function buildRecruitMhVisibilityClause(legacyClause) {
  const scoped = `coalesce(m.body->>'mhViewerScoped', 'false') = 'true'`;
  const viewer = `lower(trim(coalesce(m.body->>'mhViewerUserId', ''))) = $1`;
  /** scoped 등록자 mirror — mhViewerUserId 누락·login 불일치 시 matchOriginAuthorUserId 로 조회 */
  const ownRow = `m.id LIKE '%${RECRUIT_MH_OWNER_SUFFIX}'`;
  const authorViewer = `lower(trim(coalesce(m.body->>'matchOriginAuthorUserId', ''))) = $1`;
  return `(
    (${scoped} AND ${viewer})
    OR (${scoped} AND ${ownRow} AND ${authorViewer})
    OR (${scoped} AND (NOT (${ownRow})) AND ${authorViewer})
    OR ((NOT (${scoped})) AND ${legacyClause})
  )`;
}

/**
 * GET 결과에 신청자 행 + 등록자 __own 이 같이 있으면, 로그인 사용자 행만 남긴다.
 * (등록자 fallback 으로 신청자 행이 따라온 경우 카드 2장 방지)
 * @param {Record<string, unknown>[]} rows
 * @param {string} loginId
 */
export function preferRecruitMhViewerPairRows(rows, loginId) {
  const uid = norm(loginId);
  if (!uid || !Array.isArray(rows) || !rows.length) return rows || [];
  const ids = new Set(
    rows.map((r) => String(r?.id || '').trim()).filter(Boolean),
  );
  return rows.filter((row) => {
    const id = String(row?.id || '').trim();
    if (!id) return true;
    if (isRecruitMhOwnerRowId(id)) return true;
    const ownId = recruitMhOwnerRowId(id);
    if (ownId && ids.has(ownId)) {
      return norm(row.mhViewerUserId) === uid;
    }
    return true;
  });
}
