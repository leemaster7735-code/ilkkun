import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import type { PageNoticeItem } from '../../../services/pageNotices/pageNoticeStore';

const PORTAL_ROOT_ID = 'ilkkun-portal-root';

function getNoticeModalContainer(): HTMLElement {
  if (typeof document === 'undefined') return null as unknown as HTMLElement;
  return document.getElementById(PORTAL_ROOT_ID) ?? document.body;
}

export interface PageNoticeDetailModalProps {
  open: boolean;
  onClose: () => void;
  items: PageNoticeItem[];
  /** 모바일 헤더 등과 겹치지 않도록 */
  accent?: 'default' | 'community' | 'dark' | 'red';
  /** 통합 공지함 등: 출처 페이지명(예. 구인) */
  contextLabel?: string;
}

const PageNoticeDetailModal: React.FC<PageNoticeDetailModalProps> = ({
  open,
  onClose,
  items,
  accent = 'default',
  contextLabel,
}) => {
  useEffect(() => {
    if (!open || items.length === 0) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, items.length]);

  if (!open || items.length === 0) return null;

  const barCls =
    accent === 'community'
      ? 'from-fuchsia-500/90 to-purple-600/80'
      : accent === 'dark'
        ? 'from-slate-600/90 to-slate-800/90'
        : accent === 'red'
          ? 'from-red-500/90 to-red-700/85'
          : 'from-amber-500/85 to-orange-600/75';

  const [first, ...rest] = items;

  /**
   * 오버레이에 safe-area 패딩만 주고, 시트는 그 안에서 max-height: min(100%, …) 로 맞춤 → 하단 잘림 방지.
   * 너비는 max 360px·calc(100vw - 여백)으로 PC에서도 좁은 카드처럼 보이게.
   */
  const overlayPad = {
    paddingTop: 'max(10px, env(safe-area-inset-top, 0px))',
    paddingRight: 'max(14px, env(safe-area-inset-right, 0px))',
    paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))',
    paddingLeft: 'max(14px, env(safe-area-inset-left, 0px))',
  } as React.CSSProperties;

  /** 100% = 오버레이 패딩 안쪽 높이 상한. --vh는 MobileApp과 동일(실제 가시 높이) */
  const sheetStyle: React.CSSProperties = {
    maxHeight: 'min(100%, 480px, calc(var(--vh, 1vh) * 68))',
  };

  const modal = (
    <div
      className="fixed inset-0 z-[10000] box-border flex min-h-0 flex-col items-stretch justify-end bg-black/65 text-white backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
      style={overlayPad}
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-notice-detail-title"
      onClick={onClose}
    >
      <div
        className="flex min-h-0 w-full max-w-full flex-col overflow-hidden rounded-t-[1.25rem] border border-white/10 bg-[#0b0f14] text-white shadow-2xl animate-[slideUp_0.25s_ease-out] sm:rounded-2xl"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <style>{`
          @keyframes slideUp {
            from { transform: translateY(100%); opacity: 0.85; }
            to { transform: translateY(0); opacity: 1; }
          }
        `}</style>

        <div className={`shrink-0 bg-gradient-to-r px-4 py-3 ${barCls}`}>
          <div className="flex items-start gap-3">
            <MobilePremiumBackButton onClick={onClose} ariaLabel="닫기" />
            <div className="min-w-0 flex-1 pr-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-white/75">공지</p>
              {contextLabel ? (
                <p className="mt-0.5 text-[9px] font-bold tracking-wide text-white/55">{contextLabel} 페이지</p>
              ) : null}
              <h2
                id="page-notice-detail-title"
                className="mt-1 break-words text-[15px] font-bold leading-snug text-white [overflow-wrap:anywhere]"
              >
                {first.title}
              </h2>
            </div>
          </div>
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 pt-4 text-white scrollbar-hide [-webkit-overflow-scrolling:touch] touch-pan-y"
          style={{
            paddingBottom: 'max(1.75rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))',
          }}
        >
          {first.body ? (
            <p className="whitespace-pre-wrap break-words text-[13px] !leading-relaxed !text-white/85 [overflow-wrap:anywhere]">
              {first.body}
            </p>
          ) : (
            <p className="text-[13px] !text-white/50">등록된 상세 내용이 없습니다.</p>
          )}

          {rest.length > 0 ? (
            <div className="mt-8 space-y-5 border-t border-white/10 pt-6">
              <p className="text-[10px] font-bold uppercase tracking-wider !text-white/40">추가 공지</p>
              {rest.map((it) => (
                <div
                  key={it.id}
                  className="space-y-1.5 rounded-xl border border-white/5 bg-white/[0.04] p-3 !text-white [&_p]:!text-white/75 [&_strong]:!text-white/90"
                >
                  <p className="break-words text-[13px] font-bold !text-white [overflow-wrap:anywhere]">{it.title}</p>
                  {it.body ? (
                    <p className="whitespace-pre-wrap break-words text-[12px] !leading-relaxed !text-white/75 [overflow-wrap:anywhere]">
                      {it.body}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined' || !document.body) return null;
  return createPortal(modal, getNoticeModalContainer());
};

export default PageNoticeDetailModal;
