
import React, { useState } from 'react';
import { X, Star, MessageSquare, Check } from 'lucide-react';
import { showAppAlert } from '../../../services/ui/appAlertStore';

interface RatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetName: string;
  onSubmit: (rating: number, comment: string) => void;
}

const RatingModal: React.FC<RatingModalProps> = ({ isOpen, onClose, targetName, onSubmit }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  if (!isOpen) return null;

  const handleSubmit = () => {
    if (comment.trim().length < 5) {
        showAppAlert('후기를 5자 이상 작성해주세요.');
        return;
    }
    onSubmit(rating, comment);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
      <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl relative flex flex-col">
        
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex justify-between items-center bg-slate-800/50">
          <div>
            <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">Review & Rate</span>
            <h3 className="text-lg font-bold text-white mt-0.5">평가 작성</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors">
            <X size={20} className="text-white/60" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
            <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full mx-auto flex items-center justify-center shadow-lg shadow-amber-500/20 mb-3">
                    <Star size={32} className="text-white fill-white" />
                </div>
                <p className="text-sm text-white/80">
                    <span className="font-bold text-white">{targetName}</span>님과의<br/>
                    업무는 어떠셨나요?
                </p>
            </div>

            {/* Star Input */}
            <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button 
                        key={star}
                        onClick={() => setRating(star)}
                        className="transition-transform hover:scale-110 active:scale-95 focus:outline-none"
                    >
                        <Star 
                            size={32} 
                            className={`${star <= rating ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]' : 'text-white/10 fill-white/5'} transition-all`} 
                        />
                    </button>
                ))}
            </div>
            <p className="text-center text-xs font-bold text-amber-400">{rating}점 / 5점</p>

            {/* Comment Input */}
            <div className="space-y-2">
                <label className="text-[10px] font-bold text-white/40 uppercase ml-1 flex items-center gap-1">
                    <MessageSquare size={10} /> 한줄 후기
                </label>
                <textarea 
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="솔직한 후기를 남겨주세요 (매너 평가)"
                    className="w-full h-24 bg-black/40 border border-white/10 rounded-2xl p-4 text-white text-sm outline-none focus:border-amber-500/50 transition-colors resize-none placeholder:text-white/20"
                />
            </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-white/5 bg-slate-900">
            <button 
                onClick={handleSubmit}
                className="w-full h-12 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
                <Check size={18} /> 평가 완료
            </button>
        </div>

      </div>
    </div>
  );
};

export default RatingModal;
