import React from 'react';
import { CalendarRange } from 'lucide-react';
import ListingDurationSettingsCard from './ListingDurationSettingsCard';
import MobileMatchFeeSettingsCard from './MobileMatchFeeSettingsCard';
import MonthlyFlatPassAdminSection from './MonthlyFlatPassAdminSection';

/**
 * 일꾼정산 → 등록비관리
 * - `ListingDurationSettingsCard`: 모바일 글 등록 노출 기간·페이지별 건당 등록비
 * - `MobileMatchFeeSettingsCard`: 「모바일매칭비용」 건당매칭비용 + 정산 집계
 */
export default function RegistrationFeeAdminPanel() {
  return (
    <div className="admin-page admin-registration_fee_mgmt space-y-6 animate-[fadeIn_0.5s_ease-out]">
      <header className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-slate-900/80 via-violet-950/25 to-cyan-950/20 px-5 py-4 shadow-[0_0_40px_rgba(99,102,241,0.12)] backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-500/30 to-cyan-500/15 text-violet-100 shadow-inner">
            <CalendarRange size={22} strokeWidth={2.2} aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">등록비관리</h2>
            <p className="mt-0.5 max-w-2xl text-[12px] leading-relaxed text-white/55 sm:text-[13px]">
              모바일에서 카테고리별로 적용되는 <span className="text-cyan-200/90">최대 노출 일수</span>·
              <span className="text-violet-200/90">건당 등록비(원)</span>와 매칭 신청 시 받는{' '}
              <span className="text-cyan-200/90">건당매칭비용(원)</span>을 설정합니다. 변경 후 저장하면 모바일 앱이
              동일 규칙으로 포인트를 결제합니다.
            </p>
          </div>
        </div>
      </header>
      <ListingDurationSettingsCard />
      <MobileMatchFeeSettingsCard />
      <MonthlyFlatPassAdminSection />
    </div>
  );
}
