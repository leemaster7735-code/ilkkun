import { useSharedSecondTick } from './useSharedSecondTick';

/** 카운트다운 표시용 ms — `active` 가 false 면 구독·갱신 없음 */
export function useCountdownNow(active: boolean): number {
  const tick = useSharedSecondTick(active);
  return active ? tick : 0;
}
