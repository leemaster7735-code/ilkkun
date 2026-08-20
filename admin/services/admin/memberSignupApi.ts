/**
 * 모바일 개인/기업 회원가입 신청 — 관리자 API 연동
 * (HTTP 클라이언트: **axios 미사용**, `fetch` + `mergeNodeAdminAuthHeaders` — `services/api/httpClient.ts` 동일)
 *
 * 기본 URL: VITE_ADMIN_API_BASE_URL → VITE_CONFIG_API_BASE_URL → 배포 Node 기본 호스트
 * 선택 인증: VITE_ADMIN_API_BEARER (Bearer 토큰)
 *
 * 서버가 아래 중 하나의 형태로 응답하면 목록을 파싱합니다.
 * - GET {base}/api/admin/signups/pending
 *   → 배열 또는 { items | data | results | signups | members: [...] }
 *
 * 승인/반려 (선택):
 * - POST {base}/api/admin/signups/:id/approve  (body {} )
 * - POST {base}/api/admin/signups/:id/reject   (body { reason } )
 *
 * 각 원소는 camelCase 또는 snake_case 필드를 허용하며, UserRegistrationData 로 정규화합니다.
 */
import type { UserRegistrationData } from '../../types';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';

/** 환경 변수 미지정 시 — HTTPS 페이지에서 mixed-content 차단되지 않도록 본 도메인 기본값 */
export const ILKKUN_DEFAULT_ADMIN_API_ORIGIN = 'https://ilkkun.store';

function envStr(key: string): string {
  const v = (import.meta.env as Record<string, string | undefined>)[key];
  return (v || '').trim();
}

/** `/api` 로 끝나면 관리자 fetch 경로(`/api/admin/...`)와 중복되지 않게 제거 */
export function normalizeAdminApiOrigin(raw: string): string {
  let t = String(raw || '').trim().replace(/\/$/, '');
  if (t.endsWith('/api')) t = t.slice(0, -4).replace(/\/$/, '');
  return t;
}

export function getMemberAdminApiBase(): string {
  if (typeof window !== 'undefined') {
    const h = String(window.location.hostname || '').toLowerCase();
    const port = String(window.location.port || '');
    /** `admin.ilkkun.store` · 로컬 Vite(5174/4174) — 동일 오리진 `/api` → Node (CORS·OTP SMS 회피) */
    if (
      h === 'admin.ilkkun.store' ||
      h.endsWith('.admin.ilkkun.store') ||
      ((h === 'localhost' || h === '127.0.0.1') && (port === '5174' || port === '4174'))
    ) {
      return normalizeAdminApiOrigin(window.location.origin);
    }
  }
  const primary = envStr('VITE_ADMIN_API_BASE_URL');
  if (primary) return normalizeAdminApiOrigin(primary);
  const fallback = envStr('VITE_CONFIG_API_BASE_URL');
  if (fallback) return normalizeAdminApiOrigin(fallback);
  return normalizeAdminApiOrigin(ILKKUN_DEFAULT_ADMIN_API_ORIGIN);
}

export function isMemberSignupApiEnabled(): boolean {
  return getMemberAdminApiBase().length > 0;
}

