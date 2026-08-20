/**
 * 인증·권한 순수 함수 — 로그인 ID 정규화, 소유자 판정, 관리자 검증 등.
 */
import { bearerMemberNoMatchesJob } from './purgeByListingReceiptAuth.mjs';

export function normalizeLoginId(id) {
  return String(id || '').trim().toLowerCase();
}

export function hasNonEmptyText(v) {
  return String(v ?? '').trim() !== '';
}

/** jobs 소유자 후보(레거시 포함): userId/authorUserId/authorLoginId/loginId/createdBy */
export function jobOwnerCandidates(job) {
  const values = [
    job?.userId,
    job?.authorUserId,
    job?.authorLoginId,
    job?.loginId,
    job?.createdBy,
  ];
  if (job?.isMatchHistory === true) {
    values.push(job?.matchRequesterUserId);
    values.push(job?.matchRequesterLoginId);
    values.push(job?.matchOriginAuthorUserId);
    values.push(job?.mhViewerUserId);
  }
  return [...new Set(values.map((v) => normalizeLoginId(String(v ?? ''))).filter(Boolean))];
}

/** 업데이트 이전 레거시 jobs: userId/authorUserId 둘 다 비어 있어 소유권 판정 불가 */
export function isLegacyOwnerMissingJob(job) {
  return !hasNonEmptyText(job?.userId) && !hasNonEmptyText(job?.authorUserId);
}

/**
 * 콤마 구분 로그인 아이디 — jobs 수정·삭제 / 커뮤니티 글 삭제 시 본인 소유와 무관하게 허용(임시·운영 정책용).
 * `ILKKUN_FULL_OWNER_BYPASS_LOGIN_IDS` 또는 `ILKKUN_JOB_FULL_ACCESS_LOGIN_IDS`(하위 호환)
 */
export function loginIdHasFullOwnerBypass(loginId) {
  const uid = normalizeLoginId(String(loginId ?? ''));
  if (!uid) return false;
  const raw = String(
    process.env.ILKKUN_FULL_OWNER_BYPASS_LOGIN_IDS || process.env.ILKKUN_JOB_FULL_ACCESS_LOGIN_IDS || '',
  ).trim();
  if (!raw) return false;
  const set = new Set(
    raw
      .split(',')
      .map((s) => normalizeLoginId(String(s)))
      .filter(Boolean),
  );
  return set.has(uid);
}

