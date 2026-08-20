import React, { useState } from 'react';
import '../../../styles/memberSignupPreview.css';
import { CheckCircle, AlertCircle, X } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import MemberSignupReadOnlyDetail, { MemberDetailReadOnlyHeader } from '../member/MemberSignupReadOnlyDetail';

interface MemberApprovalModalProps {
  user: UserRegistrationData;
  onClose: () => void;
  onApprove: (user: UserRegistrationData) => void;
  onHold: (user: UserRegistrationData, reason: string) => void;
}

const MemberApprovalModal: React.FC<MemberApprovalModalProps> = ({ user, onClose, onApprove, onHold }) => {
  const [holdReason, setHoldReason] = useState('');
  const [showHoldInput, setShowHoldInput] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const isWorker = user.role === 'Worker';
  const borderAccent = isWorker ? 'border-cyan-500/35' : 'border-violet-500/35';

  const handleHoldSubmit = () => {
    if (!holdReason.trim()) {
      alert('보류 사유를 입력해주세요.');
      return;
    }
    onHold(user, holdReason);
    onClose();
  };

  const approvalIntro = (
    <p className="mb-5 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3 text-[11px] leading-relaxed text-white/55">
      모바일 앱 <span className="font-semibold text-cyan-200/95">회원가입</span> 화면과 같은 순서·항목·카드 톤으로 표시됩니다. 가입 신청 시 입력·첨부한 내용을 그대로 확인한 뒤 승인해 주세요. (
      {isWorker ? '개인회원' : '기업회원'})
    </p>
  );

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md animate-[fadeIn_0.3s_ease-out]"
      onClick={onClose}
    >
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[10000] flex cursor-zoom-out items-center justify-center bg-black/95 p-8"
          onClick={() => setZoomedImage(null)}
        >
          <img
            src={zoomedImage}
            alt=""
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-[zoomIn_0.3s_ease-out]"
          />
          <button
            type="button"
            className="absolute right-8 top-8 text-white/50 hover:text-white"
            aria-label="닫기"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedImage(null);
            }}
          >
            <X size={32} />
          </button>
        </div>
      )}

      <div
        className={`relative flex h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border ${borderAccent} bg-slate-900 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <MemberDetailReadOnlyHeader user={user} onClose={onClose} />

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <MemberSignupReadOnlyDetail user={user} setZoomedImage={setZoomedImage} intro={approvalIntro} />
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-white/10 bg-slate-900/90 p-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          {showHoldInput ? (
            <div className="flex w-full flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="보류 사유 (예: 사진 식별 불가, 필수 서류 누락)"
                className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-black/40 px-4 text-sm text-white outline-none focus:border-red-500/50"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleHoldSubmit}
                  className="min-h-[44px] rounded-xl bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-500"
                >
                  확인
                </button>
                <button
                  type="button"
                  onClick={() => setShowHoldInput(false)}
                  className="min-h-[44px] rounded-xl bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20"
                >
                  취소
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowHoldInput(true)}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 text-sm font-bold text-red-300 hover:bg-red-500/20"
              >
                <AlertCircle size={18} /> 보류 (반려)
              </button>
              <button
                type="button"
                onClick={() => onApprove(user)}
                className="flex min-h-[48px] flex-[2] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-base font-bold text-white shadow-lg hover:shadow-emerald-500/25 active:scale-[0.99]"
              >
                <CheckCircle size={20} /> 승인 처리
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MemberApprovalModal;
