import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, User, Building2, Loader2, CalendarRange } from 'lucide-react';
import { fetchMemberDirectoryFromRegistrationApi } from '../../../services/admin/memberSignupApi';
import type { UserRegistrationData } from '../../../types';
import {
  fetchMemberPointLedger,
  fetchMemberPointProfile,
  isWorkerPointAdminApiEnabled,
  type MemberPointProfile,
  type PointLedgerEntry,
} from '../../../services/admin/workerPointAdminApi';

function formatWon(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('ko-KR');
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type MemberFilter = 'all' | 'Worker' | 'Employer';

const WorkerPointHistoryView: React.FC = () => {
  const [apiOn] = useState(() => isWorkerPointAdminApiEnabled());
  const [loadingDir, setLoadingDir] = useState(true);
  const [approved, setApproved] = useState<UserRegistrationData[]>([]);
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profile, setProfile] = useState<MemberPointProfile | null>(null);
  const [ledger, setLedger] = useState<PointLedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const loadDirectory = useCallback(async () => {
    if (!apiOn) {
      setLoadingDir(false);
      return;
    }
    setLoadingDir(true);
    try {
      const dir = await fetchMemberDirectoryFromRegistrationApi();
      setApproved(dir?.approved ?? []);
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
      const blob = [u.id, u.name, u.tradeName, u.phone, u.memberNo].filter(Boolean).join(' ').toLowerCase();
      return blob.includes(needle);
    });
  }, [approved, filter, q]);

  const refreshLedger = useCallback(async () => {
    if (!apiOn || !selectedId) return;
    setLoading(true);
    try {
      const [p, rows] = await Promise.all([
        fetchMemberPointProfile(selectedId),
        fetchMemberPointLedger(selectedId, { from: from.trim() || undefined, to: to.trim() || undefined }),
      ]);
      setProfile(p);
      setLedger(rows);
    } catch {
      setProfile(null);
      setLedger([]);
    } finally {
      setLoading(false);
    }
  }, [apiOn, selectedId, from, to]);

  useEffect(() => {
    if (!selectedId || !apiOn) {
      setProfile(null);
      setLedger([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const [p, rows] = await Promise.all([fetchMemberPointProfile(selectedId), fetchMemberPointLedger(selectedId, {})]);
        if (cancelled) return;
        setProfile(p);
        setLedger(rows);
      } catch {
        if (!cancelled) {
          setProfile(null);
          setLedger([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, apiOn]);

  return (
    <div className="admin-page worker-point-history -mx-8 flex min-h-[calc(100dvh-9rem)] w-[calc(100%+4rem)] max-w-none flex-col gap-4 px-8 pb-6 pt-2 text-[15px] text-slate-100">
      <header className="rounded-xl border border-slate-500/45 bg-slate-800/95 px-4 py-3 shadow-md">
        <h1 className="text-lg font-bold text-white">일꾼입출금 내역</h1>
        <p className="mt-1 text-[13px] text-slate-300">회원별 충전·차감 내역을 기간으로 조회합니다.</p>
        {!apiOn && <p className="mt-2 text-sm font-semibold text-amber-300">관리자 API가 설정되지 않았습니다.</p>}
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
        <section className="rounded-xl border border-slate-500/45 bg-slate-800/95 p-3 shadow-md">
          <div className="mb-2 flex flex-wrap gap-1">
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
                  filter === k ? 'bg-cyan-600/80 text-white' : 'bg-slate-700/80 text-slate-300'
                }`}
              >
                {lab}
              </button>
            ))}
          </div>
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="검색…"
              className="w-full rounded-lg border border-slate-500/55 bg-slate-700/90 py-2 pl-9 pr-3 text-[14px] text-slate-50 outline-none focus:border-cyan-500/70"
            />
          </div>
          <div className="max-h-[min(48vh,380px)] overflow-y-auto rounded-lg border border-slate-600/50 bg-slate-900/40">
            {loadingDir ? (
              <div className="flex justify-center py-8 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <ul className="divide-y divide-slate-700/80">
                {filteredMembers.slice(0, 200).map((u) => {
                  const Icon = u.role === 'Employer' ? Building2 : User;
                  const active = selectedId === u.id;
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(u.id)}
                        className={`flex w-full gap-2 px-2.5 py-2 text-left ${active ? 'bg-violet-900/35' : 'hover:bg-slate-800/80'}`}
                      >
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                        <div className="min-w-0">
                          <div className="truncate font-bold">{u.name}</div>
                          <div className="truncate text-[12px] text-slate-400">{u.id}</div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-500/45 bg-slate-800/95 p-3 shadow-md">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-400">시작일</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-lg border border-slate-500/55 bg-slate-700/90 px-2 py-1.5 text-[14px] text-slate-50"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-400">종료일</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-lg border border-slate-500/55 bg-slate-700/90 px-2 py-1.5 text-[14px] text-slate-50"
              />
            </label>
            <button
              type="button"
              onClick={() => void refreshLedger()}
              disabled={!selectedId || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-600 px-3 py-2 text-[13px] font-bold text-white hover:bg-slate-500 disabled:opacity-50"
            >
              <CalendarRange className="h-4 w-4" />
              조회
            </button>
          </div>

          {!selectedId ? (
            <p className="py-8 text-center text-[13px] text-slate-500">회원을 선택하세요.</p>
          ) : loading ? (
            <div className="flex justify-center py-12 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <>
              {profile && (
                <div className="mb-3 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-600/55 bg-slate-900/50 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">회원</div>
                    <div className="font-bold text-slate-50">{profile.profile.name}</div>
                    <div className="text-[12px] text-slate-400">{profile.loginId}</div>
                  </div>
                  <div className="rounded-lg border border-slate-600/55 bg-slate-900/50 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">현재 잔액</div>
                    <div className="text-[16px] font-bold text-violet-200">{formatWon(profile.pointBalanceWon)}원</div>
                  </div>
                  <div className="rounded-lg border border-slate-600/55 bg-slate-900/50 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">내역 건수</div>
                    <div className="text-[16px] font-bold text-slate-100">{ledger.length}건</div>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto rounded-lg border border-slate-600/50">
                <table className="w-full min-w-[720px] border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-600 bg-slate-900/80 text-left text-[11px] font-bold uppercase text-slate-400">
                      <th className="px-2 py-2">일시</th>
                      <th className="px-2 py-2">구분</th>
                      <th className="px-2 py-2 text-right">금액</th>
                      <th className="px-2 py-2 text-right">잔액</th>
                      <th className="px-2 py-2">입금일</th>
                      <th className="px-2 py-2">은행·계좌</th>
                      <th className="px-2 py-2">메모</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-2 py-8 text-center text-slate-500">
                          내역이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      ledger.map((row) => (
                        <tr key={row.id} className="border-b border-slate-700/80 hover:bg-slate-900/40">
                          <td className="whitespace-nowrap px-2 py-1.5 text-slate-200">{formatWhen(row.createdAt)}</td>
                          <td className="px-2 py-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                row.direction === 'credit'
                                  ? 'bg-emerald-900/60 text-emerald-200'
                                  : 'bg-rose-900/55 text-rose-100'
                              }`}
                            >
                              {row.direction === 'credit' ? '충전' : '차감'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-50">
                            {row.direction === 'debit' ? '-' : '+'}
                            {formatWon(row.amountWon)}
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums text-slate-300">{formatWon(row.balanceAfter)}</td>
                          <td className="max-w-[100px] truncate px-2 py-1.5 text-slate-400">{row.depositDate || '—'}</td>
                          <td className="max-w-[140px] truncate px-2 py-1.5 text-slate-400">
                            {[row.bankName, row.accountNo].filter(Boolean).join(' / ') || '—'}
                          </td>
                          <td className="max-w-[180px] truncate px-2 py-1.5 text-slate-400">{row.memo || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default WorkerPointHistoryView;
