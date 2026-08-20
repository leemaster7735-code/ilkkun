import { isRealtimePushEnabled } from '../api/apiConfig';
import {
  ensureAppForegroundListeners,
  isAppForeground,
  subscribeAppForeground,
} from './appForegroundState';

export type RealtimeEventName = string;

export type RealtimeEvent<TPayload = any> = {
  name: RealtimeEventName;
  payload: TPayload;
  ts: number;
};

export type RealtimeHandler<TPayload = any> = (event: RealtimeEvent<TPayload>) => void;

type SubscribeReturn = { unsubscribe: () => void };

/** 재연결 backoff — 최소 2초(포그라운드 kick 포함), 최대 15초 */
const SSE_RECONNECT_BASE_MS = 2_000;
const SSE_RECONNECT_MAX_MS = 15_000;
const SSE_FOREGROUND_KICK_MIN_MS = 2_000;

/**
 * 끊김 grace(ms) — EventSource 가 잠깐 재연결(모바일 백그라운드 복귀·LTE/WiFi
 * 핸드오프·NAT idle)하는 동안에도 소비자(폴링 게이트·연결 표시)에게는 "연결됨"으로
 * 보고한다. 이 grace 안에 재연결이 끝나면 폴링이 켜졌다 꺼지는 깜빡임이 사라진다.
 * grace 를 넘겨 정말 끊긴 경우에만 false 로 전환 → 그때 폴백 폴링이 동작.
 */
const SSE_DISCONNECT_GRACE_MS = 9_000;

/** SSE(EventSource) 실시간 연결 싱글턴 */
export class RealtimeClient {
  private es: EventSource | null = null;
  private sseUrl: string | null = null;
  private isManuallyClosed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private handlers = new Map<RealtimeEventName, Set<RealtimeHandler>>();
  private _sseConnected = false;
  private activeRefCount = 0;
  /** onerror 이후 재연결 시도 중 — 이 시각 전까지는 "연결됨"으로 간주(깜빡임 방지) */
  private graceUntil = 0;
  private envListenersInstalled = false;
  /** 백그라운드 idle — 재연결·EventSource 오픈 금지(Phase 0) */
  private backgroundIdle = false;
  private foregroundUnsub: (() => void) | null = null;
  private sseGateListeners = new Set<(connected: boolean) => void>();
  private sseGateTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * EventSource OPEN — 폴링 게이트가 읽는 값.
   * 재연결 grace 동안에도 true 로 유지하여 폴링 on/off 깜빡임을 막는다.
   */
  get isSseConnected(): boolean {
    if (this._sseConnected && this.es?.readyState === EventSource.OPEN) return true;
    /** 수동 종료가 아니고, 재연결 grace 안이며, 재연결 스케줄이 살아있으면 연결로 간주 */
    if (
      !this.isManuallyClosed &&
      this.sseUrl &&
      Date.now() < this.graceUntil
    ) {
      return true;
    }
    return false;
  }

  private static _instance: RealtimeClient | null = null;
  static get instance(): RealtimeClient {
    if (!RealtimeClient._instance) RealtimeClient._instance = new RealtimeClient();
    return RealtimeClient._instance;
  }

  /** SSE 폴링 게이트 — 연결·grace 만료 시 리스너 호출 */
  subscribeSseGate(listener: (connected: boolean) => void): () => void {
    this.sseGateListeners.add(listener);
    listener(this.isSseConnected);
    return () => {
      this.sseGateListeners.delete(listener);
    };
  }

  private emitSseGate(): void {
    const connected = this.isSseConnected;
    for (const listener of Array.from(this.sseGateListeners)) {
      try {
        listener(connected);
      } catch {
        /* ignore */
      }
    }
  }

  private scheduleSseGateEmitAfterGrace(): void {
    if (this.sseGateTimer != null) {
      clearTimeout(this.sseGateTimer);
      this.sseGateTimer = null;
    }
    const delay = Math.max(0, this.graceUntil - Date.now()) + 50;
    this.sseGateTimer = setTimeout(() => {
      this.sseGateTimer = null;
      this.emitSseGate();
    }, delay);
  }

  /**
   * 백그라운드 복귀·네트워크 복구 시 즉시 재연결(backoff 대기 없이).
   * 모바일에서 탭 전환 후 돌아오면 곧바로 연결되어 "끊김"으로 보이는 시간을 없앤다.
   */
  private releaseForBackgroundIdle() {
    if (this.activeRefCount <= 0 || !this.sseUrl) return;
    this.backgroundIdle = true;
    this.disconnectSseOnly();
  }

  private lastForegroundKickMs = 0;

