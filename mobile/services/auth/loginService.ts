/**
 * 서버 로그인 API 호출 (토큰 없이 호출)
 */
import { getApiBaseUrl } from '../api/apiConfig';
import { ENDPOINTS } from '../api/endpoints';
import { UserRole } from '../../types';

export interface LoginRequest {
  username: string;
  password: string;
}

/** 백엔드가 반환할 수 있는 응답 형태 (서버 스펙에 맞게 조정) */
export interface LoginResponse {
  token?: string;
  accessToken?: string;
  userId?: string;
  id?: string;
  name?: string;
  role?: string;
  memberNo?: string;
  tradeName?: string;
  user?: { id: string; name: string; role?: string; memberNo?: string; tradeName?: string };
}

function parseRole(role: string | undefined): UserRole {
  if (!role) return UserRole.WORKER;
  const r = role.toUpperCase();
  if (r === 'ADMIN' || r === 'EMPLOYER' || r === 'WORKER') return r as UserRole;
  if (r === 'ROLE_EMPLOYER' || r.includes('EMPLOYER')) return UserRole.EMPLOYER;
  if (r === 'ROLE_WORKER' || r.includes('WORKER')) return UserRole.WORKER;
  if (r === 'ROLE_ADMIN' || r.includes('ADMIN')) return UserRole.ADMIN;
  return UserRole.WORKER;
}

function safeNormalizePassword(raw: string): string {
  // 모바일 키보드/자동완성에서 들어오는 제로폭/방향제어 문자로 서버 해시 비교가 실패하는 사례 방지
  // 서버 `registrationApi.normalizeLoginPassword` 와 동일 규칙 (끝 공백 제거 포함)
  const s = String(raw ?? '');
  return s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .normalize('NFC')
    .trim();
}

/** 서버 `normalizeLoginId` 와 동일 — 아이디 대소문자·앞뒤 공백 통일 */
function normalizeLoginIdForRequest(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase();
}

function isLoginDebugEnabled(): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem('ilkkun_debug_login') === '1';
  } catch {
    return false;
  }
}

function buildLoginBody(username: string, password: string): string {
  const u = normalizeLoginIdForRequest(username);
  const pw = safeNormalizePassword(password);
  return JSON.stringify({
    username: u,
    loginId: u,
    password: pw,
  });
}

async function postLogin(base: string, path: string, body: string): Promise<Response> {
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const debug = isLoginDebugEnabled();
  if (debug) {
     
    console.log('[ilkkun][login] POST', url);
     
    console.log('[ilkkun][login] BODY', body);
  }
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body,
  });
}

/**
 * 서버 로그인 시도. 성공 시 { token, user } 반환, 실패 시 예외.
 * 1) `POST .../registrations/login` — 가입·승인과 동일 Node upstream (프록시가 `/auth/login` 만 Spring 으로 보낼 때 대비)
 * 2) 404 시 `POST .../auth/login` 폴백
 */
export async function loginWithServer(
  username: string,
  password: string,
): Promise<{
  token: string;
  user: { id: string; name: string; role: UserRole; memberNo?: string; tradeName?: string };
}> {
  const base = getApiBaseUrl().replace(/\/$/, '');
  const body = buildLoginBody(username, password);

  let res: Response;
  try {
    res = await postLogin(base, ENDPOINTS.AUTH.LOGIN, body);
  } catch {
    const isLocal =
      /localhost|127\.0\.0\.1/i.test(base) && !/ilkkun\.store/i.test(base);
    const hint = isLocal
      ? ' 앱이 로컬 API 주소로 연결 중입니다. 운영 APK는 ilkkun.store 로 붙어야 합니다. 최신 APK로 다시 설치해 보세요.'
      : '';
    throw new Error(
      `로그인 서버에 연결할 수 없습니다. 인터넷·VPN을 확인해 주세요.${hint}`,
    );
  }
  if (res.status === 404) {
    try {
      res = await postLogin(base, ENDPOINTS.AUTH.LOGIN_LEGACY, body);
    } catch {
      throw new Error('로그인 서버에 연결할 수 없습니다. 인터넷·VPN을 확인해 주세요.');
    }
  }

  if (!res.ok) {
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        `로그인 서버가 응답하지 않습니다(HTTP ${res.status}). 서버에서 Node API(ilkkun-node, :8888)가 실행 중인지 확인해 주세요.`,
      );
    }
    const err = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
      code?: string;
      reason?: string;
    };
    if (isLoginDebugEnabled()) {
       
      console.log('[ilkkun][login] RES', res.status, err);
    }
    const msg = err.message || err.error || '로그인에 실패했습니다.';
    const e = new Error(msg) as Error & { code?: string; reason?: string };
    if (err.code) e.code = err.code;
    if (err.reason != null) e.reason = err.reason;
    throw e;
  }

  const data: LoginResponse = await res.json();
  if (isLoginDebugEnabled()) {
     
    console.log('[ilkkun][login] RES 200', data);
  }

  const token = data.token ?? data.accessToken ?? '';
  const userObj = data.user;
  const userId = userObj?.id ?? data.userId ?? data.id ?? '';
  const name = userObj?.name ?? data.name ?? username.trim();
  const role = parseRole(userObj?.role ?? data.role);
  const memberNoRaw =
    (userObj as { memberNo?: string } | undefined)?.memberNo ?? (typeof data.memberNo === 'string' ? data.memberNo : undefined);
  const memberNo =
    memberNoRaw !== undefined && memberNoRaw !== null && String(memberNoRaw).trim()
      ? String(memberNoRaw).trim()
      : undefined;
  const tradeNameSrc =
    (userObj as { tradeName?: string } | undefined)?.tradeName ??
    (typeof data.tradeName === 'string' ? data.tradeName : '');
  const tradeName =
    role === UserRole.EMPLOYER && String(tradeNameSrc || '').trim()
      ? String(tradeNameSrc).trim()
      : undefined;

  if (!token) throw new Error('서버에서 토큰을 받지 못했습니다.');

  return {
    token,
    user: {
      id: String(userId),
      name,
      role,
      ...(memberNo ? { memberNo } : {}),
      ...(tradeName ? { tradeName } : {}),
    },
  };
}

/**
 * 세션 저장 전에도 호출 가능 — 로그인 응답에 상호가 없을 때(DB·Spring 로그인 등) GET /users/me 로 보강
 */
export async function fetchEmployerTradeFromMe(bearerToken: string): Promise<string | undefined> {
  const tok = String(bearerToken || '').trim();
  if (!tok) return undefined;
  const base = getApiBaseUrl().replace(/\/$/, '');
  const path = ENDPOINTS.USERS.ME.startsWith('/') ? ENDPOINTS.USERS.ME : `/${ENDPOINTS.USERS.ME}`;
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${tok}`, Accept: 'application/json' },
    });
  } catch {
    return undefined;
  }
  if (!res.ok) return undefined;
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const u = (body.user ?? body.data ?? body) as Record<string, unknown>;
  const b = typeof u.business === 'object' && u.business !== null ? (u.business as Record<string, unknown>) : undefined;
  const candidates = [
    body.tradeName,
    u?.tradeName,
    body.businessName,
    u?.businessName,
    b?.name,
    body.storeName,
    u?.storeName,
    u?.companyName,
    body.companyName,
  ];
  for (const c of candidates) {
    const s = String(c ?? '').trim();
    if (s) return s;
  }
  return undefined;
}
