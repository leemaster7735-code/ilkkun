/**
 * 일당 목록 상단 필터 — 일당 전용 (전체 분야 · 시/도 · 시/군/구)
 */
import React from 'react';
import { DAILY_PAGE_ACCENT } from './theme/dailyPageTheme';
import DailyCategoryFilter from './DailyCategoryFilter';
import { MOBILE_LIST_PAGE_FILTER_INNER } from '../mobile/common/mobileListingCardShell';
import ListPageAddressFilterRow from '../mobile/common/ListPageAddressFilterRow';

/** 회원유형 필터 — 전체 / 개인회원 / 기업회원 (일당은 개인·기업 모두 등록 가능) */
export type RecruitMemberScope = 'all' | 'personal' | 'employer';

const MEMBER_SCOPE_OPTIONS: { key: RecruitMemberScope; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'personal', label: '개인회원' },
  { key: 'employer', label: '기업회원' },
];

export type DailyListPageFiltersProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
  memberScope: RecruitMemberScope;
  onSelectMemberScope: (scope: RecruitMemberScope) => void;
  addrSido: string;
  addrGungu: string;
  onAddrSidoChange: (sido: string) => void;
  onAddrGunguChange: (gungu: string) => void;
};

const DailyListPageFilters: React.FC<DailyListPageFiltersProps> = ({
  selectedCategory,
  onSelectCategory,
  memberScope,
  onSelectMemberScope,
  addrSido,
  addrGungu,
  onAddrSidoChange,
  onAddrGunguChange,
}) => {
  const selectBorder = DAILY_PAGE_ACCENT.selectBorder;
  const selectIcon = DAILY_PAGE_ACCENT.icon;

  return (
    <>
      <div className="px-3">
        <DailyCategoryFilter selectedCategory={selectedCategory} onSelectCategory={onSelectCategory} />
      </div>
      <div className={MOBILE_LIST_PAGE_FILTER_INNER}>
        <div className="mb-2 grid w-full max-w-full grid-cols-3 gap-2">
          {MEMBER_SCOPE_OPTIONS.map((opt) => {
            const active = memberScope === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onSelectMemberScope(opt.key)}
                className={`h-9 w-full rounded-lg border text-[11px] font-bold transition-all ${
                  active
                    ? DAILY_PAGE_ACCENT.chipActive
                    : 'border-emerald-500/15 bg-slate-900 text-white/55'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <ListPageAddressFilterRow
          addrSido={addrSido}
          addrGungu={addrGungu}
          onAddrSidoChange={onAddrSidoChange}
          onAddrGunguChange={onAddrGunguChange}
          selectBorderClass={selectBorder}
          selectIconClass={selectIcon}
        />
      </div>
    </>
  );
};

export default DailyListPageFilters;
