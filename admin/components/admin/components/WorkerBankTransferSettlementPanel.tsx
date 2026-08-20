import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Save, ImagePlus, CalendarRange, User, Building2, Smartphone, Hash, CreditCard } from 'lucide-react';
import type { UserRegistrationData } from '../../../types';
import {
  fetchMemberDirectoryFromRegistrationApi,
  isMemberSignupApiEnabled,
} from '../../../services/admin/memberSignupApi';
import { adminAlert } from '../../../utils/adminDialog';
import {
  DEMO_BANK_SETTLEMENT_MEMBERS,
  loadBankDepositRecords,
  maskResidentIdForDisplay,
  saveBankDepositRecord,
  type BankDepositRecord,
} from '../../../services/workerSettlement/bankTransferDepositStore';
/** 입금 증빙·목록 썸네일 — 64×64 고정, object-cover 로 표시 크기 통일 */
const DEPOSIT_THUMB_FRAME =
  'relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-slate-950';
const DEPOSIT_THUMB_BOX = `${DEPOSIT_THUMB_FRAME} flex cursor-pointer items-center justify-center`;
const DEPOSIT_THUMB_IMG = 'absolute inset-0 h-full w-full object-cover object-center';

const fieldLabel = 'mb-1 block text-[10px] font-bold uppercase tracking-wide text-white';
const inputClass =
  'w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-emerald-400/60';

