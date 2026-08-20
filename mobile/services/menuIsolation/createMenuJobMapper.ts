import {
  mapBackendToFrontend,
  mapApiRowForMatchHistoryList,
  type Job,
  type MenuJobMapHooks,
} from '../repositories/commonJobUtils';

export type { Job, MenuJobMapHooks };

/**
 * 메뉴 고정 주소·이미지 훅을 주입한 Job 매퍼.
 * JSON 필드로 다른 메뉴 resolver 를 고르지 않는다.
 */
export function createMenuJobMapper(hooks: MenuJobMapHooks) {
  return {
    mapBackendToFrontend: (raw: unknown) => mapBackendToFrontend(raw, hooks),
    mapApiRowForMatchHistoryList: (raw: unknown) => mapApiRowForMatchHistoryList(raw, hooks),
  };
}
