import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Landmark, Sparkles, X } from 'lucide-react';
import { getDoc, setDoc, subscribeDoc } from '../../../services/config/configStore';
import type { ConfigEnvelope } from '../../../services/config/configTypes';
import { DOC_MOBILE_BANK_DEPOSIT, type BankDepositConfigPayload } from '../../../services/payment/bankDepositConfigDoc';
import { AdminGrade } from '../../../types';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';

const MOBILE_LS_KEY = 'ilkkun_mobile_deposit_settings_v1';

function loadForm(): BankDepositConfigPayload {
  const env = getDoc<BankDepositConfigPayload>(DOC_MOBILE_BANK_DEPOSIT);
  const d = env?.data;
  if (d && typeof d === 'object') {
    return {
      holder: String(d.holder || '').trim(),
      bank: String(d.bank || '').trim(),
      account: String(d.account || '').trim(),
    };
  }
  try {
    const raw = localStorage.getItem(MOBILE_LS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Record<string, unknown>;
      return {
        holder: String(p.holder || '').trim(),
        bank: String(p.bank || '').trim(),
        account: String(p.account || '').trim(),
      };
    }
  } catch {
    /* ignore */
  }
  return { holder: '', bank: '', account: '' };
}

export type AdminBankDepositSettingsCardProps = {
  adminGrade?: AdminGrade;
};

export default function AdminBankDepositSettingsCard({ adminGrade = AdminGrade.A }: AdminBankDepositSettingsCardProps) {
  const canEdit = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);
  const [form, setForm] = useState<BankDepositConfigPayload>(() => loadForm());
  const [successOpen, setSuccessOpen] = useState(false);

  useEffect(() => {
    const onPing = () => setForm(loadForm());
    window.addEventListener('ilkkun-deposit-settings', onPing);
    const unsub = subscribeDoc(DOC_MOBILE_BANK_DEPOSIT, onPing);
    return () => {
      window.removeEventListener('ilkkun-deposit-settings', onPing);
      unsub();
    };
  }, []);

  const save = useCallback(() => {
    if (!canEdit) return;
    const prev = getDoc<BankDepositConfigPayload>(DOC_MOBILE_BANK_DEPOSIT);
    const env: ConfigEnvelope<BankDepositConfigPayload> = {
      id: DOC_MOBILE_BANK_DEPOSIT,
      version: (prev?.version || 0) + 1,
      updatedAt: Date.now(),
      data: {
        holder: form.holder.trim(),
        bank: form.bank.trim(),
        account: form.account.trim(),
      },
    };
    setDoc(DOC_MOBILE_BANK_DEPOSIT, env);
    try {
      localStorage.setItem(MOBILE_LS_KEY, JSON.stringify(env.data));
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent('ilkkun-deposit-settings'));
    setSuccessOpen(true);
  }, [canEdit, form]);

  const fieldClass =
    'w-full min-w-0 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500';
  const labelClass = 'mb-1 ml-0.5 block text-sm font-bold uppercase tracking-wide text-white/50';

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-slate-900/50 p-6 shadow-xl sm:p-8">
      <div className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <h3 className="flex items-center gap-3 text-3xl font-bold text-white">
          <Landmark size={28} className="text-amber-300" />
          관리자계좌등록
        </h3>
        <p className="max-w-2xl text-sm leading-relaxed text-white/55">
          예금주·은행·계좌번호를 등록·수정합니다. 저장 내용은 모바일{' '}
          <span className="font-semibold text-cyan-200/90">시스템 메뉴 → 결제관리 → 무통장 입금</span>에 그대로
          반영됩니다.
        </p>
      </div>

      {!canEdit ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-6 text-center text-sm font-semibold text-rose-100">
          현재 등급에서는 계좌 정보를 수정할 수 없습니다.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-3">
            <div>
              <label className={labelClass}>예금주명</label>
              <input
                type="text"
                value={form.holder}
                onChange={(e) => setForm((f) => ({ ...f, holder: e.target.value }))}
                className={fieldClass}
                placeholder="예금주"
                autoComplete="name"
              />
            </div>
            <div>
              <label className={labelClass}>은행명</label>
              <input
                type="text"
                value={form.bank}
                onChange={(e) => setForm((f) => ({ ...f, bank: e.target.value }))}
                className={fieldClass}
                placeholder="예: 국민은행"
                autoComplete="off"
              />
            </div>
            <div>
              <label className={labelClass}>계좌번호</label>
              <input
                type="text"
                inputMode="numeric"
                value={form.account}
                onChange={(e) => setForm((f) => ({ ...f, account: e.target.value }))}
                className={`${fieldClass} font-mono`}
                placeholder="계좌번호 (- 포함 가능)"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setForm(loadForm())}
              className="rounded-xl border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-bold text-white/80 hover:bg-white/10"
            >
              되돌리기
            </button>
            <button
              type="button"
              onClick={save}
              className="rounded-xl bg-amber-600 px-10 py-3 text-sm font-bold text-white shadow-lg shadow-amber-500/25 hover:bg-amber-500"
            >
              저장
            </button>
          </div>
        </div>
      )}

      {successOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[480] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md animate-[fadeIn_0.2s_ease-out]"
              role="presentation"
              onClick={(e) => {
                if (e.target === e.currentTarget) setSuccessOpen(false);
              }}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="admin-bank-deposit-success-title"
                className="relative w-full max-w-[min(100%,22rem)] overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-b from-slate-900/98 via-[#0c0f14] to-slate-950 shadow-[0_0_0_1px_rgba(251,191,36,0.08),0_24px_64px_rgba(0,0,0,0.55),0_0_48px_rgba(245,158,11,0.12)]"
                onClick={(e) => e.stopPropagation()}
              >
                <span
                  className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-500/15 blur-2xl"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-amber-600/10 blur-2xl"
                  aria-hidden
                />
                <button
                  type="button"
                  onClick={() => setSuccessOpen(false)}
                  className="absolute right-3 top-3 rounded-xl border border-white/10 bg-white/[0.06] p-2 text-white/55 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
                  aria-label="닫기"
                >
                  <X size={18} />
                </button>
                <div className="relative px-6 pb-6 pt-8 text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/25 to-amber-950/50 shadow-inner shadow-amber-900/20">
                    <div className="relative">
                      <Landmark className="text-amber-200/90" size={28} strokeWidth={1.75} aria-hidden />
                      <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-600 text-white shadow-lg">
                        <Check size={14} strokeWidth={3} aria-hidden />
                      </span>
                    </div>
                  </div>
                  <div className="mb-1 flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/70">
                    <Sparkles size={12} className="text-amber-300/80" aria-hidden />
                    <span>등록 완료</span>
                  </div>
                  <h2
                    id="admin-bank-deposit-success-title"
                    className="bg-gradient-to-r from-amber-100 via-white to-amber-100/90 bg-clip-text text-lg font-bold tracking-tight text-transparent sm:text-xl"
                  >
                    계좌가 등록되었습니다
                  </h2>
                  <p className="mt-3 text-xs leading-relaxed text-white/45">
                    모바일 결제관리 · 무통장 입금에 반영됩니다.
                  </p>
                  <div className="pointer-events-none mx-auto mt-4 h-px max-w-[12rem] bg-gradient-to-r from-transparent via-amber-400/35 to-transparent" />
                  <button
                    type="button"
                    onClick={() => setSuccessOpen(false)}
                    className="mt-6 w-full rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-600 to-amber-500 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,119,6,0.35)] transition hover:from-amber-500 hover:to-amber-400 hover:shadow-[0_8px_28px_rgba(245,158,11,0.4)]"
                  >
                    확인
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
