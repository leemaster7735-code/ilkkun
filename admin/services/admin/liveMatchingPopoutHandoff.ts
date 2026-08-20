import type { AdminGrade } from '../../types';
import type { AdminSession } from '../adminSession';

const STORAGE_KEY = 'ilkkun_admin_live_matching_handoff_v1';

type HandoffPayload = {
  adminId: string;
  grade: AdminGrade;
  exp: number;
  variant: 'worker' | 'employer';
};

export function writeLiveMatchingPopoutSessionHandoff(
  session: AdminSession,
  variant: 'worker' | 'employer',
  ttlMs = 180_000,
): void {
  try {
    const payload: HandoffPayload = {
      adminId: session.adminId,
      grade: session.grade,
      exp: Date.now() + ttlMs,
      variant,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function consumeLiveMatchingPopoutSessionHandoff(
  expectedVariant: 'worker' | 'employer',
): { session: AdminSession; variant: 'worker' | 'employer' } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<HandoffPayload>;
    if (!o.adminId || o.grade == null || typeof o.exp !== 'number') {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (Date.now() > o.exp) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    const variant = o.variant === 'employer' ? 'employer' : 'worker';
    if (variant !== expectedVariant) {
      return null;
    }
    sessionStorage.removeItem(STORAGE_KEY);
    return { session: { adminId: o.adminId, grade: o.grade }, variant };
  } catch {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
}
