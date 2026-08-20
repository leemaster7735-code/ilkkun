import React, { memo, lazy, Suspense, useState } from 'react';
import { Bell, ChevronRight } from 'lucide-react';
import {
  PAGE_NOTICE_PAGE_KEYS,
  getPageNoticesMerged,
} from '../../../services/pageNotices/pageNoticeStore';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileSystemMenuPageHeader from '../common/MobileSystemMenuPageHeader';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

const PageNoticeDetailModal = lazy(() => import('../modals/PageNoticeDetailModal'));

export interface SubPageViewNoticeProps {
  title?: string;
  userName?: string;
  setCurrentView?: (view: any) => void;
  toggleMenu?: (open: boolean) => void;
}

const SubPageViewNotice: React.FC<SubPageViewNoticeProps> = ({ title = '공지', userName = '', setCurrentView, toggleMenu }) => {
  const [allPageNotices] = useState(() => getPageNoticesMerged());
  const [noticeHubDetailOpen, setNoticeHubDetailOpen] = useState(false);
  const [noticeHubDetailItems, setNoticeHubDetailItems] = useState<any[]>([]);
  const [noticeHubContextLabel, setNoticeHubContextLabel] = useState('');

  const displayLoginName = (() => {
    const cleaned = String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || '사용자';
  })();

  return (
    <CalmLuxuryLayout plainBackground={safeCapacitorIsNativeAppShell()} className="flex min-h-0 flex-col bg-[#020617]">
      <MobileSystemMenuPageHeader
        title={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView!}
        onOpenMenu={() => toggleMenu?.(true)}
      />
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pb-36 pt-0 [-webkit-overflow-scrolling:touch]">
        <div className="w-full max-w-full px-2 py-3">
          <p className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-[10px] leading-relaxed text-white/55">
            구인·구직·일당·아르바이트·매칭내역·부동산·상품판매·심부름·커뮤니티·채팅 등{' '}
            <span className="font-bold text-amber-200/90">각 페이지 상단 공지</span>를 한 화면에서 모았습니다.
            제목을 누르면 해당 공지 상세 내용을 확인할 수 있습니다.
          </p>
          <div className="flex w-full max-w-full flex-col gap-5">
            {PAGE_NOTICE_PAGE_KEYS.map((pageKey) => {
              const items = allPageNotices[pageKey] || [];
              return (
                <section
                  key={pageKey}
                  className="overflow-hidden rounded-2xl border border-amber-500/25 bg-slate-900/50 shadow-[0_12px_40px_-20px_rgba(0,0,0,0.8)]"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 bg-gradient-to-r from-amber-500/15 to-transparent px-4 py-3">
                    <Bell size={16} className="shrink-0 text-amber-400" />
                    <h2 className="text-sm font-bold tracking-tight text-amber-100">{pageKey}</h2>
                    <span className="ml-auto rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/45">
                      {items.length}건
                    </span>
                  </div>
                  <div className="divide-y divide-white/5 p-2">
                    {items.length === 0 ? (
                      <p className="py-4 text-center text-[10px] text-white/35">등록된 공지가 없습니다.</p>
                    ) : (
                      items.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => {
                            setNoticeHubDetailItems([it]);
                            setNoticeHubContextLabel(pageKey);
                            setNoticeHubDetailOpen(true);
                          }}
                          className="flex w-full items-center gap-2 px-2 py-3 text-left transition-colors hover:bg-amber-500/[0.07] active:bg-amber-500/10"
                        >
                          <span className="shrink-0 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-amber-200">
                            공지
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-snug text-white/95">
                            {it.title}
                          </span>
                          <ChevronRight
                            size={18}
                            className="shrink-0 text-amber-200/55"
                            aria-hidden
                          />
                        </button>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        <Suspense fallback={null}>
          <PageNoticeDetailModal
            open={noticeHubDetailOpen}
            onClose={() => {
              setNoticeHubDetailOpen(false);
              setNoticeHubDetailItems([]);
              setNoticeHubContextLabel('');
            }}
            items={noticeHubDetailItems}
            accent="default"
            contextLabel={noticeHubContextLabel || undefined}
          />
        </Suspense>
      </div>
    </CalmLuxuryLayout>
  );
};

export default memo(SubPageViewNotice);
