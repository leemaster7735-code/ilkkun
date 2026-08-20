import React, { memo, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  getPageNoticesForPage,
  resolvePageNoticeKey,
  subscribePageNotices,
  syncPageNoticesFromServer,
  type PageNoticeItem,
} from '../../../services/pageNotices/pageNoticeStore';
import PageNoticeDetailModal from '../modals/PageNoticeDetailModal';
import { MOBILE_PAGE_NOTICE_SHELL_CLASS } from './mobileListingCardShell';

type Variant = 'subpage' | 'dark' | 'community' | 'light' | 'red' | 'chat';

const variantTone: Record<
  Variant,
  {
    label: string;
    rowHover: string;
    chevron: string;
    hairline: string;
    text?: string;
    row?: string;
  }
> = {
  subpage: {
    label: 'rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-amber-200',
    rowHover: 'hover:bg-amber-500/[0.06]',
    chevron: 'text-amber-200/60',
    hairline: 'border-b border-amber-500/15',
  },
  dark: {
    label: 'rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-cyan-200/90',
    rowHover: 'hover:bg-white/[0.04]',
    chevron: 'text-white/45',
    hairline: 'border-b border-white/10',
  },
  community: {
    label: 'community-notice-badge',
    rowHover: 'hover:bg-amber-500/[0.08]',
    chevron: 'text-amber-300/90',
    hairline: 'border-b border-amber-500/25',
    text: 'text-amber-50',
    row: 'bg-transparent',
  },
  light: {
    label:
      'rounded-md border border-indigo-300 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-indigo-800',
    rowHover: 'hover:bg-indigo-500/[0.08]',
    chevron: 'text-indigo-600/70',
    hairline: 'border-b border-[#b0c0d4]',
  },
  red: {
    label: 'rounded-md border border-red-400 bg-red-50 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-red-700',
    rowHover: 'hover:bg-red-100/60',
    chevron: 'text-red-600/80',
    hairline: 'border-b border-red-200',
    text: 'text-slate-800',
  },
  chat: {
    label:
      'rounded-md border border-amber-400/55 bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.15)]',
    rowHover: 'hover:bg-amber-500/[0.08]',
    chevron: 'text-amber-300/90',
    hairline: 'border-b border-amber-500/35',
    text: 'text-amber-50',
    row: 'bg-gradient-to-r from-amber-950/95 via-[#1c1608] to-slate-900/95',
  },
};

export interface PageNoticeBannerProps {
  pageTitle: string;
  variant?: Variant;
  className?: string;
  /** 목록 상단 AI 토글 등과 붙일 때 행 세로 패딩 축소 */
  dense?: boolean;
}

const PageNoticeBanner: React.FC<PageNoticeBannerProps> = ({
  pageTitle,
  variant = 'subpage',
  className = '',
  dense = false,
}) => {
  const key = resolvePageNoticeKey(pageTitle);
  const [items, setItems] = useState(() => (key ? getPageNoticesForPage(pageTitle) : []));
  const [detailItem, setDetailItem] = useState<PageNoticeItem | null>(null);
  const tone = variantTone[variant];
  const modalAccent =
    variant === 'community'
      ? 'community'
      : variant === 'dark' || variant === 'chat'
        ? 'dark'
        : variant === 'light'
          ? 'default'
          : variant === 'red'
            ? 'red'
            : 'default';

  useEffect(() => {
    if (!resolvePageNoticeKey(pageTitle)) {
      setItems([]);
      return;
    }
    const apply = () => setItems(getPageNoticesForPage(pageTitle));
    apply();
    void syncPageNoticesFromServer().finally(() => apply());
    return subscribePageNotices(apply);
  }, [pageTitle]);

  useEffect(() => {
    setDetailItem(null);
  }, [pageTitle]);

  if (!key || items.length === 0) return null;

  const outerShellClass =
    variant === 'community'
      ? `shrink-0 overflow-hidden ${className}`
      : variant === 'subpage'
        ? `shrink-0 ${MOBILE_PAGE_NOTICE_SHELL_CLASS} ${className}`
        : `shrink-0 ${tone.hairline} ${className}`;

  return (
    <>
      <div className={outerShellClass} role="region" aria-label="페이지 공지">
        {items.map((notice) => (
          <button
            key={notice.id}
            type="button"
            onClick={() => setDetailItem(notice)}
            className={`flex w-full items-center gap-2 border-b border-white/[0.06] px-3 text-left transition-colors last:border-b-0 ${dense ? 'py-1.5' : 'py-3'} ${tone.row ?? ''} ${tone.rowHover}`}
          >
            <span className={`shrink-0 ${tone.label}`}>
              {variant === 'community' ? '★ 공지' : '공지'}
            </span>
            <span
              className={`min-w-0 flex-1 truncate text-[13px] font-semibold leading-tight ${tone.text ?? (variant === 'light' ? 'text-stone-800' : 'text-white/95')}`}
            >
              {notice.title}
            </span>
            <ChevronRight size={18} className={`shrink-0 ${tone.chevron}`} aria-hidden />
          </button>
        ))}
      </div>

      <PageNoticeDetailModal
        open={detailItem != null}
        onClose={() => setDetailItem(null)}
        items={detailItem ? [detailItem] : []}
        accent={modalAccent}
      />
    </>
  );
};

export default memo(PageNoticeBanner);
