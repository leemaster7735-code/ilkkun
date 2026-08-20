import React, { useEffect, useMemo, useState } from 'react';
import { Handshake, RefreshCcw, Save } from 'lucide-react';
import {
  MATCH_FEE_CATEGORY_KEYS,
  matchFeeTotalWithVatFromSupply,
  matchFeeVatWonFromSupply,
  type MatchFeeCategoryKey,
} from '@ilkkun/api';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { adminAlert } from '../../../utils/adminDialog';
import {
  defaultMatchFeeRules,
  fetchFeeCharges,
  fetchMatchFeeRulesFromServer,
  saveMatchFeeRulesToServer,
  type FeeChargesResult,
  type MatchFeeRules,
} from '../../../services/listingFee/matchFeeRulesApi';

/**
 * 「모바일매칭비용」 — 구인·구직·일당·아르바이트·심부름 **건당매칭비용** 설정 + 정산 집계.
 *
 * 모바일에서 매칭 신청 시 결제창이 이 금액(공급가+부가세 10%)을 포인트로 차감하며,
 * 신청자가 취소하면 자동 환급됩니다(등록자는 환급 없음).
 */

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

function won(n: number): string {
  return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ko-KR');
}

const MENU_LABEL: Record<string, string> = {
  구인: '구인',
  구직: '구직',
  일당: '일당',
  아르바이트: '아르바이트',
  [ERRAND_CATEGORY_CANONICAL]: ERRAND_CATEGORY_CANONICAL,
};

