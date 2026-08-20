import React, { memo, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { PageAccent } from '../../../utils/pageTheme';
import { formatCurrency } from '../utils/formatter';
import { toISODate, fromISODate } from '../utils/subPageDateUtils';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileSystemMenuPageHeader from '../common/MobileSystemMenuPageHeader';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

export interface SubPageViewHistoryProps {
  title?: string;
  userName?: string;
  userRole?: string;
  setCurrentView?: (view: any) => void;
  toggleMenu?: (open: boolean) => void;
}

const SubPageViewHistory: React.FC<SubPageViewHistoryProps> = ({ title = '내역', userName = '', setCurrentView, toggleMenu }) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [historyLedgerTab, setHistoryLedgerTab] = useState<'all' | 'card' | 'bank' | 'withdraw'>('all');
  // TODO: fetch real data from server
  const historySummary = {
    pointBalance: 0,
    cards: [] as any[],
    deposit: { bank: '', account: '' },
    depositRows: [] as any[],
    withdrawRows: [] as any[],
  };
  const historyFiltered = {
    depositRows: [] as any[],
    withdrawRows: [] as any[],
  };
  const pageAccent = {
    panelBorder: 'border-cyan-500/30',
    borderSoft: 'border-cyan-500/15',
    icon: 'text-cyan-400',
    selectBorder: 'border-cyan-500/30',
    chipActive: 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200',
    actionBtn: 'bg-cyan-500/20 text-cyan-300',
    hoverText: 'hover:text-cyan-300',
    payBadge: 'bg-cyan-500/15 text-cyan-200',
    infoBadge: 'bg-cyan-500/10 text-cyan-200/70',
    infoDot: 'bg-cyan-400',
    statusIdle: 'text-white/50',
    periodNegotiable: 'text-amber-300/80',
    reviewBtn: 'bg-amber-500/20 text-amber-300',
    urgentBadge: 'bg-rose-500/20 text-rose-300',
    addressBadge: 'bg-amber-500/10 text-amber-200',
  } as PageAccent;
  const [activeCalendar, setActiveCalendar] = useState<null | 'start' | 'end'>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());

  const openCalendar = (type: 'start' | 'end') => {
    setActiveCalendar(type);
    const current = type === 'start' ? startDate : endDate;
    setCalendarMonth(current ? fromISODate(current) : new Date());
  };

  const closeCalendar = () => setActiveCalendar(null);

  const applyCalendarDate = (iso: string) => {
    if (activeCalendar === 'start') setStartDate(iso);
    if (activeCalendar === 'end') setEndDate(iso);
    closeCalendar();
  };

  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const firstWeekday = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const daysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const todayIso = toISODate(new Date());
  const weekdayLabels = ['일', '월', '화', '수', '목', '금', '토'];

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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-hide">
      {/* Filter strip */}
      <div className={`sticky top-0 z-50 w-full max-w-full space-y-2 border-b bg-slate-950 py-2 shadow-xl ${pageAccent.borderSoft}`}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <button
            type="button"
            onClick={() => openCalendar('start')}
            className={`relative flex h-11 min-w-0 w-full items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-white">
              {startDate || '시작일 선택'}
            </span>
          </button>
          <span className="shrink-0 text-xs font-medium text-white/40">~</span>
          <button
            type="button"
            onClick={() => openCalendar('end')}
            className={`relative flex h-11 min-w-0 w-full items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-white">
              {endDate || '종료일 선택'}
            </span>
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <button
            onClick={() => setHistoryLedgerTab('all')}
            className={`rounded-lg border py-2 text-[10px] font-bold transition-all ${historyLedgerTab === 'all' ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-300' : 'border-white/10 bg-slate-900 text-white/45'}`}
          >
            입금전체
          </button>
          <button
            onClick={() => setHistoryLedgerTab('card')}
            className={`rounded-lg border py-2 text-[10px] font-bold transition-all ${historyLedgerTab === 'card' ? 'border-violet-400/50 bg-violet-500/20 text-violet-300' : 'border-white/10 bg-slate-900 text-white/45'}`}
          >
            카드
          </button>
          <button
            onClick={() => setHistoryLedgerTab('bank')}
            className={`rounded-lg border py-2 text-[10px] font-bold transition-all ${historyLedgerTab === 'bank' ? 'border-amber-400/50 bg-amber-500/20 text-amber-300' : 'border-white/10 bg-slate-900 text-white/45'}`}
          >
            계좌
          </button>
          <button
            onClick={() => setHistoryLedgerTab('withdraw')}
            className={`rounded-lg border py-2 text-[10px] font-bold transition-all ${historyLedgerTab === 'withdraw' ? 'border-rose-400/50 bg-rose-500/20 text-rose-300' : 'border-white/10 bg-slate-900 text-white/45'}`}
          >
            출금
          </button>
        </div>
      </div>

      {/* List */}
      <div className="space-y-3 p-2 pb-24">
        <div className="rounded-2xl border border-cyan-500/25 bg-slate-900/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-black text-cyan-300">충전내역 카드</h3>
            <span className="text-[10px] text-white/55">등록카드 {historySummary.cards.length}장</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2">
              <p className="text-[9px] text-emerald-200/70">현재 포인트</p>
              <p className="mt-1 text-[12px] font-black text-emerald-300">
                {formatCurrency(String(historySummary.pointBalance))}
              </p>
            </div>
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-2">
              <p className="text-[9px] text-cyan-100/70">총 계좌입금</p>
              <p className="mt-1 text-[12px] font-black text-cyan-300">
                {formatCurrency(String(historyFiltered.depositRows.reduce((s, r) => s + Number(r.amount || 0), 0)))}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2">
              <p className="text-[9px] text-rose-100/70">총 등록비 출금</p>
              <p className="mt-1 text-[12px] font-black text-rose-300">
                {formatCurrency(String(historyFiltered.withdrawRows.reduce((s, r) => s + Number(r.fee || 0), 0)))}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/25 bg-slate-900/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-black text-amber-300">입금내역</h3>
            <span className="text-[10px] text-white/55">
              {historySummary.deposit.bank} · {historySummary.deposit.account}
            </span>
          </div>
          {historyLedgerTab !== 'withdraw' ? (
            <div className="space-y-2">
              {historyFiltered.depositRows.length > 0 ? (
                historyFiltered.depositRows.map((row) => (
                  <div key={row.id} className="rounded-xl border border-white/10 bg-black/20 p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-white/80">
                        {row.status || '입금완료'} · {row.source === 'card' ? '카드' : '계좌'}
                      </span>
                      <span className="text-[10px] text-white/45">
                        {String(row.when).slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="text-[10px] text-white/50">{row.label}</p>
                    <p className="mt-1 text-[12px] font-black text-amber-200">
                      {formatCurrency(String(row.amount))}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-white/40">입금내역이 없습니다.</p>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-white/40">출금 탭이 선택되어 있습니다. 아래 출금내역을 확인해 주세요.</p>
          )}
        </div>

        <div className="rounded-2xl border border-rose-500/25 bg-slate-900/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-black text-rose-300">출금내역</h3>
            <span className="text-[10px] text-white/55">{historyFiltered.withdrawRows.length}건</span>
          </div>
          {historyLedgerTab === 'withdraw' ? (
            <div className="space-y-2">
              {historyFiltered.withdrawRows.length > 0 ? (
                historyFiltered.withdrawRows.map((row) => (
                  <div key={row.id} className="rounded-xl border border-white/10 bg-black/20 p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-white/80">{row.regTitle} 등록</span>
                      <span className="text-[10px] text-white/45">
                        {String(row.when).slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[10px] text-white/50">{row.status}</span>
                      <span className="text-[12px] font-black text-rose-300">
                        - {formatCurrency(String(row.fee))}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-white/40">출금내역이 없습니다.</p>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-white/40">출금 탭을 선택하면 출금내역만 표시됩니다.</p>
          )}
        </div>
      </div>

      {/* Calendar Modal */}
      {activeCalendar && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60" onClick={closeCalendar}>
          <div className="w-[340px] max-w-[94vw] rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-slate-900 to-slate-950 p-4 shadow-[0_20px_60px_rgba(6,182,212,0.18)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <button type="button" onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))} className="w-9 h-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10">‹</button>
              <div className="text-sm font-semibold text-white tracking-wide">{calendarYear}년 {calendarMonthIndex + 1}월</div>
              <button type="button" onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))} className="w-9 h-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10">›</button>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] text-white/60 mb-2">
              {weekdayLabels.map((d) => (
                <div key={d} className={d === '일' ? 'text-red-300/80' : d === '토' ? 'text-blue-300/80' : ''}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center h-[264px]">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`empty-${i}`} className="h-8" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const iso = toISODate(new Date(calendarYear, calendarMonthIndex, day));
                const selected = (activeCalendar === 'start' ? startDate : endDate) === iso;
                const today = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => applyCalendarDate(iso)}
                    className={`h-8 rounded-lg text-xs transition-colors ${selected ? 'bg-cyan-500 text-white' : today ? 'bg-white/10 text-white' : 'text-white/80'} hover:bg-white/10`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-3">
              <button type="button" onClick={() => applyCalendarDate(todayIso)} className="text-xs text-cyan-300 hover:text-cyan-200">오늘</button>
              <button
                type="button"
                onClick={() => applyCalendarDate('')}
                className="text-xs text-white/60 hover:text-white"
              >
                지우기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </CalmLuxuryLayout>
  );
};

export default memo(SubPageViewHistory);
