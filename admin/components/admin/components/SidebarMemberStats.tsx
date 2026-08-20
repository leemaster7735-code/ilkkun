import React, { useEffect, useRef, useState } from 'react';
import { Ban, UserMinus, Users, UserPlus } from 'lucide-react';

export interface SidebarMemberStatsProps {
  totalUsers: number;
  newUsersToday: number;
  unmatched: number;
  withdrawn: number;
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

/** 사이드바 폭(w-64)에 맞춘 회원 요약 카드 — 기존 StatsCards 상단 3개와 동일 지표 */
const SidebarMemberStats: React.FC<SidebarMemberStatsProps> = ({
  totalUsers,
  newUsersToday,
  unmatched,
  withdrawn,
}) => {
  const flashTotal = useFlashOnUpdate(totalUsers);
  const flashNew = useFlashOnUpdate(newUsersToday);

  const card =
    'group relative overflow-hidden rounded-xl px-3 py-3 border transition-all duration-300 bg-slate-950/80 backdrop-blur-xl flex flex-col justify-between gap-2 min-h-[88px]';

  return (
    <div className="space-y-3">
      <div
        className={`${card} ${
          flashTotal
            ? 'border-lime-400 shadow-[0_0_24px_rgba(132,204,22,0.25)]'
            : 'border-lime-500/25 shadow-lg hover:border-lime-400/45'
        }`}
      >
        <div className="flex justify-between items-start gap-2">
          <div className="p-2 rounded-lg bg-[#061208]/80 text-lime-400 border border-lime-500/25 shrink-0">
            <Users size={18} />
          </div>
          <span className="text-[9px] text-lime-400 font-bold tracking-widest uppercase">Total</span>
        </div>
        <div>
          <p className="text-[9px] font-bold text-[#8aab82]/75 uppercase mb-0.5">전체 회원수</p>
          <p className="text-2xl font-['Gugi'] font-bold text-[#e8f5e4] leading-none tabular-nums">
            {totalUsers.toLocaleString()}
          </p>
        </div>
      </div>

      <div
        className={`${card} ${
          flashNew
            ? 'border-blue-400 shadow-[0_0_24px_rgba(59,130,246,0.28)]'
            : 'border-blue-500/20 shadow-lg hover:border-blue-400/45'
        }`}
      >
        <div className="flex justify-between items-start gap-2">
          <div className="p-2 rounded-lg bg-blue-950/50 text-blue-400 border border-blue-500/20 shrink-0">
            <UserPlus size={18} />
          </div>
          <span className="text-[9px] text-blue-400 font-bold tracking-widest uppercase">New</span>
        </div>
        <div>
          <p className="text-[9px] font-bold text-[#8aab82]/75 uppercase mb-0.5">금일 신규 가입</p>
          <p className="text-2xl font-['Gugi'] font-bold text-[#e8f5e4] leading-none tabular-nums">
            +{newUsersToday}
          </p>
        </div>
      </div>

      <div className={`${card} border-rose-500/20 shadow-lg hover:border-rose-400/45`}>
        <div className="flex justify-between items-start gap-2">
          <div className="p-2 rounded-lg bg-rose-950/50 text-rose-400 border border-rose-500/20 shrink-0">
            <Ban size={18} />
          </div>
          <span className="text-[9px] text-rose-400 font-bold tracking-widest uppercase">Missed</span>
        </div>
        <div>
          <p className="text-[9px] font-bold text-[#8aab82]/75 uppercase mb-0.5">실패한 매칭</p>
          <p className="text-2xl font-['Gugi'] font-bold text-[#e8f5e4] leading-none tabular-nums">{unmatched}</p>
        </div>
      </div>

      <div className={`${card} border-purple-500/20 shadow-lg hover:border-purple-400/45`}>
        <div className="flex justify-between items-start gap-2">
          <div className="p-2 rounded-lg bg-purple-950/50 text-purple-400 border border-purple-500/20 shrink-0">
            <UserMinus size={18} />
          </div>
          <span className="text-[9px] text-purple-400 font-bold tracking-widest uppercase">Left</span>
        </div>
        <div>
          <p className="text-[9px] font-bold text-[#8aab82]/75 uppercase mb-0.5">탈퇴 회원수</p>
          <p className="text-2xl font-['Gugi'] font-bold text-[#e8f5e4] leading-none tabular-nums">{withdrawn}</p>
        </div>
      </div>
    </div>
  );
};

export default SidebarMemberStats;
