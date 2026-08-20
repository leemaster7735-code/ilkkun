/**
 * 실시간관제 지도 — 출발/도착 뱃지 팝업 상태(새로고침·데이터 갱신 후에도 동일 지점 재오픈)
 * `localStorage` 사용: 동일 탭 F5뿐 아니라 브라우저에 따라 session 소실 시에도 복원 가능
 */
const STORAGE_KEY = 'ilkkun_monitor_match_endpoint_popup_v1';
const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export type PersistedMatchEndpointPopup = {
  v: 1;
  kind: 'match-endpoint';
  role: '출발' | '도착';
  /** `matchEndpointCoordKey`와 동일 규칙 */
  coordKey: string;
};

export function persistMatchEndpointPopup(role: '출발' | '도착', coordKey: string): void {
  try {
    const payload: PersistedMatchEndpointPopup = { v: 1, kind: 'match-endpoint', role, coordKey };
    storage()?.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function readPersistedMatchEndpointPopup(): PersistedMatchEndpointPopup | null {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as PersistedMatchEndpointPopup;
    if (o?.v !== 1 || o.kind !== 'match-endpoint' || (o.role !== '출발' && o.role !== '도착') || !o.coordKey) {
      return null;
    }
    return o;
  } catch {
    return null;
  }
}

export function clearPersistedMatchEndpointPopup(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** 다른 마커로 옮길 때는 취소, 실제로 닫힐 때만 session 정리 */
export function createMatchEndpointCloseDebounce(
  clearStorage: () => void,
  ms = 120,
): { schedule: () => void; cancel: () => void } {
  let t: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule: () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        t = null;
        clearStorage();
      }, ms);
    },
    cancel: () => {
      if (t) {
        clearTimeout(t);
        t = null;
      }
    },
  };
}
