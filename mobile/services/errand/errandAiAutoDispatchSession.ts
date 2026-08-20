/**
 * 심부름 AI 자동배차 — 세션/영속 상태 (UI·ON 시각만).
 *
 * 배차 규칙(10초 워밍업·5km·거절 2분)은 서버/DB 가 단독 수행한다.
 * 클라이언트의 enabledAtMs 는 「N초 후 배차」표시용이다.
 */

export const ERRAND_AI_AUTO_DISPATCH_LS_KEY = 'errand_ai_auto_dispatch_v2';

/** UI 카운트다운용 — 서버 ERRAND_AI_ONLINE_WARMUP_MS 와 동일 */
export const ERRAND_AI_WARMUP_MS = 10_000;

/** @deprecated 서버 거절 2분이 권위. 클라이언트 dismissed 게이트·세션 쿨다운 */
export const ERRAND_AI_REJECT_REDISPATCH_MS = 120_000;

export type ErrandAiSessionPersisted = {
  enabled: boolean;
  /** AI ON 시각(ms) — 이로부터 10초 후 배차 시작 */
  enabledAtMs: number;
  /** originId → 재배차 가능 시각(ms) */
  rejectUntilByOriginId: Record<string, number>;
  /** 거절·매칭·무응답 직후 전역 배차 재개 시각(ms) — 0 이면 대기 없음 */
  dispatchPausedUntilMs?: number;
};

const DEFAULT_SESSION: ErrandAiSessionPersisted = {
  enabled: false,
  enabledAtMs: 0,
  rejectUntilByOriginId: {},
  dispatchPausedUntilMs: 0,
};

function pruneRejectMap(
  map: Record<string, number>,
  now = Date.now(),
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, until] of Object.entries(map || {})) {
    const oid = String(id || '').trim();
    const t = Number(until);
    if (!oid || !Number.isFinite(t) || t <= now) continue;
    out[oid] = t;
  }
  return out;
}

export function readErrandAiSession(): ErrandAiSessionPersisted {
  if (typeof window === 'undefined') return { ...DEFAULT_SESSION };
  try {
    const raw = window.localStorage.getItem(ERRAND_AI_AUTO_DISPATCH_LS_KEY);
    if (!raw) {
      /** v1 키 마이그레이션 — ON 만 복원, warm-up 은 지금으로 */
      const legacy = window.localStorage.getItem('errand_ai_auto_dispatch');
      if (legacy === '1') {
        return {
          enabled: true,
          enabledAtMs: Date.now(),
          rejectUntilByOriginId: {},
        };
      }
      return { ...DEFAULT_SESSION };
    }
    const parsed = JSON.parse(raw) as Partial<ErrandAiSessionPersisted>;
    return {
      enabled: parsed.enabled === true,
      enabledAtMs: Number(parsed.enabledAtMs) || 0,
      rejectUntilByOriginId: pruneRejectMap(parsed.rejectUntilByOriginId || {}),
      dispatchPausedUntilMs: Number(parsed.dispatchPausedUntilMs) || 0,
    };
  } catch {
    return { ...DEFAULT_SESSION };
  }
}

export function writeErrandAiSession(session: ErrandAiSessionPersisted): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: ErrandAiSessionPersisted = {
      enabled: session.enabled === true,
      enabledAtMs: Number(session.enabledAtMs) || 0,
      rejectUntilByOriginId: pruneRejectMap(session.rejectUntilByOriginId || {}),
      dispatchPausedUntilMs: Number(session.dispatchPausedUntilMs) || 0,
    };
    window.localStorage.setItem(ERRAND_AI_AUTO_DISPATCH_LS_KEY, JSON.stringify(payload));
    /** 구 토글 UI 호환 */
    window.localStorage.setItem('errand_ai_auto_dispatch', payload.enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
}

/** ON 한 뒤 10초 워밍업이 끝났는지 */
export function isErrandAiWarmupReady(session: ErrandAiSessionPersisted, now = Date.now()): boolean {
  if (!session.enabled || !session.enabledAtMs) return false;
  return now - session.enabledAtMs >= ERRAND_AI_WARMUP_MS;
}