/** `PATCH /api/admin/members/:loginId/profile` 가 Node에 없을 때(404) — UI에서 배포 안내용 */
export class MemberProfileEndpointMissingError extends Error {
  constructor(message = 'PATCH /api/admin/members/:loginId/profile not available (HTTP 404)') {
    super(message);
    this.name = 'MemberProfileEndpointMissingError';
  }
}

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Node에 해당 GET 라우트가 없으면 404 — 콘솔 노이즈·HTML 응답 방지용으로 null 반환. 401·403은 그대로 throw */
async function fetchJsonUnless404<T>(path: string, init?: RequestInit): Promise<T | null> {
  const base = getMemberAdminApiBase();
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function pick<T extends Record<string, unknown>>(row: T, ...keys: string[]): unknown {
  for (const k of keys) {
    if (k in row && row[k] !== undefined && row[k] !== null) return row[k];
  }
  return undefined;
}

function str(v: unknown, fallback = ''): string {
  if (v === undefined || v === null) return fallback;
  return String(v);
}

function normRole(raw: unknown): 'Worker' | 'Employer' {
  const s = str(raw).toLowerCase();
  if (s === 'employer' || s === 'company' || s === 'corp' || s === 'corporate' || s === '기업') return 'Employer';
  if (s === 'worker' || s === 'personal' || s === 'individual' || s === '개인') return 'Worker';
  if (str(raw) === 'Employer') return 'Employer';
  return 'Worker';
}

function normStatus(raw: unknown): 'Active' | 'Pending' | 'Hold' | 'Withdrawn' {
  const s = str(raw).toLowerCase();
  if (s === 'active' || s === 'approved' || s === '승인') return 'Active';
  if (s === 'withdrawn' || s === 'withdraw' || s === '탈퇴') return 'Withdrawn';
  if (s === 'hold' || s === 'rejected' || s === '반려' || s === '거절') return 'Hold';
  if (s === 'pending' || s === '대기' || s === '신청') return 'Pending';
  if (raw === 'Active' || raw === 'Pending' || raw === 'Hold' || raw === 'Withdrawn') return raw;
  return 'Pending';
}

function parseImages(raw: unknown): UserRegistrationData['images'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out: NonNullable<UserRegistrationData['images']> = {};
  const profile = str(pick(o, 'profile', 'profile_url'));
  const license = str(pick(o, 'license', 'license_url'));
  const alien = str(pick(o, 'alien', 'alien_url'));
  const certificate = str(pick(o, 'certificate', 'healthCert', 'health_cert', 'qualification_url'));
  const businessReg = str(pick(o, 'businessReg', 'business_reg', 'biz_reg_url'));
  const storePhoto = str(pick(o, 'storePhoto', 'store_photo', 'store_url'));
  if (profile) out.profile = profile;
  if (license) out.license = license;
  if (alien) out.alien = alien;
  if (certificate) out.certificate = certificate;
  if (businessReg) out.businessReg = businessReg;
  if (storePhoto) out.storePhoto = storePhoto;
  return Object.keys(out).length ? out : undefined;
}

function parseBusiness(raw: unknown): UserRegistrationData['business'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const number = str(pick(o, 'number', 'biz_no', 'business_number', 'registration_number'));
  const name = str(pick(o, 'name', 'trade_name', 'company_name'));
  const address = str(pick(o, 'address', 'biz_address'));
  const phone = str(pick(o, 'phone', 'biz_phone', 'tel'));
  if (!number && !name && !address && !phone) return undefined;
  return { number, name, address, phone };
}

function parseGeo(raw: unknown): UserRegistrationData['geo'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const lat = Number(pick(o, 'lat', 'latitude'));
  const lng = Number(pick(o, 'lng', 'longitude'));
  if (Number.isNaN(lat) || Number.isNaN(lng)) return undefined;
  const src = str(pick(o, 'source'));
  const source =
    src === 'kakao' || src === 'naver' || src === 'manual' ? (src as 'kakao' | 'naver' | 'manual') : undefined;
  return { lat, lng, ...(source ? { source } : {}) };
}

/** API/DB 한 건을 관리자 화면용 UserRegistrationData 로 변환 */
export function mapRemoteSignupToUserRegistration(row: unknown): UserRegistrationData | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;

  const id = str(pick(r, 'id', 'user_id', 'login_id', 'loginId'));
  if (!id) return null;

  const name = str(pick(r, 'name', 'user_name', 'representative_name', 'ceo_name'));
  const tradeName = str(pick(r, 'tradeName', 'trade_name', 'company_name', 'business_name'));
  const phone = str(pick(r, 'phone', 'mobile', 'tel', 'phone_number'));
  const role = normRole(pick(r, 'role', 'member_type', 'user_type'));
  const status = normStatus(pick(r, 'status', 'signup_status', 'approval_status'));

  const address = str(pick(r, 'address', 'full_address', 'road_address'));
  const dateRaw = pick(r, 'date', 'created_at', 'createdAt', 'registered_at', 'signup_at', 'requested_at');
  const date = dateRaw ? new Date(str(dateRaw)).toISOString() : new Date().toISOString();

  const color = str(pick(r, 'color', 'badge_color'), role === 'Worker' ? 'blue' : 'purple');

  const emailLocal = str(pick(r, 'emailLocal', 'email_local'));
  const emailDomain = str(pick(r, 'emailDomain', 'email_domain'));
  const emailCombined = str(pick(r, 'email', 'email_address'));
  let localFrom = emailLocal;
  let domainFrom = emailDomain;
  if (!localFrom && emailCombined.includes('@')) {
    const [a, b] = emailCombined.split('@');
    localFrom = a.trim();
    domainFrom = b.trim() || 'naver.com';
  }

  const images = parseImages(pick(r, 'images', 'attachments', 'signup_images')) ?? parseImages(r);

  const business =
    parseBusiness(pick(r, 'business', 'biz', 'company')) ??
    (tradeName || str(pick(r, 'business_number'))
      ? {
          number: str(pick(r, 'business_number', 'biz_no')),
          name: tradeName || name,
          address: str(pick(r, 'business_address', 'company_address')),
          phone: str(pick(r, 'business_phone', 'company_phone')) || phone,
        }
      : undefined);

  const out: UserRegistrationData = {
    id,
    memberNo: str(pick(r, 'memberNo', 'member_no', 'member_number')) || undefined,
    name: name || id,
    tradeName: tradeName || undefined,
    phone: phone || '—',
    role,
    address: address || str(pick(r, 'address_line1')) || '—',
    date,
    status,
    color,
    introduction: str(pick(r, 'introduction', 'bio', 'description')) || undefined,
    rejectReason: str(pick(r, 'rejectReason', 'reject_reason', 'hold_reason')) || undefined,
    geo: parseGeo(pick(r, 'geo', 'location', 'coordinates')) ?? undefined,
    images,
    emailLocal: localFrom || undefined,
    emailDomain: domainFrom || undefined,
    registrationNumberFront: str(pick(r, 'registrationNumberFront', 'registration_number_front', 'rrn_front')) || undefined,
    registrationNumberBack: str(pick(r, 'registrationNumberBack', 'registration_number_back', 'rrn_back')) || undefined,
    age: str(pick(r, 'age')) || undefined,
    jobCategory: str(pick(r, 'jobCategory', 'job_category', 'category')) || undefined,
    isForeigner: Boolean(pick(r, 'isForeigner', 'is_foreigner', 'foreigner')),
    addressMain: str(pick(r, 'addressMain', 'address_main', 'road_address_main')) || undefined,
    detailAddress: str(pick(r, 'detailAddress', 'detail_address', 'address_detail')) || undefined,
    certificate1: str(pick(r, 'certificate1', 'certificate_1', 'qualification1')) || undefined,
    certificate2: str(pick(r, 'certificate2', 'certificate_2', 'qualification2')) || undefined,
    business,
    businessAddressMain: str(pick(r, 'businessAddressMain', 'business_address_main')) || undefined,
    businessDetailAddress: str(pick(r, 'businessDetailAddress', 'business_detail_address')) || undefined,
    averageRating:
      pick(r, 'averageRating', 'average_rating') !== undefined
        ? Number(pick(r, 'averageRating', 'average_rating'))
        : undefined,
    reviewCount:
      pick(r, 'reviewCount', 'review_count') !== undefined
        ? Number(pick(r, 'reviewCount', 'review_count'))
        : undefined,
    withdrawReason: str(pick(r, 'withdrawReason', 'withdraw_reason')) || undefined,
    withdrawnAt: str(pick(r, 'withdrawnAt', 'withdrawn_at')) || undefined,
    pointBalanceWon:
      pick(r, 'pointBalanceWon', 'point_balance_won') !== undefined
        ? Math.max(0, Math.floor(Number(pick(r, 'pointBalanceWon', 'point_balance_won')) || 0))
        : undefined,
  };

  return out;
}

