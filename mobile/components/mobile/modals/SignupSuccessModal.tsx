import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface SignupSuccessModalProps {
  onConfirm: () => void;
}

const SignupSuccessModal: React.FC<SignupSuccessModalProps> = ({ onConfirm }) => {
    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-[fadeIn_0.3s_ease-out]">
            <div className="w-full max-w-sm bg-slate-900 border border-white/20 rounded-3xl overflow-hidden shadow-2xl relative flex flex-col items-center p-8 text-center">
                 <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(34,197,94,0.3)]">
                     <CheckCircle2 size={40} className="text-green-400" />
                 </div>
                 
                 <h3 className="text-2xl font-bold text-white mb-4">가입 신청 완료</h3>
                 
                 <div className="space-y-2 text-white/70 mb-8 text-sm leading-relaxed">
                     <p>제출하신 서류는 <span className="text-cyan-400 font-bold">PC 관리자</span>에서 검수합니다.</p>
                     <p className="text-amber-100/90 font-semibold">
                       관리자 승인이 나기 전에는 로그인할 수 없습니다. 승인 완료 후 같은 아이디·비밀번호로 로그인해 주세요.
                     </p>
                     <p>반려 시 안내 사유에 따라 서류를 다시 제출해 주세요.</p>
                 </div>

                 <button 
                    onClick={onConfirm}
                    className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 py-3.5 rounded-xl text-white font-bold text-base shadow-lg hover:shadow-[0_0_20px_rgba(6,182,212,0.4)] transition-all active:scale-95"
                 >
                    확인
                 </button>
            </div>
        </div>
    );
};

export default SignupSuccessModal;