import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Crown, Search, Sparkles, Trash2, User, Building2, Wallet, Users } from 'lucide-react';
import { listingTotalWithVatFromSupply, listingVatWonFromSupply } from '@ilkkun/api';
import { adminConfirm, adminAlert } from '../../../utils/adminDialog';
import {
  addMonthlyFlatPassRecord,
  addOneMonthEndYmd,
  aggregateInRange,
  filterInfoRows,
  getMonthlyFlatPassRecords,
  removeMonthlyFlatPassRecord,
  subscribeMonthlyFlatPass,
  type MonthlyFlatMemberKind,
  type MonthlyFlatPassRecord,
} from '../../../services/monthlyFlatPass/monthlyFlatPassStore';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function ymdDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatWon(n: number): string {
  return `${Math.max(0, Math.floor(n)).toLocaleString('ko-KR')}원`;
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

const shellClass =
  'rounded-[1.35rem] border border-amber-200/15 bg-gradient-to-br from-amber-950/35 via-slate-950/80 to-violet-950/45 p-[1px] shadow-[0_24px_80px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]';
const innerClass =
  'rounded-[1.28rem] border border-white/[0.07] bg-gradient-to-b from-white/[0.07] to-white/[0.02] px-5 py-5 backdrop-blur-md sm:px-6 sm:py-6';

export default function MonthlyFlatPassAdminSection() {
  const [rows, setRows] = useState<MonthlyFlatPassRecord[]>(() => getMonthlyFlatPassRecords());

  const [statFrom, setStatFrom] = useState(() => ymdDaysAgo(30));
  const [statTo, setStatTo] = useState(todayYmd);

  const [memberKind, setMemberKind] = useState<MonthlyFlatMemberKind>('개인회원');
  const [loginId, setLoginId] = useState('');
  const [personName, setPersonName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [phone, setPhone] = useState('');
  const [feeInput, setFeeInput] = useState('');
  const [periodStart, setPeriodStart] = useState(todayYmd);
  const [periodEnd, setPeriodEnd] = useState(() => addOneMonthEndYmd(todayYmd()));

  const [infoRegFrom, setInfoRegFrom] = useState(() => ymdDaysAgo(90));
  const [infoRegTo, setInfoRegTo] = useState(todayYmd);
  const [infoNameQ, setInfoNameQ] = useState('');
  const [infoTradeQ, setInfoTradeQ] = useState('');

  const feeExParsed = useMemo(() => Math.max(0, Math.floor(Number(digitsOnly(feeInput)) || 0)), [feeInput]);
  const feeVatParsed = useMemo(() => listingVatWonFromSupply(feeExParsed), [feeExParsed]);
  const feeTotalParsed = useMemo(() => listingTotalWithVatFromSupply(feeExParsed), [feeExParsed]);

  useEffect(() => {
    return subscribeMonthlyFlatPass(() => setRows(getMonthlyFlatPassRecords()));
  }, []);

  const { count: statCount, feeSum: statFeeSum } = useMemo(
    () => aggregateInRange(rows, statFrom, statTo),
    [rows, statFrom, statTo],
  );

  const infoFiltered = useMemo(
    () => filterInfoRows(rows, { regFromYmd: infoRegFrom, regToYmd: infoRegTo, nameQ: infoNameQ, tradeQ: infoTradeQ }),
    [rows, infoRegFrom, infoRegTo, infoNameQ, infoTradeQ],
  );

  const handlePeriodStartChange = (v: string) => {
    setPeriodStart(v);
    setPeriodEnd(addOneMonthEndYmd(v));
  };

  const submitRegister = async () => {
    const name = personName.trim();
    if (!name) {
      await adminAlert('성명을 입력해 주세요.', 'error');
      return;
    }
    if (memberKind === '기업회원' && !tradeName.trim()) {
      await adminAlert('기업회원은 상호명을 입력해 주세요.', 'error');
      return;
    }
    const fee = feeExParsed;
    if (fee <= 0) {
      await adminAlert('월정액 공급가(원)를 0보다 크게 입력해 주세요.', 'error');
      return;
    }
    if (!periodStart || !periodEnd) {
      await adminAlert('이용 시작일·종료일을 확인해 주세요.', 'error');
      return;
    }
    addMonthlyFlatPassRecord({
      memberKind,
      loginId: loginId.trim(),
      personName: name,
      tradeName: tradeName.trim(),
      phone: phone.trim(),
      monthlyFeeExVatWon: fee,
      monthlyVatWon: feeVatParsed,
      monthlyFeeTotalWon: feeTotalParsed,
      periodStartYmd: periodStart.slice(0, 10),
      periodEndYmd: periodEnd.slice(0, 10),
    });
    setLoginId('');
    setPersonName('');
    setTradeName('');
    setPhone('');
    setFeeInput('');
    await adminAlert('월정액 등록이 저장되었습니다. (PC 브라우저 localStorage — 모바일 무제한 연동은 추후 API 배포 시 연결)', 'success');
  };

  return (
    <div className="space-y-8">
      {/* 월정액등록 */}
      <section className={shellClass}>
        <div className={innerClass}>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-400/40 to-rose-600/25 text-amber-50 shadow-[0_0_28px_rgba(251,191,36,0.25)]">
                <Crown size={24} strokeWidth={2.1} aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 text-lg font-black tracking-tight text-white sm:text-xl">
                  월정액등록
                  <Sparkles className="text-amber-200/90" size={18} aria-hidden />
                </h3>
                <p className="mt-2 max-w-3xl text-[12px] leading-relaxed text-white/60 sm:text-[13px]">
                  <span className="font-semibold text-amber-100/95">개인회원·기업회원</span>이 월정액에 가입하면, 모바일에서
                  메뉴와 관계없이{' '}
                  <span className="text-cyan-200/90">한 달 동안</span> 유효 기간 안에서는 건당 포인트 없이{' '}
                  <span className="text-violet-200/90">무제한</span>으로 등록할 수 있습니다.                   등록 시 포인트 결제창에는{' '}
                  <span className="text-emerald-200/90">0원</span>으로 표시합니다. 월정액 선납에는 부가세 10%가
                  포함되며, 글 등록 단계에서는 부가세를 다시 내지 않습니다. (실제 면제·검증은 서버 API에서 동일
                  규칙으로 처리 — `mobile/docs/MOBILE_LISTING_FEE_MONTHLY_PASS_API.md` 참고)
                </p>
              </div>
            </div>
          </div>

          <div className="mb-6 grid gap-4 rounded-2xl border border-white/[0.06] bg-black/25 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-2">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                <Calendar size={13} aria-hidden />
                집계 기간 (년·월·일)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={statFrom}
                  onChange={(e) => setStatFrom(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
                  aria-label="집계 시작일"
                />
                <span className="text-white/40">~</span>
                <input
                  type="date"
                  value={statTo}
                  onChange={(e) => setStatTo(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
                  aria-label="집계 종료일"
                />
              </div>
            </div>
            <div className="rounded-xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/10 to-transparent px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-cyan-200/75">월회원</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-white">{statCount}</p>
              <p className="text-[11px] text-white/45">기간과 이용일이 겹치는 건수</p>
            </div>
            <div className="rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-500/10 to-transparent px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-violet-200/75">월정액 합계</p>
              <p className="mt-1 text-xl font-black tabular-nums text-white">{formatWon(statFeeSum)}</p>
              <p className="text-[11px] text-white/45">동일 기간 월정액 합산</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
              <p className="text-sm font-bold text-white/90">회원 구분 · 검색 조건</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMemberKind('개인회원')}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                    memberKind === '개인회원'
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-50 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
                      : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <User size={16} aria-hidden />
                  개인회원
                </button>
                <button
                  type="button"
                  onClick={() => setMemberKind('기업회원')}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                    memberKind === '기업회원'
                      ? 'border-violet-400/50 bg-violet-500/20 text-violet-50 shadow-[0_0_20px_rgba(167,139,250,0.2)]'
                      : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <Building2 size={16} aria-hidden />
                  기업회원
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-white/45">
                아래에 성명·상호·연락처를 입력한 뒤 월정액을 등록합니다. (전체회원 목록 API 자동 검색은 추후 연동 가능)
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
              <label className="block text-[11px] font-bold text-white/55">로그인 ID (선택)</label>
              <input
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400/45"
                placeholder="예: hong123"
                autoComplete="off"
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
              <label className="block text-[11px] font-bold text-white/55">성명 *</label>
              <input
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400/45"
                placeholder="대표자·개인 성명"
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
              <label className="block text-[11px] font-bold text-white/55">상호명 {memberKind === '기업회원' ? '*' : '(기업)'}</label>
              <input
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400/45"
                placeholder="기업회원만 필수"
                disabled={memberKind === '개인회원'}
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
              <label className="block text-[11px] font-bold text-white/55">연락처</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400/45"
                placeholder="010-0000-0000"
              />
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4 sm:col-span-2 lg:col-span-2">
              <label className="flex items-center gap-2 text-[11px] font-bold text-white/55">
                <Wallet size={14} className="text-amber-200/80" aria-hidden />
                월정액 공급가 (부가세 제외, 원) *
              </label>
              <input
                value={feeInput}
                onChange={(e) => setFeeInput(digitsOnly(e.target.value).replace(/\B(?=(\d{3})+(?!\d))/g, ','))}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm font-semibold tabular-nums text-white outline-none focus:border-amber-400/45"
                placeholder="0"
                inputMode="numeric"
              />
              <div className="grid gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5 text-[12px] text-white/80 sm:grid-cols-2">
                <p>
                  <span className="text-white/45">부가세 (10%)</span>{' '}
                  <span className="font-bold tabular-nums text-emerald-200/95">{formatWon(feeVatParsed)}</span>
                </p>
                <p>
                  <span className="text-white/45">합계 (선납 기준)</span>{' '}
                  <span className="font-bold tabular-nums text-amber-100">{formatWon(feeTotalParsed)}</span>
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4 sm:col-span-2 lg:col-span-2">
              <p className="text-[11px] font-bold text-white/55">무제한 이용 기간</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => handlePeriodStartChange(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
                />
                <span className="text-white/40">~</span>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
                />
                <span className="text-[11px] text-white/40">시작일 변경 시 종료일을 한 달 단위로 자동 맞춥니다. 필요 시 수동 조정하세요.</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={submitRegister}
              className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/30 via-amber-600/20 to-rose-600/25 px-8 py-3 text-sm font-black text-amber-50 shadow-[0_0_32px_rgba(251,191,36,0.2)] transition hover:brightness-110 active:scale-[0.99]"
            >
              <Users size={18} aria-hidden />
              월정액 등록 저장
            </button>
          </div>
        </div>
      </section>

      {/* 월정액등록정보 */}
      <section className="rounded-[1.35rem] border border-cyan-200/15 bg-gradient-to-br from-cyan-950/30 via-slate-950/85 to-indigo-950/50 p-[1px] shadow-[0_24px_80px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="rounded-[1.28rem] border border-white/[0.07] bg-gradient-to-b from-white/[0.06] to-white/[0.02] px-5 py-5 backdrop-blur-md sm:px-6 sm:py-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/35 to-indigo-600/25 text-cyan-50">
                <Search size={22} aria-hidden />
              </span>
              <div>
                <h3 className="text-lg font-black text-white sm:text-xl">월정액등록정보</h3>
                <p className="text-[11px] text-white/50">등록일 기준·성명·상호명으로 조회합니다.</p>
              </div>
            </div>
          </div>

          <div className="mb-5 grid gap-3 rounded-2xl border border-white/[0.06] bg-black/25 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[11px] font-bold text-cyan-200/80">등록일 (년·월·일)</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={infoRegFrom}
                  onChange={(e) => setInfoRegFrom(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50"
                />
                <span className="text-white/40">~</span>
                <input
                  type="date"
                  value={infoRegTo}
                  onChange={(e) => setInfoRegTo(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50"
                />
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/55">성명 검색</p>
              <input
                value={infoNameQ}
                onChange={(e) => setInfoNameQ(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/45"
                placeholder="부분 일치"
              />
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/55">상호명 검색</p>
              <input
                value={infoTradeQ}
                onChange={(e) => setInfoTradeQ(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/45"
                placeholder="부분 일치"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/[0.06]">
            <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/30 text-[10px] font-black uppercase tracking-wide text-white/45">
                  <th className="px-3 py-3">구분</th>
                  <th className="px-3 py-3">로그인 ID</th>
                  <th className="px-3 py-3">성명</th>
                  <th className="px-3 py-3">상호명</th>
                  <th className="px-3 py-3">연락처</th>
                  <th className="px-3 py-3">공급가</th>
                  <th className="px-3 py-3">부가세</th>
                  <th className="px-3 py-3">합계</th>
                  <th className="px-3 py-3">이용기간</th>
                  <th className="px-3 py-3">등록일시</th>
                  <th className="w-16 px-3 py-3">삭제</th>
                </tr>
              </thead>
              <tbody>
                {infoFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-14 text-center text-white/35">
                      조건에 맞는 월정액 등록 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  infoFiltered.map((r) => (
                    <tr key={r.id} className="border-b border-white/[0.04] text-white/85 hover:bg-white/[0.03]">
                      <td className="px-3 py-2.5 font-semibold text-amber-100/90">{r.memberKind}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-cyan-100/85">{r.loginId || '—'}</td>
                      <td className="px-3 py-2.5">{r.personName}</td>
                      <td className="px-3 py-2.5 text-white/70">{r.tradeName || '—'}</td>
                      <td className="px-3 py-2.5 text-white/65">{r.phone || '—'}</td>
                      <td className="px-3 py-2.5 tabular-nums text-white/75">{formatWon(r.monthlyFeeExVatWon)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-emerald-200/90">{formatWon(r.monthlyVatWon)}</td>
                      <td className="px-3 py-2.5 tabular-nums font-bold text-violet-100">{formatWon(r.monthlyFeeTotalWon)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-white/75">
                        {r.periodStartYmd} ~ {r.periodEndYmd}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-white/55">
                        {r.registeredAtMs ? new Date(r.registeredAtMs).toLocaleString('ko-KR') : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (await adminConfirm('이 월정액 등록을 삭제할까요?')) removeMonthlyFlatPassRecord(r.id);
                          }}
                          className="rounded-lg border border-rose-500/35 bg-rose-950/40 p-2 text-rose-100 transition hover:bg-rose-900/55"
                          aria-label="삭제"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
