
import React from 'react';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import { ArrowRight, ScanLine, Shield, User, Building2 } from 'lucide-react';
import { AppView, UserRole } from '../../../types';
import LoginRocketHero from '../common/LoginRocketHero';

interface RoleSelectViewProps {
  setCurrentView: (view: AppView) => void;
  setUserRole: (role: UserRole) => void;
}

const RoleSelectView: React.FC<RoleSelectViewProps> = ({ setCurrentView, setUserRole }) => {
  const TacticalCard = ({
    step,
    title,
    subtitle,
    description,
    icon: Icon,
    onClick,
    activeColor = 'amber',
  }: {
    step: string;
    title: string;
    subtitle: string;
    description: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    onClick: () => void;
    activeColor?: 'amber' | 'cyan';
  }) => {
    const isAmber = activeColor === 'amber';

    const borderColor = isAmber ? 'border-amber-500/30' : 'border-cyan-500/30';
    const hoverBorder = isAmber ? 'group-hover:border-amber-500' : 'group-hover:border-cyan-500';
    const iconColor = isAmber ? 'text-amber-400' : 'text-cyan-400';
    const iconBg = isAmber ? 'bg-amber-500/10' : 'bg-cyan-500/10';
    const progressColor = isAmber ? 'bg-amber-500' : 'bg-cyan-500';

    return (
      <button
        type="button"
        onClick={onClick}
        className={`
            group relative w-full text-left rounded-xl bg-[#151c24] border ${borderColor} shadow-lg overflow-hidden transition-all duration-300
            ${hoverBorder} active:scale-[0.98]
        `}
      >
        <div className={`absolute top-0 left-0 w-1 h-full ${progressColor} opacity-50 group-hover:opacity-100 transition-opacity z-10`} />

        <div className="flex items-center gap-2 px-3 py-2 bg-[#1a202c] border-b border-[#2d3748] group-hover:bg-[#232b38] transition-colors">
          <div className="flex items-center justify-center w-5 h-5 bg-[#2d3748] rounded-[4px] text-gray-300 group-hover:text-white transition-colors">
            <span className="text-[9px]">{step}</span>
          </div>
          <h3 className="text-[11px] text-gray-100 tracking-tight flex items-center gap-2 group-hover:text-white transition-colors min-w-0">
            <span className="truncate">{title}</span>
          </h3>
          <div className="ml-auto flex gap-1">
            <div className={`w-1.5 h-1.5 rounded-full ${progressColor} animate-pulse`} />
          </div>
        </div>

        <div className="p-2.5 flex items-start justify-between relative gap-2">
          <div className="flex flex-col gap-0.5 z-10 min-w-0 flex-1">
            <span className={`text-[9px] ${iconColor} tracking-wide flex items-center gap-1`}>{subtitle}</span>
            <p className="text-[10px] text-gray-400 leading-snug break-keep line-clamp-3">{description}</p>
          </div>

          <div
            className={`relative w-9 h-9 flex items-center justify-center rounded-lg border border-white/5 ${iconBg} group-hover:scale-105 transition-transform duration-300 shrink-0`}
          >
            <Icon size={18} className={iconColor} />
          </div>

          <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,rgba(255,255,255,0.01)_10px,rgba(255,255,255,0.01)_20px)] opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity" />
        </div>

        <div className="px-3 pb-2 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
          <span className={`text-[9px] ${iconColor}`}>선택하기</span>
          <ArrowRight size={11} className={iconColor} />
        </div>
      </button>
    );
  };

  return (
    <div
      className="mil-role-page relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#050B14] ilkkun-brand-gugi text-gray-300"
      data-ilkkun-gugi-role-select=""
    >
      {/* data-ilkkun-gugi-role-select + #mobile-scope — mobile.theme 의 Pretendard inherit 보다 우선 */}
      <style>{`
        #mobile-scope[data-active-view='MOBILE_ROLE_SELECT'] .mil-role-page,
        #mobile-scope[data-active-view='MOBILE_ROLE_SELECT'] .mil-role-page *,
        #mobile-scope[data-active-view='MOBILE_ROLE_SELECT'] .mil-role-page *::before,
        #mobile-scope[data-active-view='MOBILE_ROLE_SELECT'] .mil-role-page *::after,
        #mobile-scope [data-ilkkun-gugi-role-select],
        #mobile-scope [data-ilkkun-gugi-role-select] *,
        #mobile-scope [data-ilkkun-gugi-role-select] *::before,
        #mobile-scope [data-ilkkun-gugi-role-select] *::after {
          font-family: 'Gugi', sans-serif !important;
        }
      `}</style>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,#020617_0%,#050B14_38%,#0c1220_100%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage: `linear-gradient(rgba(148,163,184,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.06)_1px,transparent_1px)`,
          backgroundSize: '28px 28px',
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[min(22vh,180px)] bg-gradient-to-b from-cyan-500/12 via-transparent to-transparent" />

      <div className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden">
        <div className="flex w-full shrink-0 items-center justify-between border-b border-[#2d3748] bg-[#050B14]/95 px-4 pb-1.5 pt-6 shadow-md backdrop-blur-md">
          <div className="flex items-center gap-2">
            <MobilePremiumBackButton onClick={() => setCurrentView(AppView.MOBILE_LOGIN)} className="shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[8px] text-amber-500/85 tracking-[0.12em] leading-tight">ACCESS LEVEL</span>
              <span className="text-[13px] text-gray-100 tracking-tight leading-tight truncate">회원 유형 선택</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#151c24] border border-[#2d3748] rounded-full shrink-0">
            <Shield size={11} className="text-emerald-500" />
            <span className="text-[8px] text-gray-400">SECURE</span>
          </div>
        </div>

        {/* 상단바 아래 ~ 세로중앙 사이의 중점( flex 1:3 비율 상단 구간 끝 )에 로켓. 제목은 로켓 아래 약 5줄 분량(mt-24). */}
        <div className="relative z-20 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-3 pb-2 [-webkit-overflow-scrolling:touch]">
          <div className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-[1]" aria-hidden="true" />
              <div className="flex shrink-0 flex-col items-center px-1 text-center">
                <LoginRocketHero className="mb-0" />
                <h2 className="mt-24 leading-snug text-gray-100">
                  <span
                    data-ilkkun-brand-wordmark
                    className="ilkkun-brand-gugi text-transparent bg-clip-text bg-gradient-to-r from-cyan-200 via-sky-300 to-violet-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]"
                  >
                    일꾼 플랫폼
                  </span>
                  <span className="text-[15px] text-gray-100">에 오신 것을 환영합니다</span>
                </h2>
                <p className="mt-1.5 max-w-[300px] px-1 text-[9px] leading-snug text-gray-500">
                  가입하시려는 계정 유형을 선택해 주세요. 유형에 따라 제공 기능이 달라집니다.
                </p>
              </div>
              <div className="flex min-h-0 flex-[3] flex-col pt-3">
                <div className="grid w-full shrink-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                  <TacticalCard
                    step="01"
                    title="개인 회원 (일꾼)"
                    subtitle="Worker"
                    description="현장직 · 기술자 · 프리랜서"
                    icon={User}
                    activeColor="cyan"
                    onClick={() => {
                      setUserRole(UserRole.WORKER);
                      setCurrentView(AppView.MOBILE_SIGNUP);
                    }}
                  />

                  <TacticalCard
                    step="02"
                    title="기업 회원"
                    subtitle="Business"
                    description="채용 · 현장 관리가 필요한 사업주"
                    icon={Building2}
                    activeColor="amber"
                    onClick={() => {
                      setUserRole(UserRole.EMPLOYER);
                      setCurrentView(AppView.MOBILE_SIGNUP);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="z-20 shrink-0 border-t border-[#2d3748] bg-[#0c1219] px-2 py-1.5 text-center">
          <div className="flex flex-col items-center gap-0.5 opacity-45">
            <div className="flex items-center justify-center gap-1">
              <ScanLine size={10} className="text-gray-400 animate-pulse shrink-0" />
              <p className="text-[8px] text-gray-500 tracking-wide">본인 확인 절차가 필요합니다</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoleSelectView;
