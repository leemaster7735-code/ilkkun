import React from 'react';
import { Link2, Unplug } from 'lucide-react';
import { adminTabApiLinkTitle, isAdminTabApiLinked } from '../../../services/admin/adminTabApiLinkRegistry';

type AdminApiLinkIndicatorProps = {
  tabKey: string;
  /** pill: 사이드바 기본 — 아이콘+짧은 라벨 / dot: 점만 / dot-with-label: 점+텍스트 */
  variant?: 'pill' | 'dot' | 'dot-with-label';
};

/**
 * REST 연동 여부를 사이드바에서 한눈에 보이게 표시합니다.
 */
const AdminApiLinkIndicator: React.FC<AdminApiLinkIndicatorProps> = ({ tabKey, variant = 'pill' }) => {
  const linked = isAdminTabApiLinked(tabKey);
  const title = adminTabApiLinkTitle(tabKey);

  const dot = (
    <span
      className={
        linked
          ? 'h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.85)] motion-safe:animate-pulse'
          : 'h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.55)]'
      }
      aria-hidden
    />
  );

  if (variant === 'dot-with-label') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5" title={title}>
        {dot}
        <span
          className={`text-[9px] font-black uppercase tracking-wider ${linked ? 'text-cyan-100/95' : 'text-rose-200/90'}`}
        >
          {linked ? '연동' : '비연동'}
        </span>
      </span>
    );
  }

  if (variant === 'dot') {
    return (
      <span className="inline-flex shrink-0 items-center justify-center" title={title} aria-label={title}>
        {dot}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1 py-0.5 text-[8px] font-black uppercase leading-none tracking-wide ${
        linked
          ? 'border-cyan-400/45 bg-gradient-to-r from-cyan-500/25 via-teal-500/15 to-cyan-600/10 text-cyan-50 shadow-[0_0_14px_rgba(34,211,238,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]'
          : 'border-rose-400/30 bg-rose-950/50 text-rose-100/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
      }`}
      title={title}
      aria-label={title}
    >
      {linked ? (
        <>
          <Link2 className="h-2.5 w-2.5 shrink-0 text-cyan-100" strokeWidth={2.6} aria-hidden />
          API
        </>
      ) : (
        <>
          <Unplug className="h-2.5 w-2.5 shrink-0 text-rose-200/90" strokeWidth={2.6} aria-hidden />
          로컬
        </>
      )}
    </span>
  );
};

export default AdminApiLinkIndicator;