/** 모바일 서버 `registration-pending` / `member-directory.pending` 한 건 */
export function mapRegistrationPendingEntry(entry: unknown): UserRegistrationData | null {
  if (!entry || typeof entry !== 'object') return null;
  const e = entry as Record<string, unknown>;
  const requestId = str(pick(e, 'requestId', 'request_id'));
  const loginId = str(pick(e, 'loginId', 'login_id'));
  const profileRaw = pick(e, 'profile');
  if (!profileRaw || typeof profileRaw !== 'object') return null;
  const prof = profileRaw as Record<string, unknown>;
  const merged: Record<string, unknown> = {
    ...prof,
    id: str(pick(prof, 'id')) || loginId,
    date:
      str(pick(e, 'submittedAt', 'submitted_at')) ||
      str(pick(prof, 'date')) ||
      new Date().toISOString(),
  };
  const u = mapRemoteSignupToUserRegistration(merged);
  if (!u) return null;
  return {
    ...u,
    id: u.id || loginId,
    status: 'Pending',
    signupRequestId: requestId || undefined,
  };
}

/** 모바일 서버 `member-directory.approved[]` 한 건 */
export function mapRegistrationApprovedEntry(entry: unknown): UserRegistrationData | null {
  if (!entry || typeof entry !== 'object') return null;
  const e = entry as Record<string, unknown>;
  const loginId = str(pick(e, 'loginId', 'login_id'));
  const userRaw = pick(e, 'user', 'profile');
  if (!userRaw || typeof userRaw !== 'object') return null;
  const merged: Record<string, unknown> = {
    ...(userRaw as Record<string, unknown>),
    id: str(pick(userRaw as Record<string, unknown>, 'id')) || loginId,
    date:
      str(pick(e, 'approvedAt', 'approved_at')) ||
      str(pick(userRaw as Record<string, unknown>, 'date')) ||
      new Date().toISOString(),
  };
  const u = mapRemoteSignupToUserRegistration(merged);
  if (!u) return null;
  const topPb = pick(e, 'pointBalanceWon', 'point_balance_won');
  const serverPb =
    topPb !== undefined && topPb !== null && String(topPb) !== ''
      ? Math.max(0, Math.floor(Number(topPb) || 0))
      : (u.pointBalanceWon ?? 0);
  return { ...u, id: u.id || loginId, pointBalanceWon: serverPb };
}

