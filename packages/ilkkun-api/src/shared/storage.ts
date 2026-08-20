/**
 * @ilkkun/api — 캐시 추상화 계층
 * 
 * localStorage 직접 접근 대신 이 계층 사용
 * 향후 IndexedDB 마이그레이션을 위한 추상화
 * 렉 제거: JSON 파싱 캐싱, 대량 작업 최적화
 */

type CacheBackend = 'memory' | 'localStorage' | 'indexeddb';

/**
 * 캐시 엔트리 메타데이터
 */
interface CacheEntry<T = any> {
  value: T;
  timestamp: number;
  ttl?: number; // 밀리초
}

/**
 * 메모리 기반 캐시 백엔드
 * (개발 및 테스트용)
 */
class MemoryCacheBackend implements CacheStore {
  private cache = new Map<string, CacheEntry>();

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    
    if (!entry) return undefined;
    
    // TTL 확인
    if (entry.ttl && Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return undefined;
    }
    
    return entry.value;
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    this.cache.set(key, {
      value,
      timestamp: Date.now(),
      ttl,
    });
  }

  async remove(key: string): Promise<void> {
    this.cache.delete(key);
  }

  async clear(): Promise<void> {
    this.cache.clear();
  }

  async clearByPrefix(prefix: string): Promise<void> {
    const keysToDelete = Array.from(this.cache.keys()).filter(k => k.startsWith(prefix));
    keysToDelete.forEach(k => this.cache.delete(k));
  }

  async keys(): Promise<string[]> {
    return Array.from(this.cache.keys());
  }

  async size(): Promise<number> {
    return this.cache.size;
  }
}

/**
 * localStorage 기반 캐시 백엔드
 * (현재 기본값)
 */
class LocalStorageCacheBackend implements CacheStore {
  private keyPrefix = 'ilkkun_cache_';
  private parseCache = new Map<string, any>();

  async get<T>(key: string): Promise<T | undefined> {
    try {
      const stored = localStorage.getItem(this.keyPrefix + key);
      if (!stored) return undefined;

      // 파싱 캐시 활용
      let entry: CacheEntry<T>;
      const cacheKey = this.keyPrefix + key;
      
      if (this.parseCache.has(cacheKey)) {
        entry = this.parseCache.get(cacheKey);
      } else {
        entry = JSON.parse(stored) as CacheEntry<T>;
        this.parseCache.set(cacheKey, entry);
      }

      // TTL 확인
      if (entry.ttl && Date.now() - entry.timestamp > entry.ttl) {
        localStorage.removeItem(this.keyPrefix + key);
        this.parseCache.delete(cacheKey);
        return undefined;
      }

      return entry.value;
    } catch (error) {
      console.error(`[Cache] Failed to get key '${key}':`, error);
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    try {
      const entry: CacheEntry<T> = {
        value,
        timestamp: Date.now(),
        ttl,
      };
      
      const fullKey = this.keyPrefix + key;
      localStorage.setItem(fullKey, JSON.stringify(entry));
      this.parseCache.set(fullKey, entry);
    } catch (error) {
      console.error(`[Cache] Failed to set key '${key}':`, error);
    }
  }

  async remove(key: string): Promise<void> {
    try {
      const fullKey = this.keyPrefix + key;
      localStorage.removeItem(fullKey);
      this.parseCache.delete(fullKey);
    } catch (error) {
      console.error(`[Cache] Failed to remove key '${key}':`, error);
    }
  }

  async clear(): Promise<void> {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.keyPrefix)) {
          localStorage.removeItem(key);
        }
      });
      this.parseCache.clear();
    } catch (error) {
      console.error('[Cache] Failed to clear cache:', error);
    }
  }

  async clearByPrefix(prefix: string): Promise<void> {
    try {
      const fullPrefix = this.keyPrefix + prefix;
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(fullPrefix)) {
          localStorage.removeItem(key);
          this.parseCache.delete(key);
        }
      });
    } catch (error) {
      console.error(`[Cache] Failed to clear prefix '${prefix}':`, error);
    }
  }

  async keys(): Promise<string[]> {
    try {
      return Object.keys(localStorage)
        .filter(k => k.startsWith(this.keyPrefix))
        .map(k => k.replace(this.keyPrefix, ''));
    } catch (error) {
      console.error('[Cache] Failed to get keys:', error);
      return [];
    }
  }

  async size(): Promise<number> {
    try {
      return Object.keys(localStorage).filter(k => k.startsWith(this.keyPrefix)).length;
    } catch (error) {
      console.error('[Cache] Failed to get size:', error);
      return 0;
    }
  }
}

/**
 * 캐시 저장소 인터페이스
 */
export interface CacheStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttl?: number): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
  clearByPrefix(prefix: string): Promise<void>;
  keys(): Promise<string[]>;
  size(): Promise<number>;
}

/**
 * 캐시 관리자 (팩토리 + 싱글톤)
 */
class CacheManager {
  private static instance: CacheManager;
  private backend: CacheStore;

  private constructor(backendType: CacheBackend = 'localStorage') {
    switch (backendType) {
      case 'memory':
        this.backend = new MemoryCacheBackend();
        break;
      case 'localStorage':
      default:
        this.backend = new LocalStorageCacheBackend();
        break;
    }
  }

  static getInstance(backendType?: CacheBackend): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager(backendType);
    }
    return CacheManager.instance;
  }

  /**
   * 캐시에서 값 조회
   */
  async get<T>(key: string): Promise<T | undefined> {
    return this.backend.get<T>(key);
  }

  /**
   * 캐시에 값 저장
   * @param ttl 밀리초 단위 (예: 5 * 60 * 1000 = 5분)
   */
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    return this.backend.set(key, value, ttl);
  }

  /**
   * 캐시에서 값 제거
   */
  async remove(key: string): Promise<void> {
    return this.backend.remove(key);
  }

  /**
   * 모든 캐시 삭제
   */
  async clear(): Promise<void> {
    return this.backend.clear();
  }

  /**
   * 특정 접두어를 가진 모든 캐시 삭제
   * 예: 'stats_' → 'stats_today', 'stats_week' 모두 삭제
   */
  async clearByPrefix(prefix: string): Promise<void> {
    return this.backend.clearByPrefix(prefix);
  }

  /**
   * 모든 캐시 키 목록
   */
  async keys(): Promise<string[]> {
    return this.backend.keys();
  }

  /**
   * 캐시된 항목 수
   */
  async size(): Promise<number> {
    return this.backend.size();
  }

  /**
   * 백엔드 전환 (개발/테스트용)
   */
  switchBackend(backendType: CacheBackend): void {
    switch (backendType) {
      case 'memory':
        this.backend = new MemoryCacheBackend();
        break;
      case 'localStorage':
        this.backend = new LocalStorageCacheBackend();
        break;
    }
  }
}

/**
 * 전역 캐시 인스턴스
 */
export const cache = CacheManager.getInstance();

/**
 * 캐시 헬퍼: 비동기 함수 결과 캐싱
 * 
 * 사용:
 * const data = await cacheAsync('user_123', () => fetchUser(123), 5 * 60 * 1000);
 */
export async function cacheAsync<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl?: number
): Promise<T> {
  // 캐시에서 먼저 확인
  const cached = await cache.get<T>(key);
  if (cached !== undefined) {
    return cached;
  }

  // 캐시 미스: fetcher 실행
  try {
    const result = await fetcher();
    await cache.set(key, result, ttl);
    return result;
  } catch (error) {
    console.error(`[Cache] Fetcher failed for key '${key}':`, error);
    throw error;
  }
}
