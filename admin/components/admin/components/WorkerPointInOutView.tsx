import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, User, Building2, Wallet, MinusCircle, PlusCircle, Loader2 } from 'lucide-react';
import WorkerSettlementBookView from './WorkerSettlementBookView';
import { adminConfirm } from '../../../utils/adminDialog';
import {
  fetchMemberDirectoryFromRegistrationApi,
} from '../../../services/admin/memberSignupApi';
import type { UserRegistrationData } from '../../../types';
import {
  fetchMemberPointProfile,
  isWorkerPointAdminApiEnabled,
  postMemberPointAdjust,
  type MemberPointProfile,
} from '../../../services/admin/workerPointAdminApi';

function formatWon(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('ko-KR');
}

type MemberFilter = 'all' | 'Worker' | 'Employer';

const WorkerPointInOutView: React.FC = () => {
  const [apiOn] = useState(() => isWorkerPointAdminApiEnabled());
  const [loadingDir, setLoadingDir] = useState(true);
  const [approved, setApproved] = useState<UserRegistrationData[]>([]);
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profile, setProfile] = useState<MemberPointProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [depositDate, setDepositDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [bankNameInput, setBankNameInput] = useState('');
  const [accountNoInput, setAccountNoInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [memoInput, setMemoInput] = useState('');

  const loadDirectory = useCallback(async () => {
    if (!apiOn) {
      setLoadingDir(false);
      return;
    }
    setLoadingDir(true);
    try {
      const dir = await fetchMemberDirectoryFromRegistrationApi();
      const list = dir?.approved ?? [];
      setApproved(list);
    } catch {
      setApproved([]);
    } finally {
      setLoadingDir(false);
    }
  }, [apiOn]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const filteredMembers = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return approved.filter((u) => {
      if (u.status === 'Withdrawn') return false;
      if (filter === 'Worker' && u.role !== 'Worker') return false;
      if (filter === 'Employer' && u.role !== 'Employer') return false;
      if (!needle) return true;
      const blob = [
        u.id,
        u.name,
        u.tradeName,
        u.phone,
        u.memberNo,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(needle);
    });
  }, [approved, filter, q]);

  const loadProfile = useCallback(async (loginId: string) => {
    if (!apiOn || !loginId) return;
    setLoadingProfile(true);
    setMsg(null);
    try {
      const p = await fetchMemberPointProfile(loginId);
      setProfile(p);
      setBankNameInput(p.profile.bankName === '—' ? '' : p.profile.bankName);
      setAccountNoInput(p.profile.accountNo === '—' ? '' : p.profile.accountNo);
    } catch (e) {
      setProfile(null);
      setMsg({ type: 'err', text: e instanceof Error ? e.message : '회원 정보를 불러오지 못했습니다.' });
    } finally {
      setLoadingProfile(false);
    }
  }, [apiOn]);

  useEffect(() => {
    if (selectedId) void loadProfile(selectedId);
    else setProfile(null);
  }, [selectedId, loadProfile]);

  const parseAmount = (): number => {
    const n = Math.floor(Number(String(amountInput).replace(/,/g, '')) || 0);
    return Number.isFinite(n) ? n : 0;
  };

  const doAdjust = async (direction: 'credit' | 'debit') => {
    if (!selectedId || !profile) return;
    const amountWon = parseAmount();
    if (amountWon <= 0) {
      setMsg({ type: 'err', text: '금액을 입력해 주세요.' });
      return;
    }
    if (direction === 'debit' && amountWon > profile.pointBalanceWon) {
      setMsg({ type: 'err', text: '차감 금액이 현재 잔액보다 큽니다.' });
      return;
    }
    const ok = await adminConfirm(
      direction === 'credit'
        ? `${formatWon(amountWon)}원을 충전합니다. 계속할까요?`
        : `${formatWon(amountWon)}원을 차감합니다. 계속할까요?`,
    );
    if (!ok) return;
    setSaving(true);
    setMsg(null);
    try {
      const r = await postMemberPointAdjust(selectedId, {
        direction,
        amountWon,
        depositDate: depositDate.trim(),
        bankName: bankNameInput.trim(),
        accountNo: accountNoInput.trim(),
        memo: memoInput.trim(),
      });
      setProfile((prev) =>
        prev ? { ...prev, pointBalanceWon: r.pointBalanceWon } : prev,
      );
      setAmountInput('');
      setMemoInput('');
      setMsg({
        type: 'ok',
        text:
          direction === 'credit'
            ? `충전 완료 — 잔액 ${formatWon(r.pointBalanceWon)}원`
            : `차감 완료 — 잔액 ${formatWon(r.pointBalanceWon)}원`,
      });
    } catch (e) {
      setMsg({ type: 'err', text: e instanceof Error ? e.message : '처리에 실패했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page worker-point-inout -mx-8 flex min-h-[calc(100dvh-9rem)] w-[calc(100%+4rem)] max-w-none flex-col gap-4 px-8 pb-6 pt-2 text-[15px] leading-snug text-slate-100">
      <header className="rounded-xl border border-slate-500/45 bg-slate-800/95 px-4 py-3 shadow-md">
        <h1 className="text-lg font-bold text-white">일꾼입출금 (포인트)</h1>
        <p className="mt-1 text-[13px] text-slate-300">
          승인 회원 검색 후 무통장 입금 확인 시 포인트를 충전하거나 차감합니다. 모바일 앱은 로그인 상태에서 잔액을 서버와 맞춥니다.
        </p>
        {!apiOn && (
          <p className="mt-2 text-sm font-semibold text-amber-300">관리자 API 베이스 URL이 없어 연동할 수 없습니다.</p>
        )}
      </header>

      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-[14px] font-semibold ${
            msg.type === 'ok'
              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-100'
              : 'border-rose-500/50 bg-rose-950/50 text-rose-100'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_1fr]">
        <section className="rounded-xl border border-slate-500/45 bg-slate-800/95 p-3 shadow-md">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-400">회원 구분</span>
            <div className="flex gap-1">
              {(
                [
                  ['all', '전체'],
                  ['Worker', '개인'],
                  ['Employer', '기업'],
                ] as const
              ).map(([k, lab]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-lg px-2.5 py-1 text-[13px] font-bold ${
                    filter === k
                      ? 'bg-cyan-600/80 text-white'
                      : 'bg-slate-700/80 text-slate-300 hover:bg-slate-600/80'
                  }`}
                >
                  {lab}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="아이디 · 성명 · 상호 · 전화 · 회원번호"
              className="w-full rounded-lg border border-slate-500/55 bg-slate-700/90 py-2 pl-9 pr-3 text-[14px] text-slate-50 placeholder:text-slate-500 outline-none focus:border-cyan-500/70"
            />
          </div>
          <div className="max-h-[min(52vh,420px)] overflow-y-auto rounded-lg border border-slate-600/50 bg-slate-900/40">
            {loadingDir ? (
              <div className="flex items-center justify-center gap-2 py-8 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" /> 목록 불러오는 중
              </div>
            ) : filteredMembers.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-500">검색 결과가 없습니다.</p>
            ) : (
              <ul className="divide-y divide-slate-700/80">
                {filteredMembers.slice(0, 200).map((u) => {
                  const active = selectedId === u.id;
                  const Icon = u.role === 'Employer' ? Building2 : User;
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(u.id)}
                        className={`flex w-full items-start gap-2 px-2.5 py-2 text-left transition ${
                          active ? 'bg-cyan-900/35' : 'hover:bg-slate-800/80'
                        }`}
                      >
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300/90" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-slate-100">{u.name}</div>
                          <div className="truncate text-[12px] text-slate-400">
                            {u.id}
                            {u.memberNo ? ` · ${u.memberNo}` : ''}
                            {u.tradeName ? ` · ${u.tradeName}` : ''}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <div className="rounded-xl border border-slate-500/45 bg-slate-800/95 p-3 shadow-md">
            <h2 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-white">
              <Wallet className="h-4 w-4 text-violet-300" />
              회원 정보 · 입금 입력
            </h2>
            {!selectedId ? (
              <p className="py-6 text-center text-[13px] text-slate-500">왼쪽에서 회원을 선택하세요.</p>
            ) : loadingProfile ? (
              <div className="flex items-center justify-center gap-2 py-10 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" /> 불러오는 중
              </div>
            ) : profile ? (
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2 lg:col-span-1 flex justify-center">
                    {profile.profile.profilePhoto ? (
                      <img
                        src={profile.profile.profilePhoto}
                        alt=""
                        className="h-24 w-24 rounded-lg border border-slate-500/50 object-cover"
                      />
                    ) : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-600 bg-slate-900 text-[11px] text-slate-500">
                        사진 없음
                      </div>
                    )}
                  </div>
                  <Field label="성명 / 상호" value={`${profile.profile.name}${profile.profile.tradeName ? ` (${profile.profile.tradeName})` : ''}`} />
                  <Field label="주민등록번호" value={profile.profile.rrnDisplay} />
                  <Field label="회원번호" value={profile.profile.memberNo || '—'} />
                  <Field label="아이디(로그인)" value={profile.loginId} />
                  <Field label="휴대폰" value={profile.profile.phone || '—'} />
                  <Field label="서버 포인트 잔액" value={`${formatWon(profile.pointBalanceWon)}원`} highlight />
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <LabeledInput label="입금일자" type="date" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} />
                  <LabeledInput label="은행명 (확인용)" value={bankNameInput} onChange={(e) => setBankNameInput(e.target.value)} placeholder="등록 정보 또는 실제 입금 은행" />
                  <LabeledInput label="계좌번호" value={accountNoInput} onChange={(e) => setAccountNoInput(e.target.value)} className="sm:col-span-2" />
                  <LabeledInput
                    label="입금·조정 금액 (원)"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="숫자만"
                  />
                  <LabeledInput label="메모" value={memoInput} onChange={(e) => setMemoInput(e.target.value)} className="sm:col-span-2 lg:col-span-3" />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void doAdjust('credit')}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-[14px] font-bold text-white shadow hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <PlusCircle className="h-4 w-4" />
                    입금 확인 · 충전 저장
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void doAdjust('debit')}
                    className="inline-flex items-center gap-2 rounded-lg border border-rose-400/60 bg-rose-950/50 px-4 py-2.5 text-[14px] font-bold text-rose-100 hover:bg-rose-900/50 disabled:opacity-50"
                  >
                    <MinusCircle className="h-4 w-4" />
                    포인트 차감
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <details className="rounded-xl border border-slate-500/40 bg-slate-900/50 open:bg-slate-900/70">
            <summary className="cursor-pointer px-3 py-2 text-[13px] font-bold text-slate-300 hover:text-white">
              무통장 입금 관리 · 정산 합계 (펼치기)
            </summary>
            <div className="border-t border-slate-700/60 px-1 pb-2 pt-1">
              <WorkerSettlementBookView />
            </div>
          </details>
        </section>
      </div>
    </div>
  );
};

function Field({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg border px-2.5 py-2 ${highlight ? 'border-violet-500/45 bg-violet-950/30' : 'border-slate-600/55 bg-slate-900/50'}`}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-0.5 truncate text-[14px] font-semibold text-slate-50">{value}</div>
    </div>
  );
}

function LabeledInput({
  label,
  className = '',
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-[11px] font-bold text-slate-400">{label}</span>
      <input
        {...rest}
        className="rounded-lg border border-slate-500/55 bg-slate-700/90 px-2.5 py-2 text-[14px] text-slate-50 outline-none focus:border-cyan-500/70"
      />
    </label>
  );
}

export default WorkerPointInOutView;
