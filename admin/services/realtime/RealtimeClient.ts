export type RealtimeEventName = string;

export type RealtimeEvent<TPayload = any> = {
  name: RealtimeEventName;
  payload: TPayload;
  ts: number;
};

export type RealtimeHandler<TPayload = any> = (event: RealtimeEvent<TPayload>) => void;

type SubscribeReturn = { unsubscribe: () => void };

/**
 * ✅ 실시간 연결 싱글턴 골격
 * - UI(모바일/관리자)가 전환되어도 연결을 중복 생성하지 않도록 1개만 유지
 * - 지금은 '골격'만 제공 (기존 기능/디자인에 영향 없음)
 * - 나중에 WebSocket/SSE로 쉽게 확장 가능
 */
export class RealtimeClient {
  private ws: WebSocket | null = null;
  private url: string | null = null;
  private isManuallyClosed = false;
  private handlers = new Map<RealtimeEventName, Set<RealtimeHandler>>();

  private static _instance: RealtimeClient | null = null;
  static get instance(): RealtimeClient {
    if (!RealtimeClient._instance) RealtimeClient._instance = new RealtimeClient();
    return RealtimeClient._instance;
  }

  /**
   * 연결 시작
   * @param url 예: wss://api.ilkkun.store/ws
   */
  connect(url: string) {
    // 같은 URL이면 중복 연결 금지
    if (this.ws && this.url === url && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.disconnect();

    this.url = url;
    this.isManuallyClosed = false;

    try {
      this.ws = new WebSocket(url);
      this.ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(String(msg.data));
          if (data && typeof data.name === 'string') {
            this.emit(data.name, data.payload);
          }
        } catch {
          // ignore malformed
        }
      };
      this.ws.onclose = () => {
        // 자동 재연결은 서버/정책 정해지면 여기에서 구현
        // (지금은 기존 동작에 영향 없도록 자동 재연결을 하지 않습니다.)
        if (!this.isManuallyClosed) {
          // no-op
        }
      };
    } catch {
      // 브라우저 환경/정책에 따라 연결 실패할 수 있음
      this.ws = null;
    }
  }

  disconnect() {
    this.isManuallyClosed = true;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
    this.ws = null;
    this.url = null;
  }

  /**
   * 이벤트 구독
   */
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

  /**
   * 서버로 메시지 전송(정책 확정 전까지는 단순 JSON)
   */
  publish(name: RealtimeEventName, payload: any) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ name, payload }));
    } catch {
      // ignore
    }
  }

  /**
   * 내부 emit (수신/테스트 용)
   */
  emit<TPayload = any>(name: RealtimeEventName, payload: TPayload) {
    const event: RealtimeEvent<TPayload> = { name, payload, ts: Date.now() };
    const set = this.handlers.get(name);
    if (!set) return;
    for (const h of Array.from(set)) {
      try {
        h(event);
      } catch {
        // handler errors should not break pipeline
      }
    }
  }
}
