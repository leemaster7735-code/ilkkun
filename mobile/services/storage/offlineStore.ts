// src/services/storage/offlineStore.ts
const PREFIX = "ilkkun_offline:";
const MAX_BYTES_SOFT_LIMIT = 2_500_000; // localStorage 용량 대비 소프트 제한(대략 2.5MB)

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

function safeJsonStringify(value: unknown): string | null {
  try { return JSON.stringify(value); } catch { return null; }
}

function approxSize(str: string) {
  // 대략적인 바이트 추정(UTF-16이라 정확하진 않지만 충분)
  return str.length * 2;
}

export const offlineStore = {
  get<T>(key: string): { value: T | null; savedAt: number | null } {
    const raw = localStorage.getItem(PREFIX + key);
    const parsed = safeJsonParse<{ v: T; t: number }>(raw);
    if (!parsed) return { value: null, savedAt: null };
    return { value: parsed.v ?? null, savedAt: parsed.t ?? null };
  },

  set(key: string, value: unknown) {
    const payload = safeJsonStringify({ v: value, t: Date.now() });
    if (!payload) return;

    // 너무 커지면 저장 시도하지 않음(앱 안정성 우선)
    if (approxSize(payload) > MAX_BYTES_SOFT_LIMIT) {
      console.warn("offlineStore: payload too large, skip saving:", key);
      return;
    }

    try {
      localStorage.setItem(PREFIX + key, payload);
    } catch (e) {
      // 용량 초과 등 -> 앱 깨지지 않게 처리
      console.warn("offlineStore set failed:", e);
    }
  },

  remove(key: string) {
    localStorage.removeItem(PREFIX + key);
  },

  /**
   * prefix 로 시작하는 모든 캐시 키 일괄 제거.
   *  - PC 웹에는 없는데 APK 단말에 stale cache 가 남아 있어 옛 글이 계속 보이는 케이스 해소용.
   *  - 예: `offlineStore.clearByPrefix('jobs_list_')`
   */
  clearByPrefix(prefix: string): number {
    const fullPrefix = PREFIX + prefix;
    const removed: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(fullPrefix)) removed.push(k);
      }
      for (const k of removed) localStorage.removeItem(k);
    } catch {
      /* private mode 등 무시 */
    }
    return removed.length;
  },
};
