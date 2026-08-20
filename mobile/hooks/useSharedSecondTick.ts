import { useSyncExternalStore } from 'react';
import { serverNow } from '../services/time/serverClock';

/** 전역 공유 틱. 값은 서버 기준 시각(serverNow). 카드마다 setInterval 두지 않음. */
let tickMs = typeof Date !== 'undefined' ? serverNow() : 0;
let intervalId: number | null = null;
const subscribers = new Set<() => void>();

function tickIntervalMs(): number {
  /** 매칭 30분 카운트다운 — 5초 단위로 리렌더 절감 (발열 최적화) */
  return 5_000;
}

function notify() {
  tickMs = serverNow();
  subscribers.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function armInterval() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible') {
    if (intervalId != null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    return;
  }
  if (intervalId != null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
  /** 화면 켜질 때마다 즉시 현재 시각으로 갱신 — 절전/백그라운드에서 멈춘 타이머 깨어날 때 stale tick 방지 */
  notify();
  intervalId = window.setInterval(notify, tickIntervalMs());
}

function onFocusSync() {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  notify();
}

function subscribe(onStoreChange: () => void) {
  subscribers.add(onStoreChange);
  /** 새 구독자(페이지 전환·카드 mount) 진입 시 즉시 현재 시각으로 갱신 — stale tick 으로 인한 카운트 점프 방지 */
  tickMs = serverNow();
  if (subscribers.size === 1) {
    armInterval();
    document.addEventListener('visibilitychange', armInterval);
    window.addEventListener('focus', onFocusSync);
  }
  return () => {
    subscribers.delete(onStoreChange);
    if (subscribers.size === 0) {
      document.removeEventListener('visibilitychange', armInterval);
      window.removeEventListener('focus', onFocusSync);
      if (intervalId != null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    }
  };
}

function getSnapshot() {
  return tickMs;
}

function getServerSnapshot() {
  return 0;
}

/** 비활성(enabled=false) 구독용 안정 참조 — 매 렌더 새 클로저 생성 방지 */
function noopSubscribe(): () => void {
  return () => {};
}

/** 매칭 30분 카운트다운 전용 — 1초 틱(일반 틱과 분리). 서버 기준 시각. */
let countdownTickMs = typeof Date !== 'undefined' ? serverNow() : 0;
let countdownIntervalId: number | null = null;
const countdownSubscribers = new Set<() => void>();

function notifyCountdown() {
  countdownTickMs = serverNow();
  countdownSubscribers.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function armCountdownInterval() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible') {
    if (countdownIntervalId != null) {
      window.clearInterval(countdownIntervalId);
      countdownIntervalId = null;
    }
    return;
  }
  if (countdownIntervalId != null) {
    window.clearInterval(countdownIntervalId);
    countdownIntervalId = null;
  }
  notifyCountdown();
  countdownIntervalId = window.setInterval(notifyCountdown, countdownTickIntervalMs());
}

function countdownTickIntervalMs(): number {
  /** AI 자동배차(~30초)·진행 협상(30분) MM:SS — 1초 단위 */
  return 1_000;
}

function onCountdownFocusSync() {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  notifyCountdown();
}

function subscribeCountdown(onStoreChange: () => void) {
  countdownSubscribers.add(onStoreChange);
  countdownTickMs = serverNow();
  if (countdownSubscribers.size === 1) {
    armCountdownInterval();
    document.addEventListener('visibilitychange', armCountdownInterval);
    window.addEventListener('focus', onCountdownFocusSync);
  }
  return () => {
    countdownSubscribers.delete(onStoreChange);
    if (countdownSubscribers.size === 0) {
      document.removeEventListener('visibilitychange', armCountdownInterval);
      window.removeEventListener('focus', onCountdownFocusSync);
      if (countdownIntervalId != null) {
        window.clearInterval(countdownIntervalId);
        countdownIntervalId = null;
      }
    }
  };
}

function getCountdownSnapshot() {
  return countdownTickMs;
}

/**
 * @param enabled false 면 틱 구독 안 함(발열·리렌더 절감)
 *
 * 구독 함수는 반드시 안정 참조여야 한다. 인라인 클로저를 넘기면 매 렌더마다
 * useSyncExternalStore 가 재구독 → setInterval 이 매번 clear/재arm 되어
 * 1초가 차기 전에 리셋되며 카운트가 멈추는 현상이 발생한다.
 */
export function useSharedSecondTick(enabled = true): number {
  return useSyncExternalStore(
    enabled ? subscribe : noopSubscribe,
    getSnapshot,
    getServerSnapshot,
  );
}

/** 매칭 카운트다운(MM:SS) — 1초 단위 실시간 갱신 */
export function useMatchCountdownTick(enabled = true): number {
  return useSyncExternalStore(
    enabled ? subscribeCountdown : noopSubscribe,
    getCountdownSnapshot,
    getServerSnapshot,
  );
}

/**
 * 목록·악수 카드는 5초 공유 틱, 상세 모달만 1초.
 * 훅 규칙은 둘 다 호출하되 enabled 로 한쪽만 구독한다.
 */
export function useListSafeCountdownTick(enabled: boolean, precise: boolean): number {
  const coarse = useSharedSecondTick(enabled && !precise);
  const fine = useMatchCountdownTick(enabled && precise);
  return precise ? fine : coarse;
}
