
import React, { useState, useRef, useEffect } from 'react';
import { Bell, X, Info, Zap, Settings, CheckCircle, ChevronRight } from 'lucide-react';
import { useNotificationPolling } from '../../services/notification/notificationService';
import { ADMIN_API_POLL_MS } from '../../services/admin/adminApiPollInterval';
import { AppView } from '../../types';

interface NotificationBellProps {
    userId: string;
    variant?: 'mobile' | 'admin';
    setCurrentView?: (view: AppView) => void;
}

const NotificationBell: React.FC<NotificationBellProps> = ({ userId, variant = 'mobile', setCurrentView }) => {
    const [isOpen, setIsOpen] = useState(false);
    // PC 관리자 Bearer(ILKKUN_ADMIN_TOKEN) ≠ 모바일 ilkkun-* 세션 — /api/notifications 는 후자만 허용
    const pollUserId = variant === 'admin' ? undefined : userId;
    const { notifications, unreadCount, markAsRead } = useNotificationPolling(pollUserId, ADMIN_API_POLL_MS);
    const popoverRef = useRef<HTMLDivElement>(null);

    const displayNotifications = notifications.slice(0, 5);
    const hasMore = notifications.length > 5;

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) setIsOpen(false);
        };
        if (isOpen) window.addEventListener('mousedown', handleClickOutside);
        return () => window.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const getTypeStyles = (type: string) => {
        switch (type) {
            case 'MATCH': return { icon: Zap, color: 'text-emerald-400', bg: 'bg-emerald-500/10' };
            case 'STATUS': return { icon: CheckCircle, color: 'text-blue-400', bg: 'bg-blue-500/10' };
            case 'NOTICE': return { icon: Info, color: 'text-amber-400', bg: 'bg-amber-500/10' };
            default: return { icon: Settings, color: 'text-slate-400', bg: 'bg-slate-500/10' };
        }
    };

    const handleViewAll = () => {
        setIsOpen(false);
        if (setCurrentView) {
            setCurrentView(AppView.MOBILE_NOTICE);
        }
    };

    return (
        <div className="relative" ref={popoverRef}>
            <button 
                onClick={() => setIsOpen(!isOpen)}
                className={`p-2 rounded-full transition-all relative ${variant === 'mobile' ? 'text-white/70 hover:text-white' : 'text-slate-400 hover:text-cyan-400 hover:bg-white/5'}`}
            >
                <Bell size={variant === 'mobile' ? 20 : 22} />
                {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 bg-red-500 text-[9px] font-bold text-white flex items-center justify-center rounded-full border-2 border-[#1b1f24] animate-bounce px-1">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className={`fixed md:absolute top-24 md:top-full right-4 md:right-0 mt-2 w-[calc(100vw-32px)] md:w-80 bg-[#0f172a]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.7)] z-[100] animate-[slideInUp_0.3s_ease-out] overflow-hidden`}>
                    <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
                        <div className="flex flex-col">
                            <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                <Bell size={14} className="text-cyan-400 drop-shadow-[0_0_5px_rgba(34,211,238,0.5)]" /> 알림 센터
                            </h3>
                            <p className="text-[8px] text-white/30 font-bold uppercase tracking-widest mt-0.5 ml-5">Alerts</p>
                        </div>
                        <button onClick={() => setIsOpen(false)} className="text-white/40 hover:text-white p-1"><X size={16} /></button>
                    </div>

                    <div className="max-h-96 overflow-y-auto custom-scrollbar">
                        {displayNotifications.length > 0 ? (
                            displayNotifications.map((note) => {
                                const styles = getTypeStyles(note.type);
                                return (
                                    <div 
                                        key={note.id} 
                                        onClick={() => { markAsRead(note.id); }}
                                        className={`p-4 border-b border-white/5 cursor-pointer hover:bg-white/5 transition-colors relative group ${!note.isRead ? 'bg-cyan-500/5' : ''}`}
                                    >
                                        {!note.isRead && <div className="absolute top-4 right-4 w-1.5 h-1.5 bg-cyan-500 rounded-full shadow-[0_0_5px_cyan]"></div>}
                                        <div className="flex gap-3">
                                            <div className={`w-10 h-10 rounded-xl ${styles.bg} flex items-center justify-center shrink-0 border border-white/5 shadow-inner`}>
                                                <styles.icon size={18} className={styles.color} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-bold text-white mb-0.5 truncate">{note.title}</p>
                                                <p className="text-[11px] text-white/50 leading-relaxed mb-1 line-clamp-2">{note.message}</p>
                                                <span className="text-[9px] text-white/20 font-['Gugi'] tracking-tighter">
                                                    {new Date(note.createdAt).toLocaleString()}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="py-12 flex flex-col items-center justify-center text-white/20">
                                <Bell size={32} className="mb-2 opacity-50" />
                                <p className="text-xs font-medium">새로운 알림이 없습니다.</p>
                            </div>
                        )}
                    </div>

                    {(hasMore || displayNotifications.length > 0) && (
                        <button 
                            onClick={handleViewAll}
                            className="w-full py-4 bg-white/5 hover:bg-white/10 text-[10px] text-cyan-400 font-bold uppercase tracking-widest border-t border-white/10 transition-colors flex items-center justify-center gap-2 group"
                        >
                            모든 알림 보기 {hasMore && `(${notifications.length})`}
                            <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default NotificationBell;
