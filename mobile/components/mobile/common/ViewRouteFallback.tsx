import React, { memo } from 'react';

/** 라우트 lazy chunk 로딩 — 전체 화면 스피너 대신 가벼운 플레이스홀더 */
const ViewRouteFallback: React.FC<{ tone?: 'dark' | 'light' }> = memo(({ tone = 'dark' }) => {
  const dark = tone === 'dark';
  return (
    <div
      className={`flex h-full min-h-0 w-full flex-1 flex-col items-center justify-center ${
        dark ? 'bg-black text-white/70' : 'bg-[#d4dce8] text-slate-600'
      }`}
      aria-busy="true"
      aria-label="화면 불러오는 중"
    >
      <div
        className={`h-9 w-9 animate-spin rounded-full border-2 border-t-transparent ${
          dark ? 'border-white/25 border-t-cyan-400/90' : 'border-slate-300 border-t-slate-600'
        }`}
      />
    </div>
  );
});

ViewRouteFallback.displayName = 'ViewRouteFallback';

export default ViewRouteFallback;
