import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { getIlkkunPortalRoot } from '../mobile/common/ilkkunPortalRoot';
import { suppressMatdaematPromoForOneDay } from '../../services/matdaemat/matdaematPromoDismiss';

interface MatdaematPromoAdModalProps {
  open: boolean;
  onClose: () => void;
}

const MatdaematPromoAdModal: React.FC<MatdaematPromoAdModalProps> = ({ open, onClose }) => {
  const [skipForDay, setSkipForDay] = useState(false);
  const [promoSrc, setPromoSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPromoSrc(null);
      setSkipForDay(false);
      return;
    }
    let cancelled = false;
    void import('../../assets/matdaemat/future-platform-promo.png').then((mod) => {
      if (!cancelled) setPromoSrc(mod.default);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handleClose = useCallback(() => {
    if (skipForDay) suppressMatdaematPromoForOneDay();
    onClose();
  }, [skipForDay, onClose]);

  useEffect(() => {
    if (!open) return;
    const onBack = (e: Event) => {
      handleClose();
      e.preventDefault();
    };
    window.addEventListener('ilkkun-android-back', onBack);
    return () => window.removeEventListener('ilkkun-android-back', onBack);
  }, [open, handleClose]);

  const portalEl = typeof document !== 'undefined' ? getIlkkunPortalRoot() : null;
  if (!portalEl || !open) return null;

  const positionCover = portalEl === document.body ? 'fixed' : 'absolute';

  return createPortal(
    <div
      className={`${positionCover} inset-0 z-[50000] flex min-h-0 flex-col`}
      style={{ background: 'transparent' }}
      role="dialog"
      aria-modal="true"
      aria-label="맛대맛 미래 요리 플랫폼 안내"
    >
      <button
        type="button"
        aria-label="광고 닫기"
        className="absolute inset-0"
        style={{ background: 'transparent' }}
        onClick={handleClose}
      />

      <div
        className="relative z-[1] flex min-h-0 flex-1 flex-col items-center justify-center px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]"
        style={{ pointerEvents: 'none', background: 'transparent' }}
      >
        <div
          className="mdm-promo-modal-panel pointer-events-auto relative flex w-[min(86vw,20rem)] max-w-full flex-col items-center justify-center gap-2.5"
          style={{ background: 'transparent' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleClose}
            className="absolute -right-0.5 -top-0.5 z-20 flex h-9 w-9 items-center justify-center text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] active:scale-95"
            style={{ background: 'transparent', border: 'none' }}
            aria-label="닫기"
          >
            <X size={22} strokeWidth={2.75} />
          </button>

          {promoSrc ? (
            <img
              src={promoSrc}
              alt="맛대맛 — 음식주문배달·결제·배달팁·상점등록 안내"
              className="block h-auto w-full max-h-[min(62dvh,28rem)] select-none object-contain"
              style={{ background: 'transparent' }}
              draggable={false}
              decoding="async"
              fetchPriority="high"
            />
          ) : (
            <div
              className="flex h-[min(40dvh,16rem)] w-full items-center justify-center text-[12px] text-white/70"
              aria-hidden
            >
              …
            </div>
          )}

          <label
            className="flex w-full cursor-pointer items-center justify-center gap-2 px-2 py-1 text-[12px] font-medium text-white/95 [text-shadow:0_1px_6px_rgba(0,0,0,0.95)]"
            style={{ background: 'transparent' }}
          >
            <input
              type="checkbox"
              checked={skipForDay}
              onChange={(e) => setSkipForDay(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-white/50 accent-[#ff6b00]"
            />
            <span>하루 동안 보지 않기</span>
          </label>
        </div>
      </div>
    </div>,
    portalEl,
  );
};

export default MatdaematPromoAdModal;
