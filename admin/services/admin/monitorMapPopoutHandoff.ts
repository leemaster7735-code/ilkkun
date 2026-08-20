import type { AdminGrade } from '../../types';
import type { AdminSession } from '../adminSession';

const STORAGE_KEY = 'ilkkun_admin_monitor_map_handoff_v1';

type HandoffPayload = {
  adminId: string;
  grade: AdminGrade;
  /** epoch ms — 분리 창이 한 번만 안전하게 열리도록 */
  exp: number;
};

/** 메인 창에서 `window.open` 직전 호출 — 분리 창이 동일 origin에서 세션을 이어받음 */
export function writeMonitorMapPopoutSessionHandoff(session: AdminSession, ttlMs = 180_000): void {
  try {
    const payload: HandoffPayload = {
      adminId: session.adminId,
      grade: session.grade,
      exp: Date.now() + ttlMs,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}

/** 분리 창 부트 시 1회 소비(엄격 모드에서 이중 소비되지 않게 한 번만 유효 세션 반환) */
export function consumeMonitorMapPopoutSessionHandoff(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<HandoffPayload>;
    sessionStorage.removeItem(STORAGE_KEY);
    if (!o.adminId || o.grade == null || typeof o.exp !== 'number') return null;
    if (Date.now() > o.exp) return null;
    return { adminId: o.adminId, grade: o.grade };
  } catch {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
}
