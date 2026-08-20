
import React, { useState, useEffect, useRef } from 'react';
import { Users, UserPlus, Clock, Zap, Ban, UserMinus } from 'lucide-react';

interface StatsCardsProps {
    totalUsers: number;
    newUsersToday: number;
    pendingApproval: number;
    liveMatches: number;
    unmatched: number;
    withdrawn: number;
    /** false면 전체·신규·승인대기 카드는 숨기고(사이드바로 이동 시) 나머지 지표만 표시 */
    showMemberMetrics?: boolean;
    /** false면 진행중/실패/탈퇴 카드 숨김(상단바로 이전 시) */
    showMatchStats?: boolean;
}

const useFlashOnUpdate = (value: number) => {
    const [flash, setFlash] = useState(false);
    const prevValue = useRef(value);

    useEffect(() => {
        if (prevValue.current !== value) {
            setFlash(true);
            const timer = setTimeout(() => setFlash(false), 1000);
            prevValue.current = value;
            return () => clearTimeout(timer);
        }
    }, [value]);

    return flash;
};

const StatsCards: React.FC<StatsCardsProps> = ({ 
    totalUsers, newUsersToday, pendingApproval, liveMatches, unmatched, withdrawn,
    showMemberMetrics = true,
    showMatchStats = true,
}) => {
    const flashTotal = useFlashOnUpdate(totalUsers);
    const flashNew = useFlashOnUpdate(newUsersToday);
    const flashMatch = useFlashOnUpdate(liveMatches);

    // 공통 카드 스타일 추출
    const cardBaseStyle = "group relative overflow-hidden rounded-xl p-5 border transition-all duration-300 bg-slate-950/80 backdrop-blur-xl h-32 flex flex-col justify-between";

    if (!showMemberMetrics && !showMatchStats) {
        return null;
    }

    return (
        /* 반응형 그리드: 기본 1열, 640px 이상 2열, 1024px 이상 3열, 1536px 이상 6열 */
        <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${
                showMemberMetrics && showMatchStats ? '2xl:grid-cols-6' : ''
            }`}
        >
            {/* 전체 회원수 */}
            {showMemberMetrics && (
            <div className={`${cardBaseStyle} ${flashTotal ? 'border-cyan-400 shadow-[0_0_30px_rgba(6,182,212,0.3)]' : 'border-cyan-500/20 shadow-lg hover:border-cyan-400/50'}`}>
                <div className="flex justify-between items-start">
                    <div className="p-2.5 rounded-lg bg-cyan-950/50 text-cyan-400 border border-cyan-500/20"><Users size={20} /></div>
                    <span className="text-[10px] text-cyan-400 font-bold tracking-widest uppercase">Total</span>
                </div>
                <div>
                    <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">전체 회원수</p>
                    <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">{totalUsers.toLocaleString()}</h3>
                </div>
            </div>
            )}

            {/* 신규 회원 */}
            {showMemberMetrics && (
            <div className={`${cardBaseStyle} ${flashNew ? 'border-blue-400 shadow-[0_0_30px_rgba(59,130,246,0.3)]' : 'border-blue-500/20 shadow-lg hover:border-blue-400/50'}`}>
                <div className="flex justify-between items-start">
                    <div className="p-2.5 rounded-lg bg-blue-950/50 text-blue-400 border border-blue-500/20"><UserPlus size={20} /></div>
                    <span className="text-[10px] text-blue-400 font-bold tracking-widest uppercase">New</span>
                </div>
                <div>
                    <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">금일 신규 가입</p>
                    <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">+{newUsersToday}</h3>
                </div>
            </div>
            )}

            {/* 승인 대기 */}
            {showMemberMetrics && (
            <div className={`${cardBaseStyle} ${pendingApproval > 0 ? 'border-amber-400 shadow-[0_0_30px_rgba(245,158,11,0.2)]' : 'border-amber-500/20 shadow-lg hover:border-amber-400/50'}`}>
                <div className="flex justify-between items-start">
                    <div className="p-2.5 rounded-lg bg-amber-950/50 text-amber-400 border border-amber-500/20">
                        <Clock size={20} className={pendingApproval > 0 ? 'animate-pulse' : ''} />
                    </div>
                    <span className="text-[10px] text-amber-400 font-bold tracking-widest uppercase">Pending</span>
                </div>
                <div>
                    <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">가입 승인 대기</p>
                    <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">{pendingApproval}</h3>
                </div>
            </div>
            )}

            {/* 실시간 매칭 / 미매칭 / 탈퇴 — 상단바로 옮긴 경우 숨김 */}
            {showMatchStats && (
                <>
                    <div className={`${cardBaseStyle} ${flashMatch ? 'border-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.3)]' : 'border-emerald-500/20 shadow-lg hover:border-emerald-400/50'}`}>
                        <div className="flex justify-between items-start">
                            <div className="p-2.5 rounded-lg bg-emerald-950/50 text-emerald-400 border border-emerald-500/20"><Zap size={20} className="animate-pulse" /></div>
                            <span className="text-[10px] text-emerald-400 font-bold tracking-widest uppercase">Live</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">진행중 매칭</p>
                            <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">{liveMatches}</h3>
                        </div>
                    </div>

                    <div className={`${cardBaseStyle} border-rose-500/20 shadow-lg hover:border-rose-400/50`}>
                        <div className="flex justify-between items-start">
                            <div className="p-2.5 rounded-lg bg-rose-950/50 text-rose-400 border border-rose-500/20"><Ban size={20} /></div>
                            <span className="text-[10px] text-rose-400 font-bold tracking-widest uppercase">Missed</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">실패한 매칭</p>
                            <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">{unmatched}</h3>
                        </div>
                    </div>

                    <div className={`${cardBaseStyle} border-purple-500/20 shadow-lg hover:border-purple-400/50`}>
                        <div className="flex justify-between items-start">
                            <div className="p-2.5 rounded-lg bg-purple-950/50 text-purple-400 border border-purple-500/20"><UserMinus size={20} /></div>
                            <span className="text-[10px] text-purple-400 font-bold tracking-widest uppercase">Left</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-white/40 uppercase mb-0.5">탈퇴 회원수</p>
                            <h3 className="text-3xl font-['Gugi'] font-bold text-white leading-none">{withdrawn}</h3>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default StatsCards;