export default function MobileMatchFeeSettingsCard() {
  const [draft, setDraft] = useState<MatchFeeRules>(() => defaultMatchFeeRules());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settlement, setSettlement] = useState<FeeChargesResult>({ rows: [], summary: [], tableReady: true });

  useEffect(() => {
    let alive = true;
    void (async () => {
      const remote = await fetchMatchFeeRulesFromServer();
      if (alive && remote) setDraft(remote);
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const loadSettlement = React.useCallback(async () => {
    const out = await fetchFeeCharges({ kind: 'match', limit: 300 });
    setSettlement(out);
  }, []);

  useEffect(() => {
    void loadSettlement();
  }, [loadSettlement]);

  const vatByKey = useMemo(() => {
    const o = {} as Record<MatchFeeCategoryKey, number>;
    for (const k of MATCH_FEE_CATEGORY_KEYS) o[k] = matchFeeVatWonFromSupply(draft[k]?.feeWon ?? 0);
    return o;
  }, [draft]);

  const totalByKey = useMemo(() => {
    const o = {} as Record<MatchFeeCategoryKey, number>;
    for (const k of MATCH_FEE_CATEGORY_KEYS) {
      o[k] = matchFeeTotalWithVatFromSupply(draft[k]?.feeWon ?? 0);
    }
    return o;
  }, [draft]);

  const matchSummary = useMemo(
    () => settlement.summary.filter((r) => r.kind === 'match'),
    [settlement.summary],
  );

  const settlementTotals = useMemo(
    () =>
      matchSummary.reduce(
        (acc, r) => ({
          paidCount: acc.paidCount + r.paidCount,
          supplyWon: acc.supplyWon + r.supplyWon,
          vatWon: acc.vatWon + r.vatWon,
          totalWon: acc.totalWon + r.totalWon,
          refundedCount: acc.refundedCount + r.refundedCount,
          refundedWon: acc.refundedWon + r.refundedWon,
          netWon: acc.netWon + r.netWon,
        }),
        { paidCount: 0, supplyWon: 0, vatWon: 0, totalWon: 0, refundedCount: 0, refundedWon: 0, netWon: 0 },
      ),
    [matchSummary],
  );

  const setFeeFromInput = (key: MatchFeeCategoryKey, raw: string) => {
    const n = digitsOnly(raw);
    const feeWon = n === '' ? 0 : Math.min(1_000_000_000, parseInt(n, 10) || 0);
    setDraft((prev) => ({ ...prev, [key]: { feeWon } }));
  };

  const saveAll = async () => {
    setSaving(true);
    const next = defaultMatchFeeRules();
    for (const k of MATCH_FEE_CATEGORY_KEYS) next[k] = { feeWon: draft[k]?.feeWon ?? 0 };
    const saved = await saveMatchFeeRulesToServer(next);
    setSaving(false);
    if (saved.ok) {
      setDraft(saved.rules || next);
      await adminAlert(
        '저장되었습니다. 모바일 매칭 신청 결제창에 동일 금액이 적용됩니다.',
        'success',
      );
      return;
    }
    await adminAlert(
      `서버 저장에 실패했습니다.\n${saved.message}\n\nNginx·Node API·ILKKUN_ADMIN_TOKEN 설정을 확인해 주세요.`,
      'error',
    );
  };

  return (
    <div className="w-full rounded-2xl border border-cyan-500/25 bg-slate-900/60 p-6 shadow-xl md:p-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
            <Handshake size={24} />
          </div>
          <div>
            <h4 className="text-xl font-bold text-white md:text-2xl">모바일매칭비용</h4>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-white/50">
              구인·구직·일당·아르바이트·{ERRAND_CATEGORY_CANONICAL} 매칭 신청 시 신청자가 결제하는{' '}
              <span className="text-cyan-200/90">건당매칭비용(공급가, 부가세 제외)</span>입니다. 부가세{' '}
              <span className="text-emerald-200/90">10%</span>를 더한 합계만큼 포인트가 차감되며, 결제되지 않으면
              서버가 매칭 신청을 거절합니다. <span className="text-amber-200/90">신청자가 매칭을 취소하면 결제
              포인트가 자동 환급</span>되고 <span className="text-rose-200/90">등록자는 환급되지 않습니다.</span>{' '}
              0원으로 두면 무료로 신청됩니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={saveAll}
          disabled={saving || loading}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 text-sm font-bold text-white shadow-lg shadow-cyan-900/30 transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 md:self-start"
        >
          <Save size={16} /> {saving ? '저장 중…' : '전체 저장'}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-black/25 text-[11px] font-bold uppercase tracking-wide text-white/45">
              <th className="px-3 py-3 md:px-4">구분</th>
              <th className="px-3 py-3 md:px-4">건당매칭비용 (공급가, 원)</th>
              <th className="px-3 py-3 md:px-4">부가세 (10%)</th>
              <th className="px-3 py-3 md:px-4">건당매칭비용합계</th>
            </tr>
          </thead>
          <tbody>
            {MATCH_FEE_CATEGORY_KEYS.map((key) => (
              <tr key={key} className="border-b border-white/5 text-white/90">
                <td className="px-3 py-3 font-bold text-white md:px-4">{MENU_LABEL[key] ?? key}</td>
                <td className="px-3 py-3 md:px-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft[key]?.feeWon ? won(draft[key].feeWon) : ''}
                      onChange={(e) => setFeeFromInput(key, e.target.value)}
                      placeholder="0"
                      className="h-10 w-36 rounded-lg border border-white/10 bg-black/35 px-3 text-sm font-bold tabular-nums text-white outline-none focus:border-cyan-500/50"
                    />
                    <span className="text-white/45">원</span>
                  </div>
                </td>
                <td className="px-3 py-3 tabular-nums text-emerald-200/90 md:px-4">{won(vatByKey[key])}원</td>
                <td className="px-3 py-3 font-bold tabular-nums text-cyan-100 md:px-4">
                  {won(totalByKey[key])}원
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h5 className="text-sm font-bold text-white">매칭비용 정산 집계</h5>
          <button
            type="button"
            onClick={() => void loadSettlement()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-bold text-white/70 transition-colors hover:bg-white/10"
          >
            <RefreshCcw size={13} /> 새로고침
          </button>
        </div>
        {settlement.tableReady === false ? (
          <p className="text-xs text-amber-200/80">
            정산 표가 아직 없습니다. 서버에서 <span className="font-mono">038_fee_charges_and_point_ledger.sql</span>{' '}
            마이그레이션을 적용해 주세요. (적용 전에는 결제 없이 등록·신청이 통과합니다)
          </p>
        ) : matchSummary.length === 0 ? (
          <p className="text-xs text-white/40">결제 내역이 아직 없습니다.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/30 text-[10px] font-bold uppercase tracking-wide text-white/40">
                  <th className="px-3 py-2">구분</th>
                  <th className="px-3 py-2">결제 건수</th>
                  <th className="px-3 py-2">공급가</th>
                  <th className="px-3 py-2">부가세</th>
                  <th className="px-3 py-2">합계</th>
                  <th className="px-3 py-2">환급 건수</th>
                  <th className="px-3 py-2">환급액</th>
                  <th className="px-3 py-2">정산 금액</th>
                </tr>
              </thead>
              <tbody>
                {matchSummary.map((r) => (
                  <tr key={`${r.kind}:${r.menuKey}`} className="border-b border-white/5 text-white/85">
                    <td className="px-3 py-2 font-bold text-white">{MENU_LABEL[r.menuKey] ?? r.menuKey}</td>
                    <td className="px-3 py-2 tabular-nums">{won(r.paidCount)}건</td>
                    <td className="px-3 py-2 tabular-nums">{won(r.supplyWon)}원</td>
                    <td className="px-3 py-2 tabular-nums text-emerald-200/90">{won(r.vatWon)}원</td>
                    <td className="px-3 py-2 tabular-nums">{won(r.totalWon)}원</td>
                    <td className="px-3 py-2 tabular-nums text-rose-200/80">{won(r.refundedCount)}건</td>
                    <td className="px-3 py-2 tabular-nums text-rose-200/80">{won(r.refundedWon)}원</td>
                    <td className="px-3 py-2 font-bold tabular-nums text-cyan-100">{won(r.netWon)}원</td>
                  </tr>
                ))}
                <tr className="bg-black/25 text-white">
                  <td className="px-3 py-2 font-bold">합계</td>
                  <td className="px-3 py-2 font-bold tabular-nums">{won(settlementTotals.paidCount)}건</td>
                  <td className="px-3 py-2 font-bold tabular-nums">{won(settlementTotals.supplyWon)}원</td>
                  <td className="px-3 py-2 font-bold tabular-nums text-emerald-200">
                    {won(settlementTotals.vatWon)}원
                  </td>
                  <td className="px-3 py-2 font-bold tabular-nums">{won(settlementTotals.totalWon)}원</td>
                  <td className="px-3 py-2 font-bold tabular-nums text-rose-200">
                    {won(settlementTotals.refundedCount)}건
                  </td>
                  <td className="px-3 py-2 font-bold tabular-nums text-rose-200">
                    {won(settlementTotals.refundedWon)}원
                  </td>
                  <td className="px-3 py-2 font-bold tabular-nums text-cyan-200">{won(settlementTotals.netWon)}원</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
