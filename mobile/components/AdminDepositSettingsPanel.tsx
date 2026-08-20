import React, { useEffect, useState } from 'react';
import {
  getDepositSettings,
  setDepositSettings,
  subscribeDepositSettings,
  type DepositSettings,
} from '../services/payment/depositSettingsStore';
import { showAppAlert } from '../services/ui/appAlertStore';

/**
 * 모바일 내 관리자 화면 — 무통장 입금 안내(은행·계좌·예금주) 저장.
 * PC 관리자「관리자계좌등록」과 동일 `mobile.payment.bank-deposit` 문서·API 로 동기화됩니다.
 */
export default function AdminDepositSettingsPanel() {
  const [form, setForm] = useState<DepositSettings>(() => getDepositSettings());

  useEffect(() => {
    return subscribeDepositSettings(() => setForm(getDepositSettings()));
  }, []);

  const save = () => {
    setDepositSettings(form);
    showAppAlert('입금 계좌 정보가 저장되었습니다. 모바일 결제 화면에 반영됩니다.');
  };

  return (
    <div className="mt-6 w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/80 p-4 text-left">
      <h3 className="mb-3 text-sm font-bold text-cyan-300">무통장 입금 안내 (모바일 반영)</h3>
      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">
            은행명
          </label>
          <input
            value={form.bank}
            onChange={(e) => setForm((f) => ({ ...f, bank: e.target.value }))}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/40"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">
            계좌번호
          </label>
          <input
            value={form.account}
            onChange={(e) => setForm((f) => ({ ...f, account: e.target.value }))}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white outline-none focus:border-cyan-500/40"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">
            예금주
          </label>
          <input
            value={form.holder}
            onChange={(e) => setForm((f) => ({ ...f, holder: e.target.value }))}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/40"
          />
        </div>
        <button
          type="button"
          onClick={save}
          className="mt-2 w-full rounded-xl bg-cyan-600 py-2.5 text-sm font-bold text-white hover:bg-cyan-500"
        >
          입금 정보 저장
        </button>
      </div>
    </div>
  );
}
