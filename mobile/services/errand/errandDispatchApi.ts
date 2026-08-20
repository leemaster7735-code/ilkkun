/**
 * 심부름 배차 엔진 — 클라이언트 API
 * (GPS · offer/active · reject · accept · inbox)
 */

import { httpClient } from '../api/httpClient';
import { shouldSkipJsErrandDriverLocationPost } from './errandAiNativeRider';

export type ErrandDispatchRunStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ErrandDispatchCandidateRow = {
  driver_login_id: string;
  stage: number;
  source: string;
  distance_m: number | null;
  score: number;
  meta?: Record<string, unknown>;
  created_at?: string;
};

export type ErrandDispatchSnapshot = {
  ok: boolean;
  listingId: string;
  run: {
    id: number;
    status: ErrandDispatchRunStatus;
    candidateCount: number;
    startedAt: string | null;
    completedAt: string | null;
    errorMessage: string | null;
    acceptedDriverLoginId: string | null;
    acceptedAt: string | null;
  };
  candidates: ErrandDispatchCandidateRow[];
};

export type ErrandDispatchOfferSummary = {
  id: number;
  listingId: string;
  runId?: number;
  wave?: number;
  score?: number;
  expiresAt?: string;
  offeredAt?: string;
};

export type ErrandDispatchActiveOfferResponse = {
  ok: boolean;
  offer: ErrandDispatchOfferSummary | null;
  listing: Record<string, unknown> | null;
};

/** UI 리렌더 최소화용 — 변경 시에만 true */
export function errandDispatchSnapshotChanged(
  prev: ErrandDispatchSnapshot | null | undefined,
  next: ErrandDispatchSnapshot | null | undefined,
): boolean {
  if (prev === next) return false;
  if (!prev || !next) return true;
  return errandDispatchSnapshotFingerprint(prev) !== errandDispatchSnapshotFingerprint(next);
}

export function errandDispatchSnapshotFingerprint(s: ErrandDispatchSnapshot): string {
  const r = s.run;
  const top = (s.candidates || []).slice(0, 5).map((c) => `${c.driver_login_id}:${c.stage}:${c.score}`);
  return [
    r.status,
    r.candidateCount,
    r.acceptedDriverLoginId || '',
    r.errorMessage || '',
    top.join('|'),
  ].join('#');
}

export async function fetchErrandDispatchSnapshot(
  listingId: string,
): Promise<ErrandDispatchSnapshot | null> {
  const id = String(listingId || '').trim();
  if (!id) return null;
  try {
    const data = (await httpClient(`/errand/dispatch/${encodeURIComponent(id)}`, {
      method: 'GET',
      retry: true,
    })) as ErrandDispatchSnapshot | { message?: string };
    if (!data || typeof data !== 'object' || !(data as ErrandDispatchSnapshot).ok) {
      return null;
    }
    return data as ErrandDispatchSnapshot;
  } catch (e) {
    const status = (e as { status?: number })?.status;
    if (status === 404) return null;
    return null;
  }
}

export type ErrandDriverLocationBody = {
  lat: number;
  lng: number;
  isOnline?: boolean;
  headingDeg?: number;
  speedMps?: number;
  accuracyM?: number;
  /** true 이면 클라이언트 스로틀 무시 (ON 워밍업 종료·강제 재배차) */
  force?: boolean;
};

/** 기사 GPS POST 성공 시각 — 디버그·중복 탭 참고 */
const DRIVER_LOC_THROTTLE_KEY = 'ilkkun:errandDriverLocAt';

function writeDriverLocThrottleAt(at: number): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(DRIVER_LOC_THROTTLE_KEY, String(at));
  } catch {
    /* ignore */
  }
}

export function clearErrandDriverLocationThrottle(): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(DRIVER_LOC_THROTTLE_KEY);
  } catch {
    /* ignore */
  }
}

export async function postErrandDriverLocation(
  body: ErrandDriverLocationBody,
): Promise<boolean> {
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

  const online = body.isOnline !== false;
  const forceRedispatch = body.force === true;

  if (shouldSkipJsErrandDriverLocationPost(online, forceRedispatch)) {
    return true;
  }

  /**
   * online 하트비트는 항상 서버 upsert — DB updated_at 신선도(MAX_AGE 5분) 유지.
   * (예전 클라이언트 스로틀로 POST 자체를 건너뛰면 Stage1 후보에서 탈락)
   * 재배차 빈도는 서버 15s 슬롯이 제한한다.
   */

  try {
    const data = (await httpClient('/errand/driver/location', {
      method: 'POST',
      body: JSON.stringify({
        lat,
        lng,
        isOnline: online,
        ...(forceRedispatch ? { force: true, forceRedispatch: true } : {}),
        ...(body.headingDeg != null ? { headingDeg: body.headingDeg } : {}),
        ...(body.speedMps != null ? { speedMps: body.speedMps } : {}),
        ...(body.accuracyM != null ? { accuracyM: body.accuracyM } : {}),
      }),
      retry: false,
      /** Native FGS·AI ON 핫패스와 동일 — 무한 대기 금지 */
      timeout: 5_000,
    })) as { ok?: boolean; throttled?: boolean };
    if (data?.ok === true && online) writeDriverLocThrottleAt(Date.now());
    return data?.ok === true;
  } catch (e) {
    const status = (e as { status?: number })?.status;
    if (status === 429) {
      if (online) writeDriverLocThrottleAt(Date.now());
      return true;
    }
    return false;
  }
}

