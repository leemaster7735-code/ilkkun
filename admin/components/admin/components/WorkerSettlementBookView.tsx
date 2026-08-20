import React, { useCallback, useEffect, useState } from 'react';
import { DollarSign, Landmark, Coins, CreditCard } from 'lucide-react';
import WorkerBankTransferSettlementPanel from './WorkerBankTransferSettlementPanel';
import { sumBankDepositAmountWon } from '../../../services/workerSettlement/bankTransferDepositStore';
import {
  fetchPaymentSettlementTotals,
  isPaymentSettlementAdminApiEnabled,
} from '../../../services/admin/paymentSettlementAdminApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';

function formatWon(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('ko-KR');
}

/** 일꾼정산 — 상단 합계(무통장·포인트·카드) 모바일 결제관리 API 연동 */
const WorkerSettlementBookView: React.FC = () => {
  const [bankTotal, setBankTotal] = useState(0);
  const [pointTotal, setPointTotal] = useState(0);
  const [cardTotal, setCardTotal] = useState(0);

  const applyTotals = useCallback((remote: Awaited<ReturnType<typeof fetchPaymentSettlementTotals>>) => {
    const localBank = sumBankDepositAmountWon();
    setBankTotal(remote.bankTransferTotalWon ?? localBank);
    setPointTotal(remote.pointDepositTotalWon ?? 0);
    setCardTotal(remote.cardPaymentTotalWon ?? 0);
  }, []);

  const refreshFromApi = useCallback(
    async (signal?: AbortSignal) => {
      const localBank = sumBankDepositAmountWon();
      if (!isPaymentSettlementAdminApiEnabled()) {
        setBankTotal(localBank);
        setPointTotal(0);
        setCardTotal(0);
        return;
      }
      try {
        const t = await fetchPaymentSettlementTotals(signal);
        applyTotals(t);
      } catch {
        setBankTotal(localBank);
        setPointTotal(0);
        setCardTotal(0);
      }
    },
    [applyTotals],
  );

  useEffect(() => {
    const ac = new AbortController();
    void refreshFromApi(ac.signal);

    const onLocalBank = () => {
      void refreshFromApi();
    };
    window.addEventListener('ilkkun-bank-deposit-saved', onLocalBank);
    window.addEventListener('storage', onLocalBank);

    const timer = window.setInterval(() => {
      void refreshFromApi();
    }, ADMIN_API_POLL_MS);

    return () => {
      ac.abort();
      window.removeEventListener('ilkkun-bank-deposit-saved', onLocalBank);
      window.removeEventListener('storage', onLocalBank);
      window.clearInterval(timer);
    };
  }, [refreshFromApi]);

  return (
    <div className="admin-page admin-worker_settlement -mx-8 flex min-h-[calc(100dvh-9rem)] w-[calc(100%+4rem)] max-w-none flex-col px-8 pb-4 pt-2">
      <header className="sticky top-0 z-30 shrink-0 pb-3">
        <div className="rounded-2xl border border-white/[0.1] bg-[#0a0e14]/92 px-3 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md sm:px-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <div className="flex min-h-[5.25rem] items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/18 to-teal-700/10 px-3 py-3 shadow-inner sm:gap-3 sm:px-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/30 sm:h-11 sm:w-11">
                <DollarSign className="text-emerald-300/95" size={22} strokeWidth={2} />
              </div>
              <h2 className="min-w-0 text-base font-bold tracking-tight text-white sm:text-lg">일꾼정산</h2>
            </div>

            <div className="flex min-h-[5.25rem] flex-col justify-center rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/50 to-black/40 px-3 py-2.5 shadow-inner sm:px-3.5">
              <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-white sm:text-[11px]">
                <Landmark size={14} className="shrink-0 opacity-90" strokeWidth={2} />
                무통장입금(합계)
              </div>
              <p className="text-base font-bold tabular-nums tracking-tight text-emerald-100 sm:text-lg">
                {formatWon(bankTotal)}
                <span className="ml-0.5 text-xs font-semibold text-emerald-200/70 sm:text-sm">원</span>
              </p>
            </div>

            <div className="flex min-h-[5.25rem] flex-col justify-center rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-950/45 to-black/40 px-3 py-2.5 shadow-inner sm:px-3.5">
              <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-white sm:text-[11px]">
                <Coins size={14} className="shrink-0 opacity-90" strokeWidth={2} />
                포인트입금(합계)
              </div>
              <p className="text-base font-bold tabular-nums tracking-tight text-violet-100 sm:text-lg">
                {formatWon(pointTotal)}
                <span className="ml-0.5 text-xs font-semibold text-violet-200/70 sm:text-sm">원</span>
              </p>
            </div>

            <div className="flex min-h-[5.25rem] flex-col justify-center rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-950/40 to-black/40 px-3 py-2.5 shadow-inner sm:px-3.5">
              <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-white sm:text-[11px]">
                <CreditCard size={14} className="shrink-0 opacity-90" strokeWidth={2} />
                카드결재(합계)
              </div>
              <p className="text-base font-bold tabular-nums tracking-tight text-amber-100 sm:text-lg">
                {formatWon(cardTotal)}
                <span className="ml-0.5 text-xs font-semibold text-amber-200/70 sm:text-sm">원</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="relative mt-1 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#141a22] via-[#0f141c] to-[#0a0e14] shadow-[12px_16px_48px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <WorkerBankTransferSettlementPanel />
        </div>
      </div>
    </div>
  );
};

export default WorkerSettlementBookView;
