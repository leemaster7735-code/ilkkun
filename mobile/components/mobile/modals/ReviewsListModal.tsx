
import React, { useState } from 'react';
import { X, Star, ChevronLeft, ChevronRight, User } from 'lucide-react';

interface Review {
    id: number;
    writer: string;
    rating: number;
    comment: string;
    date: string;
}

interface ReviewsListModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetName: string;
}

// Mock Data Generation
const MOCK_REVIEWS: Review[] = Array.from({ length: 23 }).map((_, i) => ({
    id: i,
    writer: `사용자${i + 1}`,
    rating: Math.floor(Math.random() * 2) + 4, // 4~5 stars mostly
    comment: i % 3 === 0 ? "정말 성실하고 일을 잘하십니다! 추천해요." : (i % 2 === 0 ? "시간 약속을 잘 지켜주셔서 감사합니다." : "깔끔한 마무리 좋았습니다."),
    date: `2024.05.${String(22 - i).padStart(2, '0')}`
}));

const ITEMS_PER_PAGE = 5;

const ReviewsListModal: React.FC<ReviewsListModalProps> = ({ isOpen, onClose, targetName }) => {
  const [currentPage, setCurrentPage] = useState(1);

  if (!isOpen) return null;

  const totalPages = Math.ceil(MOCK_REVIEWS.length / ITEMS_PER_PAGE);
  const currentReviews = MOCK_REVIEWS.slice(
      (currentPage - 1) * ITEMS_PER_PAGE,
      currentPage * ITEMS_PER_PAGE
  );

  const averageRating = (MOCK_REVIEWS.reduce((acc, cur) => acc + cur.rating, 0) / MOCK_REVIEWS.length).toFixed(1);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
      <div className="w-full max-w-sm h-[600px] bg-slate-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl relative flex flex-col">
        
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex justify-between items-center bg-slate-800/50">
          <div>
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest">Reviews</span>
            <h3 className="text-lg font-bold text-white mt-0.5">{targetName}님의 후기</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors">
            <X size={20} className="text-white/60" />
          </button>
        </div>

        {/* Summary */}
        <div className="px-6 py-4 bg-white/5 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
                <div className="text-3xl font-['Orbitron'] font-bold text-white">{averageRating}</div>
                <div className="flex flex-col">
                    <div className="flex text-amber-300 text-xs drop-shadow-[0_0_6px_rgba(251,191,36,0.45)]">
                        {[1,2,3,4,5].map(i => <Star key={i} size={12} fill={i <= Math.round(Number(averageRating)) ? "currentColor" : "none"} className={i <= Math.round(Number(averageRating)) ? "" : "text-white/20"} />)}
                    </div>
                    <span className="text-[10px] text-white/40 mt-0.5">총 {MOCK_REVIEWS.length}개의 평가</span>
                </div>
            </div>
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
            {currentReviews.map((review) => (
                <div key={review.id} className="p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center">
                                <User size={12} className="text-white/50" />
                            </div>
                            <span className="text-xs font-bold text-white/90">{review.writer}</span>
                        </div>
                        <div className="flex items-center gap-1 rounded border border-amber-400/90 bg-amber-500/45 px-1.5 py-0.5 shadow-[0_0_10px_rgba(245,158,11,0.35)]">
                            <Star size={10} className="fill-amber-100 text-amber-100" />
                            <span className="text-[10px] font-bold text-amber-50">{review.rating}.0</span>
                        </div>
                    </div>
                    <p className="text-xs text-white/70 leading-relaxed mb-2">"{review.comment}"</p>
                    <div className="text-right">
                        <span className="text-[9px] text-white/30 font-mono">{review.date}</span>
                    </div>
                </div>
            ))}
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-white/10 bg-slate-900 flex justify-center items-center gap-4">
            <button 
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
                <ChevronLeft size={16} className="text-white" />
            </button>
            
            <span className="text-xs font-bold text-white/60 font-mono">
                {currentPage} / {totalPages}
            </span>

            <button 
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
                <ChevronRight size={16} className="text-white" />
            </button>
        </div>

      </div>
    </div>
  );
};

export default ReviewsListModal;
