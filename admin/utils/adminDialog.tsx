/**
 * 관리자 팝업 대화상자 — window.confirm / window.alert 를 커스텀 모달로 대체.
 *
 * 사용법:
 *   import { adminConfirm, adminAlert } from '../../utils/adminDialog';
 *
 *   if (!(await adminConfirm('정말 삭제하시겠습니까?'))) return;
 *   await adminAlert('저장 완료!', 'success');
 */
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

/* ---------- singleton portal ---------- */
let portalEl: HTMLDivElement | null = null;
let portalRoot: Root | null = null;

function ensurePortal() {
  if (!portalEl) {
    portalEl = document.createElement('div');
    portalEl.id = 'admin-dialog-portal';
    document.body.appendChild(portalEl);
    portalRoot = createRoot(portalEl);
  }
  return portalRoot!;
}

function unmount() {
  portalRoot?.render(null);
}

/* ---------- variant helpers ---------- */
type AlertVariant = 'success' | 'error' | 'info';

const VARIANT_STYLE: Record<AlertVariant, { ring: string; iconBg: string; btn: string; Icon: typeof CheckCircle2 }> = {
  success: {
    ring: 'border-emerald-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40',
    iconBg: 'bg-emerald-500/20 text-emerald-300',
    btn: 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/30',
    Icon: CheckCircle2,
  },
  error: {
    ring: 'border-rose-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950/40',
    iconBg: 'bg-rose-500/20 text-rose-300',
    btn: 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/30',
    Icon: AlertCircle,
  },
  info: {
    ring: 'border-cyan-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40',
    iconBg: 'bg-cyan-500/20 text-cyan-300',
    btn: 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-900/30',
    Icon: Info,
  },
};

/* ---------- Alert Dialog (단순 알림) ---------- */
function AlertDialog({ message, variant = 'info', onClose }: { message: string; variant?: AlertVariant; onClose: () => void }) {
  const v = VARIANT_STYLE[variant];
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] animate-[fadeIn_0.15s_ease-out]"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="alertdialog" aria-modal="true" className={`relative w-full max-w-md rounded-2xl border px-6 py-6 shadow-2xl ${v.ring}`}>
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white/80" aria-label="닫기">
          <X size={18} />
        </button>
        <div className="flex gap-4 pr-6">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${v.iconBg}`}>
            <v.Icon size={22} strokeWidth={2.25} />
          </div>
          <p className="whitespace-pre-wrap pt-1 text-base font-semibold leading-relaxed text-white/95">{message}</p>
        </div>
        <button type="button" onClick={onClose} className={`mt-6 w-full rounded-xl py-3 text-sm font-bold text-white shadow-lg transition-colors ${v.btn}`}>
          확인
        </button>
      </div>
    </div>
  );
}

/* ---------- Confirm Dialog (확인/취소 · Yes/No) ---------- */
function ConfirmDialog({
  message,
  onResult,
  confirmLabel = '확인',
  cancelLabel = '취소',
}: {
  message: string;
  onResult: (ok: boolean) => void;
  confirmLabel?: string;
  cancelLabel?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] animate-[fadeIn_0.15s_ease-out]"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onResult(false); }}
    >
      <div role="alertdialog" aria-modal="true" className="relative w-full max-w-md rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40 px-6 py-6 shadow-2xl">
        <button type="button" onClick={() => onResult(false)} className="absolute right-3 top-3 rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white/80" aria-label="닫기">
          <X size={18} />
        </button>
        <div className="flex gap-4 pr-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
            <Info size={22} strokeWidth={2.25} />
          </div>
          <p className="whitespace-pre-wrap pt-1 text-base font-semibold leading-relaxed text-white/95">{message}</p>
        </div>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => onResult(false)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-3 text-sm font-bold text-white/70 transition-colors hover:bg-white/10">
            {cancelLabel}
          </button>
          <button type="button" onClick={() => onResult(true)} className="flex-1 rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-900/30 transition-colors hover:bg-cyan-500">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- public API ---------- */

export type AdminConfirmOptions = {
  confirmLabel?: string;
  cancelLabel?: string;
};

/** `window.confirm` 대체 — `await adminConfirm('삭제?')` → boolean */
export function adminConfirm(message: string, options?: AdminConfirmOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const root = ensurePortal();
    const done = (ok: boolean) => { unmount(); resolve(ok); };
    root.render(
      <ConfirmDialog
        message={message}
        onResult={done}
        confirmLabel={options?.confirmLabel}
        cancelLabel={options?.cancelLabel}
      />,
    );
  });
}

/** `window.alert` / `alert` 대체 — `await adminAlert('완료', 'success')` */
export function adminAlert(message: string, variant: AlertVariant = 'info'): Promise<void> {
  return new Promise<void>((resolve) => {
    const root = ensurePortal();
    const done = () => { unmount(); resolve(); };
    root.render(<AlertDialog message={message} variant={variant} onClose={done} />);
  });
}