function readAdminRequestToken(req) {
  const auth = String(req.headers.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const xh = String(
    req.headers['x-ilkkun-admin-token'] ||
      req.headers['x-ilkkun-admin'] ||
      req.headers['x-admin-token'] ||
      req.headers['x-admin-authorization'] ||
      '',
  ).trim();
  return bearer || xh;
}

/** `requireAdminApi`와 동일한 Bearer / x-헤더 — 미들웨어 없이 쓰기 권한만 판별 */
export function isAdminBearerRequest(req) {
  const token = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();
  if (!token) return false;
  return readAdminRequestToken(req) === token;
}

/** ILKKUN_ADMIN_TOKEN 이 설정된 경우에만 검사. PC 관리 페이지·curl 에 Authorization: Bearer <토큰> */
export function requireAdminApi(req, res, next) {
  const token = String(process.env.ILKKUN_ADMIN_TOKEN || '').trim();
  if (!token) return next();
  if (readAdminRequestToken(req) === token) return next();
  res.status(403).json({ message: '관리자 토큰이 필요합니다.' });
}

/**
 * jobs 수정·삭제 권한: 본인 일치 → OK, ILKKUN_ADMIN_TOKEN 일치(Bearer)·x-헤더 → OK,
 * ILKKUN_JOB_FULL_ACCESS_LOGIN_IDS 에 포함된 회원 로그인 → OK,
 * 업데이트 이전 레코드(소유자 ID 없음)·개발 완화 → ILKKUN_RELAX_OWNER_CHECK=1 또는 NODE_ENV=development 일 때 허용
 * @param {object} opts
 * @param {string} opts.loginId
 * @param {object} opts.job
 * @param {import('express').Request} opts.req
 * @param {string} [opts.routeLabel]
 * @param {string} [opts.bearerMemberNo]
 */
export function assertJobWriteAllowed({ loginId, job, req, routeLabel, bearerMemberNo }) {
  const rawLogin = loginId;
  const uid = normalizeLoginId(String(loginId ?? ''));
  const owners = jobOwnerCandidates(job);
  const owner = owners[0] || '';
  if (String(process.env.ILKKUN_DEBUG_JOB_AUTH || '').trim() === '1') {
    console.log('[job-auth] pre-compare (types)', {
      route: routeLabel || '?',
      jobId: job?.id,
      typeof_loginId: typeof rawLogin,
      typeof_job_userId: typeof job?.userId,
      typeof_job_authorUserId: typeof job?.authorUserId,
      string_loginId_after_String: String(rawLogin ?? ''),
      ownerCandidates: owners,
      normalizedBearer: uid || '(empty)',
      normalizedOwner: owner || '(empty)',
      equal_after_normalize: uid !== '' && owners.includes(uid),
    });
  }
  if (uid && owners.includes(uid)) return { allowed: true, mode: 'owner' };
  if (bearerMemberNo && bearerMemberNoMatchesJob(job, bearerMemberNo)) {
    return { allowed: true, mode: 'member_no' };
  }
  if (isAdminBearerRequest(req)) return { allowed: true, mode: 'admin_token' };
  if (loginIdHasFullOwnerBypass(loginId)) return { allowed: true, mode: 'admin_login_ids' };
  const relax =
    String(process.env.ILKKUN_RELAX_OWNER_CHECK || '').trim() === '1' ||
    String(process.env.ILKKUN_RELAX_JOB_OWNER_CHECK || '').trim() === '1' ||
    String(process.env.NODE_ENV || '').trim() === 'development';
  if (!owner && relax) return { allowed: true, mode: 'legacy_relax' };
  console.log('[403-debug] jobs write denied — compare bearer vs stored owner fields', {
    route: routeLabel || '?',
    jobId: job?.id,
    typeof_loginId: typeof loginId,
    typeof_job_userId: typeof job?.userId,
    typeof_job_authorUserId: typeof job?.authorUserId,
    bearerLoginId: loginId,
    bearerNormalized: uid || '(empty)',
    jobUserId: job?.userId ?? '(missing)',
    jobAuthorUserId: job?.authorUserId ?? '(missing)',
    jobAuthorLoginId: job?.authorLoginId ?? '(missing)',
    ownerCandidates: owners,
    normalizedOwner: owner || '(empty)',
    sameString: uid !== '' && owners.includes(uid),
    isAdminBearer: isAdminBearerRequest(req),
    legacyRelaxWouldApplyIfNoOwner: relax,
  });
  return { allowed: false, mode: 'denied' };
}

/** 커뮤니티 글: authorLoginId 기준(SNS 본문 authorId 필드명은 아님) */
/**
 * @param {string} loginId
 * @param {object} deps
 * @param {(lid: string) => Promise<{memberNo?: string}>} deps.getMemberJoinInfoByLoginId
 */
export async function resolveBearerMemberNo(loginId, deps) {
  const lid = normalizeLoginId(String(loginId || ''));
  if (!lid) return '';
  try {
    const info = await deps.getMemberJoinInfoByLoginId(lid);
    return String(info?.memberNo || '').trim();
  } catch {
    return '';
  }
}

export function assertCommunityPostOwnerDeleteAllowed({ loginId, authorLoginIdRaw, req, routeLabel }) {
  const uid = normalizeLoginId(String(loginId ?? ''));
  const author = normalizeLoginId(String(authorLoginIdRaw ?? ''));
  if (author && uid && author === uid) return { allowed: true, mode: 'owner' };
  if (isAdminBearerRequest(req)) return { allowed: true, mode: 'admin' };
  if (loginIdHasFullOwnerBypass(loginId)) return { allowed: true, mode: 'admin_login_ids' };
  const relax =
    String(process.env.ILKKUN_RELAX_OWNER_CHECK || '').trim() === '1' ||
    String(process.env.ILKKUN_RELAX_JOB_OWNER_CHECK || '').trim() === '1' ||
    String(process.env.NODE_ENV || '').trim() === 'development';
  if (!author && relax) return { allowed: true, mode: 'legacy_relax' };
  console.log('[403-debug] community delete denied — compare bearer vs post.authorLoginId', {
    route: routeLabel || '?',
    typeof_loginId: typeof loginId,
    typeof_authorLoginIdRaw: typeof authorLoginIdRaw,
    bearerLoginId: loginId,
    bearerNormalized: uid || '(empty)',
    postAuthorLoginIdRaw: authorLoginIdRaw ?? '(missing)',
    postAuthorNormalized: author || '(empty)',
    sameString: author !== '' && uid !== '' && author === uid,
    isAdminBearer: isAdminBearerRequest(req),
  });
  return { allowed: false, mode: 'denied' };
}