export type MemberDirectoryFromApi = {
  pending: UserRegistrationData[];
  approved: UserRegistrationData[];
};

/** 모바일 Express `GET /api/admin/member-directory` */
export async function fetchMemberDirectoryFromRegistrationApi(
  signal?: AbortSignal,
): Promise<MemberDirectoryFromApi | null> {
  if (!isMemberSignupApiEnabled()) return null;
  try {
    const json = await fetchJson<Record<string, unknown>>('/api/admin/member-directory', {
      method: 'GET',
      signal,
    });
    const pendingRows = Array.isArray(json.pending) ? json.pending : [];
    const approvedRows = Array.isArray(json.approved) ? json.approved : [];
    const pending = pendingRows
      .map(mapRegistrationPendingEntry)
      .filter(Boolean) as UserRegistrationData[];
    const approved = approvedRows
      .map(mapRegistrationApprovedEntry)
      .filter(Boolean) as UserRegistrationData[];
    return { pending, approved };
  } catch {
    return null;
  }
}

function extractItems(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    const o = json as Record<string, unknown>;
    for (const k of ['items', 'data', 'results', 'list', 'signups', 'members', 'rows']) {
      const v = o[k];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

/**
 * 대기 목록 폴백 경로. 일부 Node 배포에는 `/api/admin/members/pending` 가 없어 404가 나므로
 * `fetchJsonUnless404` 로 호출해 조용히 건너뜁니다. (백엔드 라우터 확인: `signups/pending` 가 더 흔함)
 */
const PENDING_PATHS = ['/api/admin/signups/pending', '/api/admin/members/pending'];

/** 승인 대기(신규가입) 목록 — 전체 필드 포함 권장 */
export async function fetchPendingSignupsFromApi(signal?: AbortSignal): Promise<UserRegistrationData[]> {
  if (!isMemberSignupApiEnabled()) return [];

  const dir = await fetchMemberDirectoryFromRegistrationApi(signal);
  if (dir !== null) return dir.pending;

  try {
    const json = await fetchJson<unknown>('/api/admin/registrations', { method: 'GET', signal });
    const rows = extractItems(json);
    const mapped = rows
      .filter((row) => {
        if (!row || typeof row !== 'object') return false;
        const s = String((row as Record<string, unknown>).status || '').toLowerCase();
        return s === 'pending_review';
      })
      .map(mapRegistrationPendingEntry)
      .filter(Boolean) as UserRegistrationData[];
    return mapped;
  } catch {
    /* fall through */
  }

  let lastErr: Error | null = null;
  for (const path of PENDING_PATHS) {
    try {
      const json = await fetchJsonUnless404<unknown>(path, { method: 'GET', signal });
      if (json === null) continue;
      const rows = extractItems(json);
      const mapped = rows.map(mapRemoteSignupToUserRegistration).filter(Boolean) as UserRegistrationData[];
      /** 대기 목록 엔드포인트 응답은 모두 승인 대기로 간주 */
      return mapped.map((u) => ({ ...u, status: 'Pending' as const }));
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) throw lastErr;
  return [];
}

/**
 * 모바일 Node 가입 건은 `signupRequestId` 없이 목록에 올 수 있습니다(Spring 폴백·구버전 매핑 등).
 * 이 경우 승인이 Spring 으로만 가면 `registration_docs.accounts` 가 비어 모바일 로그인이 영구 실패합니다.
 * GET member-directory / registrations 으로 동일 loginId 의 `requestId` 를 찾습니다.
 */
async function resolveNodeRegistrationRequestId(
  user: UserRegistrationData,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const wantId = String(user.id || '').trim().toLowerCase();
  if (!wantId) return undefined;

  try {
    const json = await fetchJson<Record<string, unknown>>('/api/admin/member-directory', {
      method: 'GET',
      signal,
    });
    const pending = Array.isArray(json.pending) ? json.pending : [];
    for (const row of pending) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      if (String(r.status || '').toLowerCase() !== 'pending_review') continue;
      const lid = String(r.loginId ?? r.login_id ?? '').trim().toLowerCase();
      if (lid === wantId) {
        const rid = String(r.requestId ?? r.request_id ?? '').trim();
        if (rid) return rid;
      }
    }
  } catch {
    /* ignore */
  }

  try {
    const json = await fetchJson<unknown>('/api/admin/registrations', { method: 'GET', signal });
    const rows = extractItems(json);
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      if (String(r.status || '').toLowerCase() !== 'pending_review') continue;
      const lid = String(r.loginId ?? r.login_id ?? '').trim().toLowerCase();
      if (lid === wantId) {
        const rid = String(r.requestId ?? r.request_id ?? '').trim();
        if (rid) return rid;
      }
    }
  } catch {
    /* ignore */
  }

  return undefined;
}

export async function approveSignupRemote(user: UserRegistrationData, signal?: AbortSignal): Promise<void> {
  if (!isMemberSignupApiEnabled()) return;
  let requestId = String(user.signupRequestId || '').trim();
  if (!requestId) {
    requestId = (await resolveNodeRegistrationRequestId(user, signal)) || '';
  }
  if (requestId) {
    await fetchJson(
      `/api/admin/registrations/${encodeURIComponent(requestId)}/approve`,
      { method: 'POST', body: JSON.stringify({}), signal },
    );
    return;
  }
  const userId = user.id;
  const paths = [
    `/api/admin/signups/${encodeURIComponent(userId)}/approve`,
    `/api/admin/members/${encodeURIComponent(userId)}/approve`,
  ];
  let lastErr: Error | null = null;
  for (const path of paths) {
    try {
      await fetchJson(path, { method: 'POST', body: JSON.stringify({}), signal });
      return;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) throw lastErr;
}

export async function rejectSignupRemote(
  user: UserRegistrationData,
  reason: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!isMemberSignupApiEnabled()) return;
  const body = JSON.stringify({ reason: reason.trim(), reject_reason: reason.trim() });
  let requestId = String(user.signupRequestId || '').trim();
  if (!requestId) {
    requestId = (await resolveNodeRegistrationRequestId(user, signal)) || '';
  }
  if (requestId) {
    await fetchJson(
      `/api/admin/registrations/${encodeURIComponent(requestId)}/reject`,
      { method: 'POST', body, signal },
    );
    return;
  }
  const userId = user.id;
  const paths = [
    `/api/admin/signups/${encodeURIComponent(userId)}/reject`,
    `/api/admin/members/${encodeURIComponent(userId)}/reject`,
    `/api/admin/signups/${encodeURIComponent(userId)}/hold`,
  ];
  let lastErr: Error | null = null;
  for (const path of paths) {
    try {
      await fetchJson(path, { method: 'POST', body, signal });
      return;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) throw lastErr;
}

/** UserRegistrationData → 서버 `registration_docs.accounts[loginId].profile` 갱신 본문 */
function buildProfilePatchPayload(user: UserRegistrationData): Record<string, unknown> {
  const profile: Record<string, unknown> = {};
  const setIf = (k: string, v: unknown) => {
    if (v === undefined || v === null) return;
    if (typeof v === 'string' && v.trim() === '') return;
    profile[k] = v;
  };
  /** memberNo 는 빈 문자열이면 절대 보내지 않습니다 (서버가 의도치 않게 발번을 지우는 것을 방지). */
  if (typeof user.memberNo === 'string' && user.memberNo.trim()) {
    profile.memberNo = user.memberNo.trim();
  }
  setIf('name', user.name);
  setIf('phone', user.phone);
  setIf('address', user.address);
  setIf('addressMain', user.addressMain);
  setIf('detailAddress', user.detailAddress);
  setIf('businessAddressMain', user.businessAddressMain);
  setIf('businessDetailAddress', user.businessDetailAddress);
  setIf('introduction', user.introduction);
  setIf('tradeName', user.tradeName);
  setIf('jobCategory', user.jobCategory);
  setIf('age', user.age);
  setIf('role', user.role);
  setIf('status', user.status);
  setIf('registrationNumberFront', user.registrationNumberFront);
  setIf('registrationNumberBack', user.registrationNumberBack);
  setIf('emailLocal', user.emailLocal);
  setIf('emailDomain', user.emailDomain);
  setIf('phoneCarrier', user.phoneCarrier);
  setIf('rejectReason', user.rejectReason);
  setIf('suspendFrom', user.suspendFrom);
  setIf('suspendUntil', user.suspendUntil);
  setIf('withdrawnAt', user.withdrawnAt);
  setIf('withdrawReason', user.withdrawReason);
  if (typeof user.isForeigner === 'boolean') profile.isForeigner = user.isForeigner;
  if (user.business && typeof user.business === 'object') profile.business = user.business;
  if (user.images && typeof user.images === 'object') profile.images = user.images;
  if (user.geo && typeof user.geo === 'object') profile.geo = user.geo;
  return profile;
}

/**
 * 전체회원관리 — 승인된 회원의 프로필(특히 회원번호) 갱신.
 * `PATCH /api/admin/members/:loginId/profile`. 모바일 `enrichUsersMePayload` / `GET /api/jobs` join 이
 * 즉시 이 값을 읽어 회원번호·인증 배지 등이 모바일 화면에 반영됩니다.
 */
export async function updateMemberProfileRemote(
  user: UserRegistrationData,
  options: { assignMemberNoIfMissing?: boolean } = {},
  signal?: AbortSignal,
): Promise<{ memberNo?: string | null } | null> {
  if (!isMemberSignupApiEnabled()) return null;
  const loginId = String(user.id || '').trim();
  if (!loginId) return null;
  const body = JSON.stringify({
    profile: buildProfilePatchPayload(user),
    assignMemberNoIfMissing: Boolean(options.assignMemberNoIfMissing),
  });
  const res = await fetchJsonUnless404<{ memberNo?: string | null }>(
    `/api/admin/members/${encodeURIComponent(loginId)}/profile`,
    { method: 'PATCH', body, signal },
  );
  if (res === null) throw new MemberProfileEndpointMissingError();
  return res;
}

/** 관리자 강제 탈퇴 — `POST /api/admin/members/:loginId/force-withdraw` */
export async function adminForceWithdrawMember(
  loginId: string,
  body: { reason: string; withdrawnAt: string },
  signal?: AbortSignal,
): Promise<void> {
  if (!isMemberSignupApiEnabled()) return;
  const id = encodeURIComponent(String(loginId || '').trim());
  await fetchJson(`/api/admin/members/${id}/force-withdraw`, {
    method: 'POST',
    body: JSON.stringify({
      reason: String(body.reason || '').trim(),
      withdrawnAt: String(body.withdrawnAt || '').trim(),
    }),
    signal,
  });
}

/** 회원 영구 삭제 — `DELETE /api/admin/members/:loginId` (활동중·탈퇴 모두) */
export async function adminDeleteWithdrawnMember(loginId: string, signal?: AbortSignal): Promise<void> {
  if (!isMemberSignupApiEnabled()) return;
  const id = encodeURIComponent(String(loginId || '').trim());
  await fetchJson(`/api/admin/members/${id}`, { method: 'DELETE', signal });
}

export type MemberJoinInfoFromApi = {
  memberNo?: string;
  accountType?: string;
  listingImage?: string;
  images?: NonNullable<UserRegistrationData['images']>;
  name?: string;
  role?: string;
};

/** 매칭상세 — 가입 서류 이미지(사업자등록증·매장사진·증명사진) */
export async function fetchMemberJoinInfo(
  loginId: string,
  signal?: AbortSignal,
): Promise<MemberJoinInfoFromApi | null> {
  if (!isMemberSignupApiEnabled()) return null;
  const id = String(loginId || '').trim();
  if (!id) return null;
  try {
    const json = await fetchJson<Record<string, unknown>>(
      `/api/admin/members/${encodeURIComponent(id)}/join-info`,
      { method: 'GET', signal },
    );
    const imagesRaw = json.images;
    const images =
      imagesRaw && typeof imagesRaw === 'object' && !Array.isArray(imagesRaw)
        ? (imagesRaw as NonNullable<UserRegistrationData['images']>)
        : undefined;
    return {
      memberNo: typeof json.memberNo === 'string' ? json.memberNo : undefined,
      accountType: typeof json.accountType === 'string' ? json.accountType : undefined,
      listingImage: typeof json.listingImage === 'string' ? json.listingImage : undefined,
      images,
      name: typeof json.name === 'string' ? json.name : undefined,
      role: typeof json.role === 'string' ? json.role : undefined,
    };
  } catch {
    return null;
  }
}

/** @deprecated 이름만 유지 — adminDeleteWithdrawnMember 와 동일 */
export const adminDeleteMember = adminDeleteWithdrawnMember;
