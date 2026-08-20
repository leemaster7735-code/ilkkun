import React from 'react';
import '../../../styles/memberSignupPreview.css';
import { X, User, Briefcase } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import MemberSignupPreviewBody from '../member/MemberSignupPreviewBody';

interface MemberSignupReadonlyModalProps {
  user: UserRegistrationData;
  onClose: () => void;
  contextHint?: string;
}

const MemberSignupReadonlyModal: React.FC<MemberSignupReadonlyModalProps> = ({
  user,
  onClose,
  contextHint = '등록자 상세',
}) => {
  const isWorker = user.role === 'Worker';
  const ThemeIcon = isWorker ? User : Briefcase;
  const borderAccent = isWorker ? 'border-cyan-500/35' : 'border-violet-500/35';
  const headerGrad = isWorker
    ? 'from-slate-950 to-cyan-950/40'
    : 'from-slate-950 to-violet-950/40';
  const iconWrap = isWorker
    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
    : 'bg-violet-500/10 border-violet-500/30 text-violet-400';
  const rolePill = isWorker
    ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400'
    : 'border-violet-500/30 bg-violet-500/10 text-violet-400';

  const biz = user.business || {
    number: '',
    name: user.tradeName || '',
    address: '',
    phone: user.phone || '',
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md animate-[fadeIn_0.3s_ease-out]"
      onClick={onClose}
    >
      <div
        className={`relative flex h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border ${borderAccent} bg-slate-900 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex h-[4.5rem] shrink-0 items-center justify-between border-b border-white/10 bg-gradient-to-r px-6 ${headerGrad}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconWrap}`}>
              <ThemeIcon size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-white sm:text-xl">{user.name}</h2>
                {!isWorker && (user.tradeName || biz.name) ? (
                  <span className="truncate text-xs font-semibold text-white/55">({user.tradeName || biz.name})</span>
                ) : null}
                <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rolePill}`}>
                  {isWorker ? '개인회원' : '기업회원'}
                </span>
                <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-white/55">
                  {contextHint}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[10px] text-white/40">
                ID: {user.id} · 가입일 {user.date.split('T')[0]}
                {user.memberNo ? ` · ${isWorker ? '개인' : '기업'}번호 ${user.memberNo}` : ''}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-white/5 p-2 transition hover:bg-white/10">
            <X size={22} className="text-white/60" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <MemberSignupPreviewBody user={user} />
        </div>

        <div className="flex shrink-0 justify-end border-t border-white/10 bg-slate-900/90 p-4 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl bg-white/10 px-8 text-sm font-bold text-white hover:bg-white/20"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export default MemberSignupReadonlyModal;
