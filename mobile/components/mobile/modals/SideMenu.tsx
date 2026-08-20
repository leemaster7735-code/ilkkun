
import React, { useEffect, useRef } from 'react';
import { X, Home, User, FileText, CreditCard as CreditCardIcon, Bell, LogOut, ChevronRight, Menu as MenuIcon, Settings, MapPin } from 'lucide-react';
import { AppView, isSuperAdmin } from '../../../types';
import { useAuth } from '../../../context/AuthContext';

interface SideMenuProps {
  isOpen: boolean;
  onClose: () => void;
  setCurrentView: (view: AppView) => void;
  /** 시스템 로그아웃 직전(세션·저장 키 정리) */
  onSystemLogout?: () => void;
}

const MENU_COLOR_MAP = {
  cyan: 'bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500/20',
  blue: 'bg-blue-500/10 text-blue-400 group-hover:bg-blue-500/20',
  green: 'bg-green-500/10 text-green-400 group-hover:bg-green-500/20',
  purple: 'bg-purple-500/10 text-purple-400 group-hover:bg-purple-500/20',
  amber: 'bg-amber-500/10 text-amber-400 group-hover:bg-amber-500/20',
  slate: 'bg-slate-500/10 text-slate-400 group-hover:bg-slate-500/20',
  teal: 'bg-teal-500/10 text-teal-400 group-hover:bg-teal-500/20',
} as const;

const SideMenu: React.FC<SideMenuProps> = ({ isOpen, onClose, setCurrentView, onSystemLogout }) => {
    const auth = useAuth();

    if (!isOpen) return null;

    const superAdmin = auth.user ? isSuperAdmin(auth.user.role, auth.user.name) : false;
    const menuItems = [
        { label: '홈으로', icon: Home, view: AppView.MOBILE_DASHBOARD, color: 'cyan' as const },
        ...(superAdmin
          ? [
              {
                label: '실시간 관제',
                icon: MapPin,
                view: AppView.ADMIN_MONITOR,
                color: 'teal' as const,
                beforeNavigate: () => {
                  try {
                    sessionStorage.setItem('ilkkun_monitor_back', AppView.MOBILE_DASHBOARD);
                  } catch {
                    /* ignore */
                  }
                },
              },
            ]
          : []),
        { label: '내 정보', icon: User, view: AppView.MOBILE_MY_INFO, color: 'blue' as const },
        { label: '결재 관리', icon: CreditCardIcon, view: AppView.MOBILE_PAYMENT, color: 'purple' as const },
        { label: '설정', icon: Settings, view: AppView.MOBILE_SETTINGS, color: 'slate' as const }, // Added Settings
        { label: '이용 내역', icon: FileText, view: AppView.MOBILE_JOB_HISTORY, color: 'green' as const },
        { label: '공지사항', icon: Bell, view: AppView.MOBILE_NOTICE, color: 'amber' as const },
    ];

    return (
        <>
            <div 
                className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-[2px] animate-[fadeIn_0.3s_ease-out]"
                onClick={onClose}
            ></div>
            
            <div 
                className="mil-side-menu fixed top-24 right-4 left-4 z-[90] bg-[#0f172a]/95 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[75vh] animate-[slideInDown_0.4s_cubic-bezier(0.16,1,0.3,1)]"
            >
                <div className="p-5 border-b border-white/10 flex justify-between items-center bg-white/5 relative">
                     <div className="flex items-center gap-3">
                         <div className="w-9 h-9 rounded-xl bg-cyan-500/10 flex items-center justify-center border border-cyan-500/20 shadow-[0_0_15px_rgba(6,182,212,0.2)]">
                             <MenuIcon size={16} className="text-cyan-400 drop-shadow-[0_0_5px_cyan]" />
                         </div>
                         <div className="flex flex-col">
                            <h3 className="text-sm font-bold text-white tracking-tight">시스템 메뉴</h3>
                            <p className="text-[8px] text-cyan-400/60 font-bold uppercase tracking-widest mt-0.5">Navigation</p>
                         </div>
                     </div>
                     <button onClick={onClose} className="p-2 text-white/40 hover:text-white transition-colors bg-white/5 rounded-full">
                        <X size={16} />
                     </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
                    <div className="grid grid-cols-1 gap-2">
                        {menuItems.map((item, idx) => (
                             <button 
                                key={idx}
                                onClick={() => {
                                    if ('beforeNavigate' in item && typeof item.beforeNavigate === 'function') {
                                        item.beforeNavigate();
                                    }
                                    if (item.view) setCurrentView(item.view);
                                    onClose();
                                }} 
                                className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all group hover:bg-white/5 active:scale-[0.98] border border-transparent hover:border-white/5"
                             >
                                <div className={`w-10 h-10 rounded-xl transition-all flex items-center justify-center shadow-inner group-hover:scale-110 ${MENU_COLOR_MAP[item.color]}`}>
                                    <item.icon size={20} />
                                </div>
                                <span className="flex-1 text-left text-sm font-bold text-white/80 group-hover:text-white tracking-tight">{item.label}</span>
                                <ChevronRight size={14} className="text-white/20 group-hover:text-cyan-400 transition-all" />
                            </button>
                        ))}
                    </div>
                    
                    <div className="my-4 h-px bg-white/5 mx-2"></div>
                    
                    <button 
                        type="button"
                        onClick={() => {
                            onSystemLogout?.();
                            onClose();
                        }} 
                        className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all hover:bg-red-500/5 group border border-transparent hover:border-red-500/10 mb-2"
                    >
                        <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center shadow-inner group-hover:scale-110"><LogOut size={20} /></div>
                        <span className="flex-1 text-left text-sm font-bold text-red-400/80 group-hover:text-red-400">시스템 로그아웃</span>
                        <ChevronRight size={14} className="text-red-500/20" />
                    </button>
                </div>
                
                <div className="p-4 bg-white/5 text-center">
                    <p className="text-[9px] text-white/20 font-mono tracking-[0.3em] uppercase">Urban Platform v1.0</p>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes slideInDown {
                    from { transform: translateY(-20px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
            `}} />
        </>
    );
};

export default SideMenu;
