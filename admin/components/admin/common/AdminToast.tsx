import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export type AdminToastVariant = 'success' | 'error';

type AdminToastProps = {
  open: boolean;
  variant: AdminToastVariant;
  message: string;
  onClose: () => void;
  /** success일 때 자동 닫힘(ms). 0이면 자동 닫힘 없음 */
  autoHideMs?: number;
  confirmLabel?: string;
};

export default function AdminToast({
  open,
  variant,
  message,
  onClose,
  autoHideMs = variant === 'success' ? 3200 : 0,
  confirmLabel = '확인',
}: AdminToastProps) {
  useEffect(() => {
    if (!open || autoHideMs <= 0) return;
    const t = window.setTimeout(onClose, autoHideMs);
    return () => window.clearTimeout(t);
  }, [open, autoHideMs, onClose]);

  if (!open) return null;

  const isSuccess = variant === 'success';

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="admin-toast-message"
        className={`relative w-full max-w-md rounded-2xl border px-6 py-6 shadow-2xl ${
          isSuccess
            ? 'border-emerald-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40'
            : 'border-rose-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950/40'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white/80"
          aria-label="닫기"
        >
          <X size={18} />
        </button>
        <div className="flex gap-4 pr-6">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              isSuccess ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {isSuccess ? <CheckCircle2 size={22} strokeWidth={2.25} /> : <AlertCircle size={22} strokeWidth={2.25} />}
          </div>
          <p id="admin-toast-message" className="pt-1 text-base font-semibold leading-relaxed text-white/95">
            {message}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`mt-6 w-full rounded-xl py-3 text-sm font-bold text-white shadow-lg transition-colors ${
            isSuccess
              ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/30'
              : 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/30'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
