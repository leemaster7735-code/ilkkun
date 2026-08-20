/**
 * @ilkkun/api — 공용 React 훅
 * 
 * 모바일·관리자가 공유하는 훅들
 * 중복 제거 & 번들 크기 최적화
 */

import { useEffect, useState } from 'react';
import { eventBus } from './eventBus';

/**
 * 네트워크 상태 감지 훅
 * 
 * 모바일과 관리자 모두에서 사용 가능
 * 렉 개선: 단일 리스너 등록, 메모리 누수 방지
 */
export function useNetworkStatus() {
  const [online, setOnline] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine;
  });

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return { online };
}

/**
 * 이벤트 버스를 통한 상태 구독 훅
 * 
 * 사용 예:
 * const handleToast = useEventSubscription('ilkkun:toast');
 * 
 * 효과: 메모리 효율, 자동 구독 해제
 */
export function useEventSubscription<T = any>(
  topic: string,
  handler: (detail?: T) => void
) {
  useEffect(() => {
    const unsubscribe = eventBus.subscribe(topic, handler);
    return unsubscribe;
  }, [topic, handler]);
}

/**
 * 브라우저 백버튼 감지 훅 (모바일)
 */
export function useAndroidBack(handler: () => void) {
  useEffect(() => {
    const onBack = () => handler();
    window.addEventListener('ilkkun-android-back', onBack as EventListener);
    return () => {
      window.removeEventListener('ilkkun-android-back', onBack as EventListener);
    };
  }, [handler]);
}

/**
 * 디바운스된 콜백
 * 
 * 사용: const debouncedSearch = useDebounce(() => search(), 300);
 */
export function useDebounce<T extends (...args: any[]) => any>(
  callback: T,
  delay: number
): (...args: Parameters<T>) => void {
  const [timeoutId, setTimeoutId] = useState<NodeJS.Timeout | null>(null);

  return (...args: Parameters<T>) => {
    if (timeoutId) clearTimeout(timeoutId);
    
    const newTimeoutId = setTimeout(() => {
      callback(...args);
    }, delay);
    
    setTimeoutId(newTimeoutId);
  };
}

/**
 * 쓰로틀된 콜백
 * 
 * 사용: const throttledScroll = useThrottle(() => onScroll(), 100);
 */
export function useThrottle<T extends (...args: any[]) => any>(
  callback: T,
  delay: number
): (...args: Parameters<T>) => void {
  const [lastTime, setLastTime] = useState<number>(0);

  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastTime >= delay) {
      callback(...args);
      setLastTime(now);
    }
  };
}

/**
 * 현재 뷰포트 크기 감지 훅
 */
export function useViewportSize() {
  const [size, setSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 0,
  });

  useEffect(() => {
    const handleResize = () => {
      setSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return size;
}

/**
 * localStorage 값 동기화 훅
 * 
 * 사용: const [count, setCount] = useLocalStorage('count', 0);
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue;
    
    try {
      const item = window.localStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setValue = (value: T) => {
    try {
      setStoredValue(value);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch (error) {
      console.error(`Failed to set localStorage key '${key}':`, error);
    }
  };

  return [storedValue, setValue];
}

/**
 * 마운트 체크 훅
 * 
 * SSR 환경에서 hydration 오류 방지
 */
export function useIsMounted(): boolean {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return isMounted;
}