export type ErrandDispatchSelfCheck = {
  reason: string;
  message: string;
  radiusM?: number;
  nearbyCount?: number;
  myCount?: number;
  ageMs?: number;
};

/**
 * 「AI 를 켰는데 배차가 안 온다」 사유 — 판정은 전부 서버(DB)에서 한다.
 * 실패 시 null 이면 화면에 아무 문구도 띄우지 않는다.
 */
export async function fetchErrandDispatchSelfCheck(): Promise<ErrandDispatchSelfCheck | null> {
  try {
    const data = (await httpClient('/errand/dispatch/self-check', {
      method: 'GET',
      retry: false,
      timeout: 5_000,
    })) as { ok?: boolean; reason?: string; message?: string } & Record<string, unknown>;
    if (!data || data.ok !== true || !data.reason) return null;
    return {
      reason: String(data.reason),
      message: String(data.message || ''),
      radiusM: Number(data.radiusM) || undefined,
      nearbyCount: Number(data.nearbyCount) || 0,
      myCount: Number(data.myCount) || 0,
      ageMs: Number(data.ageMs) || 0,
    };
  } catch {
    return null;
  }
}

/** 내 배차 후보 inbox — 스키마 미준비·실패 시 빈 목록 */
export async function fetchErrandDispatchInbox(): Promise<string[]> {
  try {
    const data = (await httpClient('/errand/dispatch/inbox', {
      method: 'GET',
      retry: true,
    })) as { ok?: boolean; listingIds?: unknown };
    if (!data || data.ok !== true || !Array.isArray(data.listingIds)) return [];
    return data.listingIds
      .map((id) => String(id || '').trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** 서버 주도 활성 제안 + listing DTO */
export async function fetchErrandDispatchActiveOffer(): Promise<ErrandDispatchActiveOfferResponse> {
  try {
    const data = (await httpClient('/errand/dispatch/offer/active', {
      method: 'GET',
      retry: true,
    })) as ErrandDispatchActiveOfferResponse;
    if (!data || typeof data !== 'object') {
      return { ok: true, offer: null, listing: null };
    }
    return {
      ok: data.ok !== false,
      offer: data.offer || null,
      listing: data.listing && typeof data.listing === 'object' ? data.listing : null,
    };
  } catch {
    return { ok: true, offer: null, listing: null };
  }
}

/** 제안 거절 — 서버가 다음 웨이브 진행 */
export async function rejectErrandDispatchOffer(input: {
  listingId?: string;
  offerId?: number | string;
}): Promise<{ ok: boolean; status?: number; message?: string }> {
  try {
    const data = (await httpClient('/errand/dispatch/offer/reject', {
      method: 'POST',
      body: JSON.stringify({
        listingId: input.listingId || undefined,
        offerId: input.offerId != null ? input.offerId : undefined,
      }),
      retry: false,
    })) as { ok?: boolean; message?: string };
    return { ok: data?.ok === true, message: data?.message };
  } catch (e) {
    const status = (e as { status?: number })?.status;
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, status, message };
  }
}

/**
 * 서버 offer → 제안 모달용 job (메타 포함)
 */
export function listingFromDispatchOffer(
  listing: Record<string, unknown> | null | undefined,
  offer: ErrandDispatchOfferSummary | null | undefined,
): Record<string, unknown> | null {
  if (!listing || typeof listing !== 'object') return null;
  const id = String(listing.id || offer?.listingId || '').trim();
  if (!id) return null;
  return {
    ...listing,
    id,
    __errandDispatchOfferId: offer?.id ?? null,
    __errandDispatchExpiresAt: offer?.expiresAt ?? null,
    __errandDispatchRunId: offer?.runId ?? null,
    __errandDispatchWave: offer?.wave ?? null,
  };
}

/** 배차 낙관적 수락 — 활성 offer 필수(서버) */
export async function acceptErrandDispatch(listingId: string): Promise<{
  ok: boolean;
  status?: number;
  message?: string;
}> {
  const id = String(listingId || '').trim();
  if (!id) return { ok: false, message: 'listingId required' };
  try {
    const data = (await httpClient('/errand/dispatch/accept', {
      method: 'POST',
      body: JSON.stringify({ listingId: id }),
      retry: false,
    })) as { ok?: boolean; message?: string };
    return { ok: data?.ok === true, message: data?.message };
  } catch (e) {
    const status = (e as { status?: number })?.status;
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, status, message };
  }
}
