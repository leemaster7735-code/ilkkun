import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ValidationErrorModalProps {
  onClose: () => void;
}

const ValidationErrorModal: React.FC<ValidationErrorModalProps> = ({ onClose }) => {
    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-[zoomIn_0.2s_ease-out]" onClick={onClose}>
            <div className="w-full max-w-xs bg-slate-900 border border-red-500/30 rounded-3xl overflow-hidden shadow-2xl relative flex flex-col items-center p-6 text-center" onClick={e => e.stopPropagation()}>
                 <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 border border-red-500/20">
                     <AlertTriangle size={28} className="text-red-400" />
                 </div>
                 
                 <h3 className="text-lg font-bold text-white mb-2">필수 정보 누락</h3>
                 <p className="text-white/60 text-xs mb-6 leading-relaxed">
                     가입을 위해 필수 내용을<br/>모두 입력해 주세요.
                 </p>

                 <button 
                    onClick={onClose}
                    className="w-full bg-white/10 hover:bg-white/20 py-3 rounded-xl text-white font-bold text-sm transition-colors"
                 >
                    확인
                 </button>
            </div>
        </div>
    );
};

export default ValidationErrorModal;