function newId(): string {
  return `bd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readFileAsDataUrl(file: File, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`파일은 ${Math.round(maxBytes / 1024 / 1024)}MB 이하로 올려 주세요.`));
      return;
    }
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    fr.readAsDataURL(file);
  });
}

function todayYmd(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function formatWon(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('ko-KR');
}

/** 숫자만 저장·입력란에는 콤마 표시 */
function formatDigitsWithCommas(digits: string): string {
  if (!digits) return '';
  const n = Number(digits);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('ko-KR');
}

function pickTradeName(u: UserRegistrationData): string {
  return (u.tradeName || u.business?.name || '').trim();
}

function filterMembers(
  list: UserRegistrationData[],
  q: string,
  kind: 'Worker' | 'Employer',
): UserRegistrationData[] {
  const t = q.trim().toLowerCase();
  return list.filter((u) => {
    if (kind === 'Worker' && u.role !== 'Worker') return false;
    if (kind === 'Employer' && u.role !== 'Employer') return false;
    if (!t) return true;
    const trade = pickTradeName(u).toLowerCase();
    const hay = `${u.name} ${trade} ${u.memberNo || ''} ${u.phone}`.toLowerCase();
    return hay.includes(t);
  });
}

const WorkerBankTransferSettlementPanel: React.FC = () => {
  const [memberKind, setMemberKind] = useState<'Worker' | 'Employer'>('Worker');
  const [searchQ, setSearchQ] = useState('');
  const [memberPool, setMemberPool] = useState<UserRegistrationData[]>([]);
  const [selected, setSelected] = useState<UserRegistrationData | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [residentFront, setResidentFront] = useState('');
  const [residentBack, setResidentBack] = useState('');
  const [phone, setPhone] = useState('');
  const [memberNo, setMemberNo] = useState('');
  const [businessNumber, setBusinessNumber] = useState('');
  const [proofPhoto, setProofPhoto] = useState<string | null>(null);
  const [depositYmd, setDepositYmd] = useState(todayYmd);
  /** 입금 금액 — 숫자 문자열만 보관, 화면에는 콤마 표시 */
  const [amountDigits, setAmountDigits] = useState('');

  const [records, setRecords] = useState<BankDepositRecord[]>([]);

  const [filterStartYmd, setFilterStartYmd] = useState(() => todayYmd());
  const [filterEndYmd, setFilterEndYmd] = useState(() => todayYmd());

  const refreshRecords = useCallback(() => {
    setRecords(loadBankDepositRecords());
  }, []);

  useEffect(() => {
    refreshRecords();
  }, [refreshRecords]);

  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    (async () => {
      if (isMemberSignupApiEnabled()) {
        const dir = await fetchMemberDirectoryFromRegistrationApi(ac.signal);
        if (cancelled) return;
        if (dir) {
          const merged = [...dir.pending, ...dir.approved];
          setMemberPool(merged.length > 0 ? merged : DEMO_BANK_SETTLEMENT_MEMBERS);
          return;
        }
      }
      if (!cancelled) setMemberPool(DEMO_BANK_SETTLEMENT_MEMBERS);
    })();
    return () => {
      cancelled = true;
      ac.abort();
    };
  }, []);

  const matches = useMemo(
    () => filterMembers(memberPool, searchQ, memberKind).slice(0, 12),
    [memberPool, searchQ, memberKind],
  );

  const applyMember = useCallback((u: UserRegistrationData) => {
    setSelected(u);
    setDisplayName(u.name || '');
    setTradeName(pickTradeName(u));
    setPhone((u.phone || '').replace(/\s/g, ''));
    setMemberNo((u.memberNo || '').trim());
    setBusinessNumber((u.business?.number || '').trim());
    setResidentFront((u.registrationNumberFront || '').trim());
    setResidentBack((u.registrationNumberBack || '').trim());
    const prof = u.images?.profile || u.images?.businessReg || null;
    setProofPhoto(prof || null);
  }, []);

  useEffect(() => {
    setSelected(null);
    setDisplayName('');
    setTradeName('');
    setResidentFront('');
    setResidentBack('');
    setPhone('');
    setMemberNo('');
    setBusinessNumber('');
    setProofPhoto(null);
    setAmountDigits('');
  }, [memberKind]);

  const onSearch = useCallback(() => {
    const first = matches[0];
    if (first) applyMember(first);
  }, [matches, applyMember]);

  const filteredRecords = useMemo(() => {
    let a = filterStartYmd.trim();
    let b = filterEndYmd.trim();
    if (!a || !b) return records;
    if (a > b) [a, b] = [b, a];
    return records.filter((r) => r.depositYmd >= a && r.depositYmd <= b);
  }, [records, filterStartYmd, filterEndYmd]);

  const onSave = useCallback(() => {
    const amount = Number(amountDigits);
    if (!Number.isFinite(amount) || amount <= 0) {
      void adminAlert('입금 금액을 올바르게 입력해 주세요.', 'info');
      return;
    }
    if (!displayName.trim() || !phone.trim()) {
      void adminAlert('성명(또는 대표명)과 핸드폰 번호를 입력해 주세요.', 'info');
      return;
    }
    if (memberKind === 'Employer' && !tradeName.trim()) {
      void adminAlert('기업회원은 상호명을 입력해 주세요.', 'info');
      return;
    }
    const rid =
      memberKind === 'Worker'
        ? `${residentFront.trim()}${residentBack.trim() ? `-${residentBack.trim()}` : ''}`.trim() || undefined
        : undefined;

    const rec: BankDepositRecord = {
      id: newId(),
      createdAt: new Date().toISOString(),
      depositYmd: depositYmd.trim() || todayYmd(),
      memberKind,
      memberId: selected?.id || `manual_${newId()}`,
      memberNo: memberNo.trim() || '—',
      displayName: displayName.trim(),
      tradeName: memberKind === 'Employer' ? tradeName.trim() : undefined,
      residentId: rid,
      phone: phone.trim(),
      amountWon: Math.round(amount),
      proofPhoto: proofPhoto || null,
      businessNumber: memberKind === 'Employer' ? businessNumber.trim() || undefined : undefined,
    };
    saveBankDepositRecord(rec);
    refreshRecords();
    window.dispatchEvent(new Event('ilkkun-bank-deposit-saved'));
    setAmountDigits('');
    void adminAlert(
      `${formatWon(rec.amountWon)}원 저장되었습니다.\n모바일 결제관리 상단 포인트에 적립되도록 서버 연동 시 동일 API를 호출해 주세요.`,
      'success',
    );
  }, [
    amountDigits,
    displayName,
    phone,
    memberKind,
    tradeName,
    residentFront,
    residentBack,
    depositYmd,
    selected,
    memberNo,
    proofPhoto,
    businessNumber,
    refreshRecords,
  ]);

  const onPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !f.type.startsWith('image/')) return;
    try {
      const url = await readFileAsDataUrl(f, 2.5 * 1024 * 1024);
      setProofPhoto(url);
    } catch (err) {
      void adminAlert(err instanceof Error ? err.message : '이미지 처리 실패', 'error');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="border-b border-white/10 pb-3">
        <h3 className="text-base font-bold tracking-tight text-white sm:text-lg">입출금내역</h3>
      </div>
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/35 px-4 py-3 text-[13px] leading-relaxed text-white">
        <p className="font-semibold text-white">입출금 확인 후 입금 반영</p>
        <p className="mt-1 text-white">
          성명·상호로 회원을 검색해 기본 정보를 불러오고, 입금액을 저장합니다. 저장 시{' '}
          <strong className="text-white">모바일 앱 결제관리 상단 포인트</strong>에 적립되도록 서버 API를 연결하면 됩니다. (현재는 이
          브라우저에만 내역이 저장되며, 상단 무통장입금 합계에 반영됩니다.)
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="flex min-w-0 flex-nowrap items-center gap-2">
              <span className="sr-only">회원 구분</span>
              <button
                type="button"
                onClick={() => setMemberKind('Worker')}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition sm:px-3 sm:text-sm ${
                  memberKind === 'Worker'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                    : 'border-white/10 bg-white/[0.04] text-white hover:bg-white/[0.08]'
                }`}
              >
                <User size={16} className="shrink-0 opacity-90" />
                개인회원
              </button>
              <button
                type="button"
                onClick={() => setMemberKind('Employer')}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition sm:px-3 sm:text-sm ${
                  memberKind === 'Employer'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                    : 'border-white/10 bg-white/[0.04] text-white hover:bg-white/[0.08]'
                }`}
              >
                <Building2 size={16} className="shrink-0 opacity-90" />
                기업회원
              </button>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white sm:left-3 sm:h-4 sm:w-4" />
                <input
                  className={`${inputClass} py-2 pl-8 text-xs sm:py-2.5 sm:pl-10 sm:text-sm`}
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder={memberKind === 'Worker' ? '성명·회원번호 검색' : '상호명·대표명·회원번호 검색'}
                  aria-label={memberKind === 'Worker' ? '성명 또는 회원번호 검색' : '상호명, 대표 성명, 회원번호 검색'}
                />
              </div>
              <button
                type="button"
                onClick={onSearch}
                className="shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-2 text-xs font-bold text-emerald-50 transition hover:bg-emerald-500/30 sm:px-4 sm:text-sm"
              >
                검색
              </button>
            </div>
            {matches.length > 0 ? (
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/30 p-2">
                {matches.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => applyMember(u)}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm transition ${
                        selected?.id === u.id ? 'bg-emerald-500/20 text-white' : 'text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate font-medium">
                        {u.role === 'Employer' ? pickTradeName(u) || u.name : u.name}
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] text-white">{u.memberNo || u.id}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-center text-[11px] text-white">검색 결과가 없습니다. API 미연동 시 데모 회원만 표시됩니다.</p>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
            <h4 className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
              <CreditCard size={18} className="text-emerald-300/90" />
              입금 정보 입력
            </h4>

            {memberKind === 'Employer' ? (
              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className={fieldLabel}>상호명</label>
                  <input className={inputClass} value={tradeName} onChange={(e) => setTradeName(e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label className={fieldLabel}>사업자등록번호</label>
                  <input
                    className={inputClass}
                    value={businessNumber}
                    onChange={(e) => setBusinessNumber(e.target.value)}
                    placeholder="000-00-00000"
                  />
                </div>
              </div>
            ) : null}

            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="min-w-0">
                <label className={fieldLabel}>{memberKind === 'Employer' ? '대표 성명' : '성명'}</label>
                <input className={inputClass} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </div>
              <div className="min-w-0">
                <label className={fieldLabel}>핸드폰 번호</label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white sm:left-3" />
                  <input
                    className={`${inputClass} pl-9 sm:pl-10`}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="010-0000-0000"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label className={fieldLabel}>회원번호</label>
                <div className="relative">
                  <Hash className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white sm:left-3" />
                  <input
                    className={`${inputClass} pl-9 sm:pl-10`}
                    value={memberNo}
                    onChange={(e) => setMemberNo(e.target.value)}
                    placeholder="회원번호"
                  />
                </div>
              </div>
            </div>

            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="min-w-0">
                <label className={fieldLabel}>주민등록번호</label>
                {memberKind === 'Worker' ? (
                  <>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <input
                        className={`${inputClass} max-w-[11rem]`}
                        value={residentFront}
                        onChange={(e) => setResidentFront(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="앞 6자리"
                        inputMode="numeric"
                      />
                      <span className="text-white">—</span>
                      <input
                        className={`${inputClass} min-w-0 flex-1 sm:max-w-[12rem]`}
                        value={residentBack}
                        onChange={(e) => setResidentBack(e.target.value.replace(/\D/g, '').slice(0, 7))}
                        placeholder="뒤 7자리"
                        inputMode="numeric"
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-white">내역 목록에는 주민번호가 마스킹되어 표시됩니다.</p>
                  </>
                ) : (
                  <div className="mt-1 flex min-h-[2.5rem] items-center rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-white">
                    해당 없음
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <label className={fieldLabel}>입금일자</label>
                <input
                  type="date"
                  className={inputClass}
                  value={depositYmd}
                  onChange={(e) => setDepositYmd(e.target.value)}
                />
              </div>
              <div className="min-w-0">
                <label className={fieldLabel}>입금 금액 (원)</label>
                <input
                  className={`${inputClass} tabular-nums`}
                  value={formatDigitsWithCommas(amountDigits)}
                  onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, '').slice(0, 14))}
                  placeholder="0"
                  inputMode="numeric"
                  autoComplete="off"
                />
              </div>
            </div>

            <div>
              <label className={fieldLabel}>입금 확인 사진</label>
              <div className="mt-1 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <label
                  className={`${DEPOSIT_THUMB_BOX} border-dashed border-white/30 hover:border-emerald-400/45`}
                >
                  <input type="file" accept="image/*" className="sr-only" onChange={onPhotoPick} />
                  {proofPhoto ? (
                    <img src={proofPhoto} alt="" className={DEPOSIT_THUMB_IMG} />
                  ) : (
                    <span className="relative z-[1] flex flex-col items-center justify-center gap-0.5 px-1 text-center text-[9px] leading-tight text-white">
                      <ImagePlus size={22} className="text-white" />
                      클릭
                    </span>
                  )}
                </label>
                <p className="max-w-md text-[11px] leading-relaxed text-white">
                  통장 이체 캡처·입금증 등 증빙 이미지를 등록할 수 있습니다. 목록 썸네일과 동일한 크기로 표시됩니다.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSave}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-400/45 bg-gradient-to-r from-emerald-600/80 to-teal-600/70 py-3.5 text-sm font-bold text-white shadow-lg transition hover:from-emerald-500/90 hover:to-teal-500/80"
            >
              <Save size={18} />
              입금 금액 저장
            </button>
          </div>
        </div>

        <aside className="rounded-2xl border border-white/10 bg-black/20 p-4 text-[12px] leading-relaxed text-white">
          <p className="font-semibold text-white">처리 순서</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4">
            <li>회원 유형 선택 후 성명 또는 상호명으로 검색합니다.</li>
            <li>목록에서 해당 회원을 눌러 기본 정보를 불러옵니다.</li>
            <li>성명·핸드폰·회원번호, 주민번호·입금일자·금액·사진을 확인·수정한 뒤 저장합니다.</li>
            <li>하단에서 입금일 기간을 선택해 입출금 저장 내역을 조회합니다.</li>
          </ol>
        </aside>
      </div>

      <section className="w-full rounded-2xl border border-white/[0.08] bg-black/30 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
          <CalendarRange size={20} className="shrink-0 text-emerald-300/90" />
          <h4 className="text-base font-bold text-white">저장 내역</h4>
          <span className="text-[11px] text-white">입금일 기준</span>
        </div>

        <div className="mb-3 flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-white">입금일 조회</span>
          <input
            type="date"
            value={filterStartYmd}
            onChange={(e) => setFilterStartYmd(e.target.value)}
            className={`${inputClass} h-10 w-[min(100%,10.5rem)] shrink-0 py-2 text-xs sm:w-44 sm:text-sm [&::-webkit-calendar-picker-indicator]:opacity-70`}
          />
          <span className="shrink-0 text-white">~</span>
          <input
            type="date"
            value={filterEndYmd}
            onChange={(e) => setFilterEndYmd(e.target.value)}
            className={`${inputClass} h-10 w-[min(100%,10.5rem)] shrink-0 py-2 text-xs sm:w-44 sm:text-sm [&::-webkit-calendar-picker-indicator]:opacity-70`}
          />
          <span className="ml-auto shrink-0 whitespace-nowrap text-xs tabular-nums text-emerald-200/90">
            {filteredRecords.length}건
          </span>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refreshRecords()}
            className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            전체 새로고침
          </button>
          <button
            type="button"
            onClick={() => {
              const t = todayYmd();
              setFilterStartYmd(t);
              setFilterEndYmd(t);
            }}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-100/90 hover:bg-emerald-500/20"
          >
            당일로
          </button>
          <span className="text-xs text-white">
            {filterStartYmd} ~ {filterEndYmd} · 전체 저장 {records.length}건
          </span>
        </div>

        <div className="w-full overflow-x-auto rounded-xl border border-white/[0.06]">
          <table className="w-full min-w-[800px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.04] text-[11px] uppercase tracking-wide text-white">
                <th className="px-3 py-2.5">입금일</th>
                <th className="px-3 py-2.5">구분</th>
                <th className="px-3 py-2.5">성명 / 상호</th>
                <th className="px-3 py-2.5">주민번호</th>
                <th className="px-3 py-2.5">사업자번호</th>
                <th className="px-3 py-2.5">회원번호</th>
                <th className="px-3 py-2.5">연락처</th>
                <th className="px-3 py-2.5 text-right">금액</th>
                <th className="px-3 py-2.5">저장일시</th>
                <th className="px-3 py-2.5">사진</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((r) => (
                <tr key={r.id} className="border-b border-white/[0.05] text-white hover:bg-white/[0.03]">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{r.depositYmd}</td>
                  <td className="px-3 py-2.5">{r.memberKind === 'Worker' ? '개인' : '기업'}</td>
                  <td className="max-w-[12rem] px-3 py-2.5">
                    <div className="truncate font-medium text-white">{r.tradeName || r.displayName}</div>
                    {r.tradeName ? <div className="truncate text-[11px] text-white">대표 {r.displayName}</div> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-white">
                    {r.memberKind === 'Worker' ? maskResidentIdForDisplay(r.residentId) : '—'}
                  </td>
                  <td className="max-w-[8rem] truncate px-3 py-2.5 font-mono text-[11px] text-white">
                    {r.businessNumber?.trim() ? r.businessNumber.trim() : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{r.memberNo}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-white">{r.phone}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold text-emerald-200/95">
                    {formatWon(r.amountWon)}원
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-white">
                    {new Date(r.createdAt).toLocaleString('ko-KR')}
                  </td>
                  <td className="px-3 py-2 align-middle">
                    {r.proofPhoto ? (
                      <div className={DEPOSIT_THUMB_FRAME}>
                        <img src={r.proofPhoto} alt="" className={DEPOSIT_THUMB_IMG} />
                      </div>
                    ) : (
                      <div
                        className={`${DEPOSIT_THUMB_FRAME} flex items-center justify-center border-dashed border-white/25`}
                      >
                        <span className="text-[10px] text-white">없음</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {records.length === 0 ? (
            <p className="py-10 text-center text-sm text-white">저장된 입출금 내역이 없습니다.</p>
          ) : filteredRecords.length === 0 ? (
            <p className="py-10 text-center text-sm text-white">선택한 기간에 해당하는 내역이 없습니다.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
};

export default WorkerBankTransferSettlementPanel;
