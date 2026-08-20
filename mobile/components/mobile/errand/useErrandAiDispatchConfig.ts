/**
 * PC 관리자 「심부름 AI 자동배차」 설정 구독 — 심부름 컴포넌트 전용.
 * 값 자체는 `services/errand/errandAiDispatchConfigStore` 단일 소스.
 */
import { useSyncExternalStore } from 'react';
import {
  getErrandAiDispatchConfig,
  subscribeErrandAiDispatchConfig,
  type ErrandAiDispatchConfig,
} from '../../../services/errand/errandAiDispatchConfigStore';

export function useErrandAiDispatchConfig(): ErrandAiDispatchConfig {
  return useSyncExternalStore(
    subscribeErrandAiDispatchConfig,
    getErrandAiDispatchConfig,
    getErrandAiDispatchConfig,
  );
}
