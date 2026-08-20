import { useEffect } from 'react';
import { allowScreenOff, keepScreenOn } from '../services/utils/keepAwake';

/** 심부름 배차·협상 등 화면 유지가 필요한 구간에서만 Wake Lock */
export function useKeepScreenOnWhileActive(active: boolean): void {
  useEffect(() => {
    if (!active) return;

    let held = false;
    const acquire = () => {
      if (held) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      held = true;
      void keepScreenOn();
    };
    const release = () => {
      if (!held) return;
      held = false;
      void allowScreenOff();
    };

    acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') acquire();
      else release();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      release();
    };
  }, [active]);
}
