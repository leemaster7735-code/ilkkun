import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import {
  closeAppAlert,
  resolveAppConfirm,
  subscribeAppAlert,
  type AppAlertState,
} from '../../services/ui/appAlertStore';
import { getIlkkunPortalRoot } from '../mobile/common/ilkkunPortalRoot';

function getPortalEl(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return getIlkkunPortalRoot();
}

/**
 * 브라우저 alert() 대체 — 사이트 주소 없이 알림 본문만 고급 UI로 표시.
 * MobileApp 등 루트에 1회 마운트.
 */
const AppAlertHost: React.FC = () => {
  const [s, setS] = useState<AppAlertState>({ open: false, message: '' });

  useEffect(() => subscribeAppAlert(setS), []);

  if (!s.open) return null;

  const el = getPortalEl();
  if (!el) return null;

  const positionCover = el === document.body ? 'fixed' : 'absolute';
  const isConfirm = Boolean(s.confirm);

  /** 줄바꿈 있거나 긴 한 줄은 기존처럼 여러 줄·큰 글자, 짧은 한 줄만 약간 작게 해 한 줄에 맞춤 */
  const raw = s.message;
  const isLongBody = /\r?\n/.test(raw) || raw.length > 38;
  const panelMax = isLongBody
    ? 'max-w-[min(92vw,340px)]'
    : 'max-w-[min(96vw,400px)]';
  const msgClass = isLongBody
    ? 'text-[14px] font-semibold leading-relaxed text-white/95 whitespace-pre-line'
    : 'text-[12px] font-semibold leading-snug tracking-tight text-white/95 whitespace-nowrap max-w-full overflow-x-auto [scrollbar-width:thin]';

  return createPortal(
    <div
      className={`${positionCover} inset-0 z-[60000] flex items-center justify-center px-4 bg-black/75 backdrop-blur-md animate-[fadeIn_0.22s_ease-out]`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ilkkun-app-alert-msg"
      onClick={() => (isConfirm ? resolveAppConfirm(false) : closeAppAlert())}
    >
      <div
        className={`relative w-full ${panelMax} overflow-hidden rounded-[1.35rem] border border-amber-400/25 shadow-[0_24px_80px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,255,255,0.06)_inset]`}
        style={{
          background:
            'linear-gradient(165deg, rgba(15,23,42,0.98) 0%, rgba(30,27,20,0.97) 45%, rgba(12,10,9,0.99) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent"
          aria-hidden
        />
        <div className="px-6 pt-7 pb-5 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/20 via-amber-600/10 to-transparent shadow-[0_0_32px_rgba(251,191,36,0.18)]">
            <Sparkles className="h-7 w-7 text-amber-200" strokeWidth={1.75} aria-hidden />
          </div>
          <p id="ilkkun-app-alert-msg" className={msgClass}>
            {s.message}
          </p>
        </div>
        <div className="border-t border-white/10 bg-black/25 px-5 py-4">
          {isConfirm ? (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => resolveAppConfirm(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-white/15 bg-white/[0.06] py-3 text-[13px] font-bold text-white/80 transition-colors hover:bg-white/[0.1] active:scale-[0.98]"
              >
                아니오
              </button>
              <button
                type="button"
                onClick={() => resolveAppConfirm(true)}
                className="min-h-[48px] flex-[1.15] rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 py-3 text-[14px] font-black text-stone-950 shadow-[0_8px_28px_rgba(245,158,11,0.35)] transition-transform active:scale-[0.98] border border-amber-200/50"
              >
                예
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => closeAppAlert()}
              className="w-full rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 py-3.5 text-[14px] font-black text-stone-950 shadow-[0_8px_28px_rgba(245,158,11,0.35)] transition-transform active:scale-[0.98] border border-amber-200/50"
            >
              확인
            </button>
          )}
        </div>
      </div>
    </div>,
    el,
  );
};

export default AppAlertHost;