/** 워밍업 남은 초(표시용, 0이면 배차 가능) */
export function errandAiWarmupRemainSec(session: ErrandAiSessionPersisted, now = Date.now()): number {
  if (!session.enabled || !session.enabledAtMs) return 0;
  const left = ERRAND_AI_WARMUP_MS - (now - session.enabledAtMs);
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

export function isErrandAiOriginRejectCooling(
  session: ErrandAiSessionPersisted,
  originId: string,
  now = Date.now(),
): boolean {
  const oid = String(originId || '').trim();
  if (!oid) return false;
  const until = Number(session.rejectUntilByOriginId?.[oid] || 0);
  return Number.isFinite(until) && until > now;
}

export function markErrandAiOriginRejected(
  session: ErrandAiSessionPersisted,
  originId: string,
  now = Date.now(),
): ErrandAiSessionPersisted {
  const oid = String(originId || '').trim();
  if (!oid) return session;
  return {
    ...session,
    rejectUntilByOriginId: {
      ...pruneRejectMap(session.rejectUntilByOriginId || {}, now),
      [oid]: now + ERRAND_AI_REJECT_REDISPATCH_MS,
    },
  };
}

/** 거절 직후 전역 대기는 쓰지 않음 — 거절한 origin 만 2분 쿨다운 */
export function markErrandAiDispatchPaused(
  session: ErrandAiSessionPersisted,
  _now = Date.now(),
): ErrandAiSessionPersisted {
  return {
    ...session,
    dispatchPausedUntilMs: 0,
  };
}

export function isErrandAiDispatchPaused(
  session: ErrandAiSessionPersisted,
  now = Date.now(),
): boolean {
  const until = Number(session.dispatchPausedUntilMs || 0);
  return Number.isFinite(until) && until > now;
}

/** OFF→ON — 거절·쿨다운 맵 전부 초기화(10초 워밍업만 적용) */
export function clearErrandAiOriginCoolDownList(): void {
  coolDownListByOriginId.clear();
}

export function sessionOnEnable(now = Date.now()): ErrandAiSessionPersisted {
  clearErrandAiOriginCoolDownList();
  return {
    enabled: true,
    enabledAtMs: now,
    rejectUntilByOriginId: {},
    dispatchPausedUntilMs: 0,
  };
}

export function sessionOnDisable(): ErrandAiSessionPersisted {
  const prev = readErrandAiSession();
  return {
    enabled: false,
    enabledAtMs: 0,
    rejectUntilByOriginId: pruneRejectMap(prev.rejectUntilByOriginId),
  };
}

/** 전역 coolDown — 매칭 취소·거절 후 AI 재스캔 제외 (originId → 재스캔 가능 시각 ms) */
const coolDownListByOriginId = new Map<string, number>();
const COOLDOWN_LIST_MAX = 200;

function pruneCoolDownList(now = Date.now()): void {
  for (const [id, until] of coolDownListByOriginId) {
    if (!Number.isFinite(until) || until <= now) coolDownListByOriginId.delete(id);
  }
  while (coolDownListByOriginId.size > COOLDOWN_LIST_MAX) {
    const oldest = coolDownListByOriginId.keys().next().value as string | undefined;
    if (!oldest) break;
    coolDownListByOriginId.delete(oldest);
  }
}

export function getErrandAiCoolDownList(): ReadonlyMap<string, number> {
  pruneCoolDownList();
  return coolDownListByOriginId;
}

/** 취소·거절 직후 origin 을 coolDownList + session rejectUntil 에 동시 반영 */
export function markErrandAiOriginCoolDown(
  originId: string,
  now = Date.now(),
  ms: number = ERRAND_AI_REJECT_REDISPATCH_MS,
): ErrandAiSessionPersisted {
  const oid = String(originId || '').trim();
  if (!oid) return readErrandAiSession();
  const until = now + ms;
  coolDownListByOriginId.set(oid, until);
  pruneCoolDownList(now);
  const session = markErrandAiOriginRejected(readErrandAiSession(), oid, now);
  writeErrandAiSession(session);
  return session;
}

export function isErrandAiOriginInCoolDownList(
  originId: string,
  now = Date.now(),
): boolean {
  const oid = String(originId || '').trim();
  if (!oid) return false;
  pruneCoolDownList(now);
  const until = coolDownListByOriginId.get(oid) || 0;
  if (Number.isFinite(until) && until > now) return true;
  return isErrandAiOriginRejectCooling(readErrandAiSession(), oid, now);
}
