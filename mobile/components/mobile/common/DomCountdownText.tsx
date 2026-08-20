import React, { useEffect, useRef } from 'react';
import {
  formatCountdownMmSs,
  registerDomCountdown,
  type DomCountdownSlot,
} from '../../../services/time/domSecondClock';

type DomCountdownTextProps = {
  endMs: number;
  className?: string;
  format?: (remainSec: number) => string;
  onExpire?: () => void;
  staleGraceMs?: number;
  /** false 면 이미 지난 만료도 onExpire 호출(심부름 협상) */
  skipStaleExpire?: boolean;
};

/** 1초마다 이 span 의 숫자만 바꿈. 부모 카드는 리렌더하지 않음. */
const DomCountdownText: React.FC<DomCountdownTextProps> = ({
  endMs,
  className,
  format = formatCountdownMmSs,
  onExpire,
  staleGraceMs = 0,
  skipStaleExpire = true,
}) => {
  const elRef = useRef<HTMLSpanElement>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = elRef.current;
    if (!el || !(endMs > 0)) return;
    const slot: DomCountdownSlot = {
      el,
      endMs,
      format: (sec) => formatRef.current(sec),
      onZero: () => onExpireRef.current?.(),
      staleGraceMs,
      skipStaleExpire,
    };
    return registerDomCountdown(slot);
  }, [endMs, staleGraceMs, skipStaleExpire]);

  return <span ref={elRef} className={className} />;
};

export default DomCountdownText;
