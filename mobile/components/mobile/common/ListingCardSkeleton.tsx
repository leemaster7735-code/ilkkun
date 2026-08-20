import React, { memo } from 'react';
import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../constants/recruitMemberPhotoLayout';

/**
 * 목록 카드 공통 스켈레톤 UI - 데이터 로딩 중에 표시
 * 은은한 shimmer 효과로 로딩 상태를 자연스럽게 표현
 */
const ListingCardSkeleton: React.FC<{ className?: string }> = memo(({ className = '' }) => {
  return (
    <div
      className={`relative overflow-hidden rounded-[1.25rem] border border-white/10 bg-slate-900/50 ${className}`}
    >
      <div className="relative z-10 p-3.5 pt-4">
        <div className="flex gap-3.5">
          {/* 좌측 이미지 박스 스켈레톤 */}
          <div className={`flex ${RECRUIT_MEMBER_PHOTO_COL} flex-col gap-1`}>
            <div className={`${RECRUIT_MEMBER_PHOTO_BOX} rounded-xl bg-slate-800/60 animate-pulse`} />
            <div className="h-6 w-full rounded-lg bg-slate-800/40 animate-pulse" />
          </div>

          {/* 우측 정보 컬럼 스켈레톤 */}
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
            {/* 제목 스켈레톤 */}
            <div className="h-5 w-3/4 rounded-lg bg-slate-800/60 animate-pulse" />
            <div className="h-4 w-1/2 rounded-lg bg-slate-800/40 animate-pulse" />

            {/* 메타 정보 스켈레톤 */}
            <div className="mt-1 space-y-1.5">
              <div className="h-3 w-full rounded-lg bg-slate-800/30 animate-pulse" />
              <div className="h-3 w-2/3 rounded-lg bg-slate-800/30 animate-pulse" />
            </div>

            {/* 하단 정보 스켈레톤 */}
            <div className="mt-2 h-3 w-1/3 rounded-lg bg-slate-800/40 animate-pulse" />
          </div>
        </div>

        {/* 푸터 스켈레톤 */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
          <div className="h-6 w-12 rounded-lg bg-slate-800/40 animate-pulse" />
          <div className="h-6 w-12 rounded-lg bg-slate-800/40 animate-pulse" />
          <div className="ml-auto h-6 w-20 rounded-lg bg-slate-800/60 animate-pulse" />
        </div>
      </div>

      {/* Shimmer 효과 */}
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none" />
    </div>
  );
});

/**
 * 심부름 카드 전용 스켈레톤 - 글리프 박스 포함
 */
export const ErrandCardSkeleton: React.FC<{ className?: string }> = memo(({ className = '' }) => {
  return (
    <div
      className={`relative overflow-hidden rounded-[1.25rem] border border-amber-500/25 bg-gradient-to-b from-slate-900/95 via-[#0b1528] to-slate-950/50 ${className}`}
    >
      <div className="relative z-10 p-3.5 pt-4">
        <div className="flex gap-3.5">
          {/* 좌측 글리프 박스 */}
          <div className="flex w-28 shrink-0 flex-col gap-1">
            <div className="h-28 w-28 shrink-0 rounded-xl border border-white/10 bg-slate-800/60 animate-pulse" />
            <div className="flex w-full flex-col gap-1">
              <div className="h-6 w-full rounded-lg bg-slate-800/40 animate-pulse" />
              <div className="grid w-full grid-cols-2 gap-1">
                <div className="h-6 rounded-lg bg-slate-800/30 animate-pulse" />
                <div className="h-6 rounded-lg bg-slate-800/30 animate-pulse" />
              </div>
            </div>
          </div>

          {/* 우측 정보 */}
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
            <div className="h-5 w-3/4 rounded-lg bg-slate-800/60 animate-pulse" />
            <div className="h-4 w-1/2 rounded-lg bg-slate-800/40 animate-pulse" />
            <div className="mt-1 space-y-1.5">
              <div className="h-8 w-full rounded-lg bg-slate-800/30 animate-pulse" />
              <div className="h-8 w-full rounded-lg bg-slate-800/30 animate-pulse" />
            </div>
          </div>
        </div>

        {/* 하단 박스들 */}
        <div className="mt-1 space-y-1">
          <div className="h-7 w-full rounded-lg bg-slate-800/30 animate-pulse" />
          <div className="h-7 w-full rounded-lg bg-slate-800/30 animate-pulse" />
        </div>

        {/* 푸터 */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
          <div className="h-6 w-12 rounded-lg bg-slate-800/40 animate-pulse" />
          <div className="h-6 w-12 rounded-lg bg-slate-800/40 animate-pulse" />
          <div className="ml-auto h-6 w-20 rounded-lg bg-slate-800/60 animate-pulse" />
        </div>
      </div>

      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none" />
    </div>
  );
});

/**
 * 부동산 카드 전용 스켈레톤 - 연료/평수/계약 정보 포함
 */
export const StoreCardSkeleton: React.FC<{ className?: string }> = memo(({ className = '' }) => {
  return (
    <div
      className={`relative overflow-hidden rounded-[1.5rem] border border-amber-300/25 bg-slate-900/50 ${className}`}
    >
      <div className="relative p-4">
        <div className="flex gap-3.5">
          <div className="h-28 w-28 shrink-0 rounded-2xl bg-slate-800/60 animate-pulse" />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="h-5 w-3/4 rounded-lg bg-slate-800/60 animate-pulse" />
              <div className="h-5 w-12 rounded-full bg-slate-800/40 animate-pulse" />
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-2">
              <div className="h-10 rounded-lg bg-slate-800/30 animate-pulse" />
              <div className="h-10 rounded-lg bg-slate-800/30 animate-pulse" />
              <div className="h-10 rounded-lg bg-slate-800/30 animate-pulse" />
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="h-8 rounded-lg bg-slate-800/30 animate-pulse" />
          <div className="h-8 rounded-lg bg-slate-800/30 animate-pulse" />
        </div>
        <div className="mt-3 pt-2 border-t border-white/10 h-4 rounded-lg bg-slate-800/30 animate-pulse" />
      </div>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none" />
    </div>
  );
});

export default ListingCardSkeleton;
