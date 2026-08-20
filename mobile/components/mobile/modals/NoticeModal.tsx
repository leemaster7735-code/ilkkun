import React from 'react';
import { Bell, X } from 'lucide-react';

interface NoticeModalProps {
  onClose: () => void;
}

/** 레거시 헤더 드롭다운용 — 더미 목록 제거. 알림은 사이드 메뉴「공지사항」(페이지 공지 허브)에서 확인 */
const NoticeModal: React.FC<NoticeModalProps> = ({ onClose }) => {
    const notices: { id: number; title: string; date: string; type: string }[] = [];

    return (
        <>
            <div className="fixed inset-0 top-24 z-[40] bg-black/60 backdrop-blur-[2px] animate-[fadeIn_0.5s_ease-out]" onClick={onClose}></div>
            <div className="fixed top-24 left-0 right-0 z-[50] bg-[#0f172a]/95 backdrop-blur-3xl border-b border-white/10 rounded-b-[2rem] shadow-[0_20px_40px_-10px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[70vh] origin-top animate-[slideDownMenu_0.7s_cubic-bezier(0.2,0.8,0.2,1)]">
                <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
                <div className="absolute bottom-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent"></div>
                
                <div className="p-5 flex justify-between items-center bg-white/5 relative">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2 font-['Orbitron'] tracking-wider">
                         <Bell size={18} className="text-red-500 fill-red-500/20" /> ALERTS
                    </h3>
                    <button onClick={onClose} className="p-2 rounded-full bg-black/20 text-white/60 hover:text-white transition-colors">
                        <X size={18} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar pb-8">
                    {notices.length === 0 ? (
                        <p className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-6 text-center text-sm text-white/50 leading-relaxed">
                            표시할 시스템 알림이 없습니다.
                            <br />
                            <span className="text-[11px] text-white/35">메뉴의「공지사항」에서 각 페이지 상단 공지를 확인할 수 있습니다.</span>
                        </p>
                    ) : null}
                    {notices.map((notice, idx) => (
                        <div 
                            key={notice.id} 
                            className="p-4 rounded-xl bg-gradient-to-br from-white/5 to-transparent hover:from-white/10 transition-colors border border-white/5 group cursor-pointer active:scale-[0.98] duration-200"
                            style={{ animation: `fadeIn 0.5s ease-out ${idx * 0.1}s backwards` }}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border tracking-wider uppercase ${
                                    notice.type === '중요' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 
                                    notice.type === '업데이트' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-slate-500/10 text-slate-400 border-slate-500/20'
                                }`}>{notice.type}</span>
                                <span className="text-[9px] text-white/30 font-mono tracking-widest">{notice.date}</span>
                            </div>
                            <p className="text-sm text-white/90 font-medium group-hover:text-white transition-colors">{notice.title}</p>
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
};

export default NoticeModal;