  private kickForegroundReconnect() {
    if (!isAppForeground()) return;
    if (this.isManuallyClosed || !this.sseUrl) return;
    if (this.activeRefCount <= 0) return;
    this.backgroundIdle = false;
    if (this.es && this.es.readyState === EventSource.OPEN) return;
    const now = Date.now();
    /** focus/online 연타로 0ms 재연결 thrash 방지 */
    if (now - this.lastForegroundKickMs < SSE_FOREGROUND_KICK_MIN_MS) {
      if (this.reconnectTimer != null) return;
      const wait = SSE_FOREGROUND_KICK_MIN_MS - (now - this.lastForegroundKickMs);
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.kickForegroundReconnect();
      }, Math.max(200, wait));
      return;
    }
    this.lastForegroundKickMs = now;
    if (this.reconnectTimer != null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    /** attempt 를 0으로 리셋하지 않음 — 연속 실패 시 backoff 유지 */
    this.connectSse(this.sseUrl, { skipRefCount: true });
  }

  private installEnvironmentListeners() {
    if (this.envListenersInstalled || typeof window === 'undefined') return;
    this.envListenersInstalled = true;
    ensureAppForegroundListeners();

    const onForegroundChange = (fg: boolean) => {
      if (fg) this.kickForegroundReconnect();
      else this.releaseForBackgroundIdle();
    };

    this.foregroundUnsub = subscribeAppForeground(onForegroundChange);

    window.addEventListener('online', this.onOnlineReconnect);
    window.addEventListener('focus', this.onWindowFocusReconnect);
  }

  private readonly onOnlineReconnect = () => this.kickForegroundReconnect();
  private readonly onWindowFocusReconnect = () => this.kickForegroundReconnect();

  connectSse(streamUrl: string, opts?: { skipRefCount?: boolean }) {
    if (!isRealtimePushEnabled()) return;
    if (!opts?.skipRefCount) {
      this.activeRefCount += 1;
    }
    this.installEnvironmentListeners();
    this.sseUrl = streamUrl;
    this.isManuallyClosed = false;

    /** Phase 0 — 백그라운드 idle: URL 만 기억하고 소켓은 열지 않음 */
    if (!isAppForeground()) {
      this.backgroundIdle = true;
      this.disconnectSseOnly();
      return;
    }
    this.backgroundIdle = false;

    if (
      this.es &&
      this.sseUrl === streamUrl &&
      this.es.readyState !== EventSource.CLOSED
    ) {
      return;
    }

    this.disconnectSseOnly();

    try {
      this.es = new EventSource(streamUrl);
      this.es.onmessage = (ev) => {
        this.reconnectAttempt = 0;
        try {
          const data = JSON.parse(String(ev.data));
          if (data && typeof data.name === 'string') {
            this.emit(data.name, data.payload);
          }
        } catch {
          /* ignore malformed */
        }
      };
      this.es.onerror = () => {
        this._sseConnected = false;
        if (this.isManuallyClosed) return;
        /** grace 시작 — 이 시간 안에 재연결되면 소비자는 끊김을 못 느낌 */
        this.graceUntil = Date.now() + SSE_DISCONNECT_GRACE_MS;
        this.disconnectSseOnly();
        this.scheduleSseReconnect();
        this.scheduleSseGateEmitAfterGrace();
      };
      this.es.onopen = () => {
        this.reconnectAttempt = 0;
        this._sseConnected = true;
        this.graceUntil = 0;
        this.emitSseGate();
      };
    } catch {
      this.es = null;
      this.graceUntil = Date.now() + SSE_DISCONNECT_GRACE_MS;
      this.scheduleSseReconnect();
    }
  }

  private scheduleSseReconnect() {
    if (this.isManuallyClosed || !this.sseUrl) return;
    if (this.backgroundIdle || !isAppForeground()) return;
    if (this.reconnectTimer != null) return;
    const delay = Math.min(
      SSE_RECONNECT_BASE_MS * 2 ** this.reconnectAttempt,
      SSE_RECONNECT_MAX_MS,
    );
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isManuallyClosed && this.sseUrl) {
        /** 재연결 시도가 이어지는 동안 grace 를 갱신(아직 끊김으로 보고하지 않음) */
        this.graceUntil = Math.max(this.graceUntil, Date.now() + SSE_DISCONNECT_GRACE_MS);
        this.connectSse(this.sseUrl, { skipRefCount: true });
      }
    }, delay);
  }

  private disconnectSseOnly() {
    this._sseConnected = false;
    if (this.reconnectTimer != null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.es) {
      try {
        this.es.close();
      } catch {
        /* ignore */
      }
    }
    this.es = null;
  }

  disconnect() {
    this.isManuallyClosed = true;
    this.backgroundIdle = false;
    this.graceUntil = 0;
    this.reconnectAttempt = 0;
    this.disconnectSseOnly();
    this.sseUrl = null;
    this.activeRefCount = 0;
    if (this.sseGateTimer != null) {
      clearTimeout(this.sseGateTimer);
      this.sseGateTimer = null;
    }
    this.emitSseGate();
  }

  /** 참조 카운트 감소 — 0이 되면 SSE 완전 해제(발열·배터리 절감) */
  releaseSse() {
    this.activeRefCount = Math.max(0, this.activeRefCount - 1);
    if (this.activeRefCount === 0) {
      this.disconnect();
    }
  }

  subscribe<TPayload = any>(name: RealtimeEventName, handler: RealtimeHandler<TPayload>): SubscribeReturn {
    const set = this.handlers.get(name) ?? new Set();
    set.add(handler as RealtimeHandler);
    this.handlers.set(name, set);

    return {
      unsubscribe: () => {
        const s = this.handlers.get(name);
        s?.delete(handler as RealtimeHandler);
        if (s && s.size === 0) this.handlers.delete(name);
      },
    };
  }

  emit<TPayload = any>(name: RealtimeEventName, payload: TPayload) {
    const event: RealtimeEvent<TPayload> = { name, payload, ts: Date.now() };
    const set = this.handlers.get(name);
    if (!set) return;
    for (const h of Array.from(set)) {
      try {
        h(event);
      } catch {
        /* handler errors should not break pipeline */
      }
    }
  }
}
