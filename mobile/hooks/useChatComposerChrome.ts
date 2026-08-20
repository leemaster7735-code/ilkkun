import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 메시지 입력 포커스 시 상·하단 고정 UI(푸터·헤더 등)를 숨기고, 전송·블러 후 복원.
 * 모바일 키보드가 올라올 때 본문·지도가 가려지는 문제 완화용.
 */
export function useChatComposerChrome(active: boolean) {
  const [chromeHidden, setChromeHidden] = useState(false);
  const blurTid = useRef<number | null>(null);

  const clearBlurTid = useCallback(() => {
    if (blurTid.current != null) {
      window.clearTimeout(blurTid.current);
      blurTid.current = null;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      clearBlurTid();
      setChromeHidden(false);
    }
  }, [active, clearBlurTid]);

  const onComposerFocus = useCallback(() => {
    clearBlurTid();
    setChromeHidden(true);
  }, [clearBlurTid]);

  const onComposerBlur = useCallback(() => {
    clearBlurTid();
    blurTid.current = window.setTimeout(() => setChromeHidden(false), 180);
  }, [clearBlurTid]);

  const afterMessageSent = useCallback(() => {
    clearBlurTid();
    const ae = document.activeElement;
    if (ae instanceof HTMLElement) ae.blur();
    setChromeHidden(false);
  }, [clearBlurTid]);

  const reset = useCallback(() => {
    clearBlurTid();
    setChromeHidden(false);
  }, [clearBlurTid]);

  return { chromeHidden, onComposerFocus, onComposerBlur, afterMessageSent, reset };
}
