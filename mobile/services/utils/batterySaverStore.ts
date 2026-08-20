/**
 * 배터리 절전 모드 — 폴링 간격 확대·불필요한 갱신 억제.
 * AI 장시간 ON·저배터리 시 자동으로 켜져 발열을 줄인다.
 */

let batterySaverEnabled = false;
let longRunAiSaver = false;
let lowBatterySaver = false;
const listeners = new Set<() => void>();

function recompute(): void {
  const next = longRunAiSaver || lowBatterySaver;
  if (next === batterySaverEnabled) return;
  batterySaverEnabled = next;
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

/** 수동/레거시 — true 면 강제 ON, false 면 자동 플래그만으로 재계산 */
export function setBatterySaver(enabled: boolean): void {
  if (enabled) {
    longRunAiSaver = true;
  } else {
    longRunAiSaver = false;
  }
  recompute();
}

/** 심부름 AI 장시간 구동 — ON 후 N분 경과 시 호출 */
export function setErrandAiLongRunBatterySaver(enabled: boolean): void {
  longRunAiSaver = !!enabled;
  recompute();
}

/** Battery Status API 또는 추정 — 저배터리 */
export function setLowBatterySaver(enabled: boolean): void {
  lowBatterySaver = !!enabled;
  recompute();
}

export function isBatterySaverEnabled(): boolean {
  return batterySaverEnabled;
}

/** 절전 모드 시 폴링 주기 배수 (1→3배) */
export function getBatterySaverMultiplier(): number {
  return batterySaverEnabled ? 3 : 1;
}

export function subscribeBatterySaver(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

let batteryListenStarted = false;
let batteryCleanup: (() => void) | null = null;

/** 앱 기동 시 1회 — 배터리 30% 미만이면 절전 */
export function startBatterySaverAutoDetect(): () => void {
  if (batteryListenStarted || typeof navigator === 'undefined') return () => {};
  batteryListenStarted = true;
  let cancelled = false;
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{
      level: number;
      charging: boolean;
      addEventListener: (type: string, fn: () => void) => void;
      removeEventListener: (type: string, fn: () => void) => void;
    }>;
  };
  if (typeof nav.getBattery !== 'function') {
    batteryListenStarted = false;
    return () => {};
  }

  void nav.getBattery().then((bat) => {
    if (cancelled) return;
    const sync = () => {
      if (cancelled) return;
      const low = !bat.charging && bat.level > 0 && bat.level <= 0.3;
      setLowBatterySaver(low);
    };
    sync();
    bat.addEventListener('levelchange', sync);
    bat.addEventListener('chargingchange', sync);
    batteryCleanup = () => {
      bat.removeEventListener('levelchange', sync);
      bat.removeEventListener('chargingchange', sync);
    };
  });

  return () => {
    cancelled = true;
    batteryCleanup?.();
    batteryCleanup = null;
    batteryListenStarted = false;
    setLowBatterySaver(false);
  };
}
