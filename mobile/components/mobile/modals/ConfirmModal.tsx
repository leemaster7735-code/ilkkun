import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check } from 'lucide-react';
import { getIlkkunPortalRoot } from '../common/ilkkunPortalRoot';

function getConfirmPortalEl(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return getIlkkunPortalRoot();
}

interface ConfirmModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean; // 삭제 등 위험한 작업일 때 true
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title = "확인",
  message,
  confirmText = "확인",
  cancelText = "취소",
  onConfirm,
  onCancel,
  isDestructive = false
}) => {
  if (!isOpen) return null;

  const el = getConfirmPortalEl();
  if (!el) return null;

  const positionCover = el === document.body ? 'fixed' : 'absolute';

  const isLongBody = /\r?\n/.test(message) || message.length > 38;
  const panelClass = isLongBody ? 'w-[85%] max-w-[320px]' : 'w-[90%] max-w-[380px]';
  const msgClass = isLongBody
    ? 'text-sm text-white/60 leading-relaxed mb-6 whitespace-pre-line'
    : 'text-xs text-white/70 leading-snug mb-6 whitespace-nowrap max-w-full overflow-x-auto [scrollbar-width:thin]';

  const overlay = (
    <div
      className={`${positionCover} inset-0 z-[250] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]`}
      onClick={onCancel}
      role="presentation"
    >
      <div
        className={`${panelClass} bg-slate-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl relative flex flex-col p-6 text-center`}
        onClick={e => e.stopPropagation()}
      >
        <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 mx-auto border ${isDestructive ? 'bg-red-500/10 border-red-500/30' : 'bg-cyan-500/10 border-cyan-500/30'}`}>
          <AlertTriangle size={24} className={isDestructive ? 'text-red-400' : 'text-cyan-400'} />
        </div>

        <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
        <p className={msgClass}>{message}</p>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 font-bold text-sm transition-colors border border-white/5"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 py-3 rounded-xl font-bold text-white text-sm shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5 ${isDestructive ? 'bg-red-600 hover:bg-red-500 shadow-red-900/20' : 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-900/20'}`}
          >
            <Check size={16} /> {confirmText}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, el);
};

export default ConfirmModal;
