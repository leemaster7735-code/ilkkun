import { buildSignupRegisteredAddressLine } from '../listing/listingRegistrationMeta';
import {
  loadMemberProfile,
  saveMemberProfile,
  type MemberProfile,
} from './memberProfileStore';
import { resolveEffectiveLoginId } from './memberRepImage';

export type MemberSignupGeo = {
  lat: number;
  lng: number;
};

export type MemberSignupAddressBundle = {
  address: string;
  geo?: MemberSignupGeo;
};

export function parseMemberSignupGeo(
  source: Record<string, unknown> | null | undefined,
): MemberSignupGeo | undefined {
  const g = source?.geo;
  if (!g || typeof g !== 'object') return undefined;
  const lat = Number((g as { lat?: unknown }).lat);
  const lng = Number((g as { lng?: unknown }).lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return { lat, lng };
}

export function memberSignupAddressFromStoredProfile(
  profile: Record<string, unknown> | null | undefined,
  roleHint?: string,
): string {
  return buildSignupRegisteredAddressLine(profile, roleHint);
}

export function memberSignupAddressFromUserInfo(
  info: Record<string, unknown> | null | undefined,
  roleHint?: string,
): string {
  const hint =
    roleHint ||
    String(info?.role || info?.accountType || '').trim() ||
    undefined;
  return buildSignupRegisteredAddressLine(info, hint);
}

export function memberSignupAddressFromProfile(loginId: string): string {
  const lid = resolveEffectiveLoginId(loginId);
  if (!lid) return '';
  try {
    const p = loadMemberProfile(lid);
    if (!p) return '';
    return memberSignupAddressFromStoredProfile(p as unknown as Record<string, unknown>);
  } catch {
    return '';
  }
}

export function memberSignupGeoFromProfile(loginId: string): MemberSignupGeo | undefined {
  const lid = resolveEffectiveLoginId(loginId);
  if (!lid) return undefined;
  try {
    const p = loadMemberProfile(lid);
    if (!p) return undefined;
    return parseMemberSignupGeo(p as unknown as Record<string, unknown>);
  } catch {
    return undefined;
  }
}

function persistSignupAddressToProfileCache(
  lid: string,
  addr: string,
  source: Record<string, unknown> | null | undefined,
  existing: MemberProfile | null,
): void {
  if (!addr) return;
  const biz =
    source?.business && typeof source.business === 'object'
      ? (source.business as { address?: string; number?: string; name?: string; phone?: string })
      : undefined;
  const geo = parseMemberSignupGeo(source);
  const next: MemberProfile = {
    ...(existing || { name: String(source?.name || '') }),
    id: lid,
    address: addr,
    addressMain:
      String(source?.addressMain || existing?.addressMain || '').trim() || undefined,
    detailAddress:
      String(source?.detailAddress || existing?.detailAddress || '').trim() || undefined,
    businessAddressMain:
      String(source?.businessAddressMain || existing?.businessAddressMain || '').trim() ||
      undefined,
    businessDetailAddress:
      String(source?.businessDetailAddress || existing?.businessDetailAddress || '').trim() ||
      undefined,
  };
  if (geo) next.geo = geo;
  if (biz?.address || source?.businessAddressMain || source?.businessDetailAddress) {
    next.business = {
      number: String(biz?.number || existing?.business?.number || '').trim(),
      name: String(biz?.name || existing?.business?.name || '').trim(),
      phone: String(biz?.phone || existing?.business?.phone || '').trim(),
      address: String(biz?.address || addr).trim(),
    };
  }
  saveMemberProfile(lid, next);
}

/** 회원 loginId 기준 가입 주소·좌표 — signup-address API(profile.geo 포함) 우선 */
export async function fetchMemberSignupAddressBundle(
  loginId: string,
): Promise<MemberSignupAddressBundle> {
  const local = memberSignupAddressFromProfile(loginId);
  const localGeo = memberSignupGeoFromProfile(loginId);
  const lid = resolveEffectiveLoginId(loginId);
  if (!lid) return { address: local, geo: localGeo };
  try {
    const { httpClient } = await import('../api/httpClient');
    const { ENDPOINTS } = await import('../api/endpoints');
    const signupRaw = await httpClient<{ address?: string; geo?: MemberSignupGeo }>(
      ENDPOINTS.USERS.SIGNUP_ADDRESS(lid),
      { method: 'GET' },
    );
    let addr = String(signupRaw?.address || '').trim();
    let geo = parseMemberSignupGeo(signupRaw as Record<string, unknown>);
    let profile: Record<string, unknown> | null = signupRaw as Record<string, unknown>;
    if (!addr || !geo) {
      const raw = await httpClient<Record<string, unknown>>(ENDPOINTS.USERS.DETAIL(lid), {
        method: 'GET',
      });
      const detailProfile =
        raw && typeof raw.profile === 'object' && raw.profile
          ? (raw.profile as Record<string, unknown>)
          : raw;
      if (!addr) {
        addr = memberSignupAddressFromUserInfo(detailProfile);
      }
      if (!geo) {
        geo = parseMemberSignupGeo(detailProfile) || geo;
      }
      profile = detailProfile;
    }
    if (addr || geo) {
      persistSignupAddressToProfileCache(
        lid,
        addr || local,
        profile || { address: addr || local, geo },
        loadMemberProfile(lid),
      );
    }
    return {
      address: addr || local,
      geo: geo || localGeo,
    };
  } catch {
    return { address: local, geo: localGeo };
  }
}

/** @deprecated fetchMemberSignupAddressBundle — 좌표가 필요하면 bundle 사용 */
export async function fetchMemberSignupAddress(loginId: string): Promise<string> {
  const bundle = await fetchMemberSignupAddressBundle(loginId);
  return bundle.address;
}
