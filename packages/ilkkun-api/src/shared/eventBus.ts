/**
 * @ilkkun/api — 중앙 이벤트 버스
 * 
 * 모바일·관리자 간 일관된 이벤트 발행/구독
 * 렉 제거: 메모리 효율적인 Map 기반 구현
 * 
 * 변경사항:
 * - window.dispatchEvent() 대신 이 버스 사용
 * - 각 리스너 재생성 방지
 * - 메모리 누수 방지 (자동 제거)
 */

type EventHandler<T = any> = (detail?: T) => void;

export class EventBus {
  private handlers = new Map<string, Set<EventHandler>>();

  /**
   * 이벤트 발행
   */
  emit<T = any>(topic: string, detail?: T): void {
    const handlers = this.handlers.get(topic);
    if (!handlers) return;
    
    handlers.forEach(handler => {
      try {
        handler(detail);
      } catch (error) {
        console.error(`[EventBus] Error in handler for '${topic}':`, error);
      }
    });
  }

  /**
   * 이벤트 구독
   * @returns 구독 해제 함수
   */
  subscribe<T = any>(topic: string, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(topic)) {
      this.handlers.set(topic, new Set());
    }
    
    this.handlers.get(topic)!.add(handler);

    // 구독 해제 함수 반환
    return () => {
      const handlers = this.handlers.get(topic);
      if (handlers) {
        handlers.delete(handler);
        // 비어있으면 메모리 해제
        if (handlers.size === 0) {
          this.handlers.delete(topic);
        }
      }
    };
  }

  /**
   * 일회용 구독 (첫 호출 후 자동 해제)
   */
  once<T = any>(topic: string, handler: EventHandler<T>): () => void {
    const unsubscribe = this.subscribe(topic, (detail) => {
      handler(detail);
      unsubscribe();
    });
    return unsubscribe;
  }

  /**
   * 특정 토픽의 모든 리스너 제거
   */
  clear(topic?: string): void {
    if (topic) {
      this.handlers.delete(topic);
    } else {
      this.handlers.clear();
    }
  }

  /**
   * 디버깅용: 등록된 토픽과 핸들러 수 반환
   */
  debug(): Record<string, number> {
    const result: Record<string, number> = {};
    this.handlers.forEach((handlers, topic) => {
      result[topic] = handlers.size;
    });
    return result;
  }
}

/**
 * 전역 싱글톤 이벤트 버스
 */
export const eventBus = new EventBus();

/**
 * 표준 이벤트 토픽 (강타입 활용)
 */
export const EVENT_TOPICS = {
  // UI 알림
  TOAST: 'ilkkun:toast',
  
  // 인증
  AUTH_SESSION_STALE: 'ilkkun:auth:session:stale',
  
  // 채팅
  TRADE_CHAT_UPDATE: 'ilkkun:trade-chat:update',
  TRADE_UNREAD_REFRESH: 'ilkkun:trade:unread:refresh',
  AUCTION_MATCH_CHAT: 'ilkkun:auction-match-chat',
  
  // 작업/심부름
  JOBS_LIST_REFRESH: 'ilkkun:jobs:list:refresh',
  
  // 페이지
  PAGE_BANNER_UPDATE: 'ilkkun:page-banner:update',
  PAGE_NOTICES_CHANGED: 'ilkkun:page-notices:changed',
  PAGE_NOTICE_CONTRACT_UPDATED: 'ilkkun:page-notice-contract:updated',
  
  // 설정
  CONFIG_CHANGED: 'ilkkun:config:changed',
  DEPOSIT_SETTINGS_CHANGED: 'ilkkun:deposit-settings:changed',
  
  // 플랫폼
  ANDROID_BACK: 'ilkkun:android:back',
  LISTING_DURATION_CHANGED: 'ilkkun:listing-duration:changed',
  DASHBOARD_AD_CAROUSEL_TICK: 'ilkkun:dashboard:ad-carousel:tick',
} as const;

/**
 * 이벤트 페이로드 타입 정의
 */
export interface EventPayloads {
  [EVENT_TOPICS.TOAST]: { message: string; duration?: number };
  [EVENT_TOPICS.AUTH_SESSION_STALE]: undefined;
  [EVENT_TOPICS.TRADE_CHAT_UPDATE]: { roomKey: string };
  [EVENT_TOPICS.TRADE_UNREAD_REFRESH]: undefined;
  [EVENT_TOPICS.AUCTION_MATCH_CHAT]: { matchId: string };
  [EVENT_TOPICS.JOBS_LIST_REFRESH]: undefined;
  [EVENT_TOPICS.PAGE_BANNER_UPDATE]: { bannerId?: string };
  [EVENT_TOPICS.PAGE_NOTICES_CHANGED]: undefined;
  [EVENT_TOPICS.PAGE_NOTICE_CONTRACT_UPDATED]: undefined;
  [EVENT_TOPICS.CONFIG_CHANGED]: { docId: string };
  [EVENT_TOPICS.DEPOSIT_SETTINGS_CHANGED]: undefined;
  [EVENT_TOPICS.ANDROID_BACK]: undefined;
  [EVENT_TOPICS.LISTING_DURATION_CHANGED]: undefined;
  [EVENT_TOPICS.DASHBOARD_AD_CAROUSEL_TICK]: undefined;
}

/**
 * 타입안전 emit 헬퍼
 */
export function emitEvent<T extends keyof EventPayloads>(
  topic: T,
  detail?: EventPayloads[T]
): void {
  eventBus.emit(topic, detail);
}

/**
 * 타입안전 subscribe 헬퍼
 */
export function subscribeToEvent<T extends keyof EventPayloads>(
  topic: T,
  handler: (detail?: EventPayloads[T]) => void
): () => void {
  return eventBus.subscribe(topic, handler);
}
