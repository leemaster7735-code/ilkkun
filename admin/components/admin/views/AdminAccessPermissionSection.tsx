import React, { useEffect, useMemo, useState } from 'react';
import { Building2, KeyRound, Pencil, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { AdminGrade } from '../../../types';
import { adminConfirm } from '../../../utils/adminDialog';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import {
  addAdminAccessPermissionRecord,
  findAccessPermissionByLoginId,
  getAdminAccessPermissionRecords,
  nextAccessPermissionNo,
  removeAdminAccessPermissionRecord,
  subscribeAdminAccessPermission,
  updateAdminAccessPermissionRecord,
  type AdminAccessPermissionRecord,
} from '../../../services/admin/adminAccessPermissionStore';
import { digitsOnly, formatKoreanPhoneInput, formatResidentRegistrationInput } from '../../../utils/koreanIdPhoneFormat';

function maskResidentId(v: string): string {
  const s = digitsOnly(v);
  if (s.length < 7) return '—';
  return `${s.slice(0, 6)}-*******`;
}

function maskPhone(v: string): string {
  const d = digitsOnly(v);
  if (d.length < 10) return d || '—';
  return `${d.slice(0, 3)}-****-${d.slice(-4)}`;
}

const shell =
  'rounded-[1.35rem] border border-indigo-200/20 bg-gradient-to-br from-indigo-950/40 via-slate-950/85 to-slate-950/90 p-[1px] shadow-[0_24px_80px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]';
const inner =
  'rounded-[1.28rem] border border-white/[0.07] bg-gradient-to-b from-white/[0.07] to-white/[0.02] px-5 py-5 backdrop-blur-md sm:px-6 sm:py-6';

export type AdminAccessPermissionSectionProps = {
  adminGrade?: AdminGrade;
};

export default function AdminAccessPermissionSection({ adminGrade = AdminGrade.A }: AdminAccessPermissionSectionProps) {
  const canEdit = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);
  const canDelete = hasAdminPermission(adminGrade ?? null, AdminAction.DELETE);

  const [rows, setRows] = useState<AdminAccessPermissionRecord[]>(() => getAdminAccessPermissionRecords());
  useEffect(() => subscribeAdminAccessPermission(() => setRows(getAdminAccessPermissionRecords())), []);

  const previewNo = useMemo(() => nextAccessPermissionNo(), [rows]);

  const [org, setOrg] = useState('');
  const [loginId, setLoginId] = useState('');
  const [name, setName] = useState('');
  const [residentId, setResidentId] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<AdminAccessPermissionRecord | null>(null);

  const resetForm = () => {
    setOrg('');
    setLoginId('');
    setName('');
    setResidentId('');
    setPhone('');
    setAddress('');
    setLoginPassword('');
  };

  const submitAdd = () => {
    if (!canEdit) return;
    const lid = loginId.trim();
    if (!lid) {
      alert('아이디를 입력해 주세요.');
      return;
    }
    if (findAccessPermissionByLoginId(lid)) {
      alert('이미 등록된 아이디입니다.');
      return;
    }
    if (!name.trim()) {
      alert('성명을 입력해 주세요.');
      return;
    }
    const ph = digitsOnly(phone);
    if (ph.length < 10) {
      alert('핸드폰 번호를 확인해 주세요.');
      return;
    }
    if (!loginPassword.trim()) {
      alert('로그인 비밀번호를 입력해 주세요.');
      return;
    }
    addAdminAccessPermissionRecord({
      org: org.trim(),
      loginId: lid,
      name: name.trim(),
      residentId: residentId.trim(),
      phone: ph,
      address: address.trim(),
      loginPassword: loginPassword.trim(),
      grade: AdminGrade.B,
    });
    resetForm();
    alert('관리자 접속 권한이 등록되었습니다.');
  };

  const openEdit = (r: AdminAccessPermissionRecord) => {
    setEditRow({ ...r, loginPassword: '' });
    setEditOpen(true);
  };

  const saveEdit = () => {
    if (!canEdit || !editRow) return;
    const lid = editRow.loginId.trim();
    if (!lid || !editRow.name.trim()) {
      alert('아이디·성명은 필수입니다.');
      return;
    }
    const ph = digitsOnly(editRow.phone);
    if (ph.length < 10) {
      alert('핸드폰 번호를 확인해 주세요.');
      return;
    }
    const other = findAccessPermissionByLoginId(lid);
    if (other && other.id !== editRow.id) {
      alert('다른 행에서 이미 사용 중인 아이디입니다.');
      return;
    }
    const pwTrim = editRow.loginPassword.trim();
    const patch: Partial<AdminAccessPermissionRecord> = {
      org: editRow.org.trim(),
      loginId: lid,
      name: editRow.name.trim(),
      residentId: editRow.residentId.trim(),
      phone: ph,
      address: editRow.address.trim(),
      grade: editRow.grade,
    };
    if (pwTrim) {
      patch.loginPassword = pwTrim;
    }
    updateAdminAccessPermissionRecord(editRow.id, patch);
    setEditOpen(false);
    setEditRow(null);
    alert('수정되었습니다.');
  };

  return (
    <div id="ilkkun-admin-access-permission" className="scroll-mt-8 space-y-8">
      <section className={shell}>
        <div className={inner}>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/35 bg-gradient-to-br from-indigo-500/35 to-slate-800 text-indigo-100 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
                <Shield size={24} strokeWidth={2.1} aria-hidden />
              </span>
              <div>
                <h3 className="text-lg font-black tracking-tight text-white sm:text-xl">관리자 접속 권한 등록</h3>
                <p className="mt-1 max-w-3xl text-[12px] leading-relaxed text-white/55 sm:text-[13px]">
                  등록된 <span className="text-indigo-200/90">아이디·비밀번호</span>로 로그인한 뒤, 해당{' '}
                  <span className="text-cyan-200/90">핸드폰 번호</span>로 발송된 OTP로 2차 인증합니다. (도메인 1차
                  인증은 지정 번호 <span className="text-amber-200/90">010-7735-6899</span> — 실 SMS는 API 연동 시
                  교체)
                </p>
              </div>
            </div>
          </div>

          {!canEdit ? (
            <p className="rounded-xl border border-amber-500/25 bg-amber-950/30 px-4 py-3 text-sm text-amber-100/90">
              편집 권한이 없습니다.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <p className="mb-2 text-[11px] font-bold text-white/45">No. (저장 시 자동)</p>
                <p className="text-2xl font-black tabular-nums text-indigo-100">{previewNo}</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <label className="mb-1 block text-[11px] font-bold text-white/55">소속 *</label>
                <input
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                  placeholder="예: 운영팀"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <label className="mb-1 block text-[11px] font-bold text-white/55">아이디 *</label>
                <input
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 font-mono text-sm text-white outline-none focus:border-indigo-400/45"
                  autoComplete="off"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <label className="mb-1 block text-[11px] font-bold text-white/55">성명 *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <label className="mb-1 block text-[11px] font-bold text-white/55">주민등록번호 *</label>
                <input
                  value={residentId}
                  onChange={(e) => setResidentId(formatResidentRegistrationInput(e.target.value))}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                  inputMode="numeric"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <label className="mb-1 block text-[11px] font-bold text-white/55">핸드폰 번호 * (OTP 수신)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(formatKoreanPhoneInput(e.target.value))}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                  inputMode="tel"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4 lg:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-white/55">주소</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                  placeholder="도로명 주소 등"
                />
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4 lg:col-span-2">
                <label className="mb-1 flex items-center gap-2 text-[11px] font-bold text-white/55">
                  <KeyRound size={14} className="text-amber-200/80" aria-hidden />
                  로그인 비밀번호 * (2단계 전 아이디·비밀번호 검증용)
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400/45"
                  autoComplete="new-password"
                />
              </div>
              <div className="flex justify-end lg:col-span-2">
                <button
                  type="button"
                  onClick={submitAdd}
                  className="inline-flex items-center gap-2 rounded-2xl border border-indigo-400/40 bg-gradient-to-r from-indigo-500/30 via-indigo-600/20 to-slate-800/40 px-8 py-3 text-sm font-black text-indigo-50 shadow-[0_0_28px_rgba(99,102,241,0.2)] transition hover:brightness-110 active:scale-[0.99]"
                >
                  <UserPlus size={18} aria-hidden />
                  등록 저장
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className={shell}>
        <div className={inner}>
          <div className="mb-5 flex items-center gap-3 border-b border-white/[0.08] pb-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/35 to-indigo-700/25 text-cyan-50">
              <Users size={22} aria-hidden />
            </span>
            <div>
              <h3 className="text-lg font-black text-white sm:text-xl">관리자 접속 권한 등록 정보</h3>
              <p className="text-[11px] text-white/50">등록된 관리자 목록 · 수정·삭제</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/[0.06]">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/30 text-[10px] font-black uppercase tracking-wide text-white/45">
                  <th className="px-3 py-3">No</th>
                  <th className="px-3 py-3">소속</th>
                  <th className="px-3 py-3">아이디</th>
                  <th className="px-3 py-3">성명</th>
                  <th className="px-3 py-3">주민번호</th>
                  <th className="px-3 py-3">핸드폰</th>
                  <th className="px-3 py-3">주소</th>
                  <th className="w-28 px-3 py-3">관리</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-white/35">
                      등록된 관리자 접속 권한이 없습니다.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="border-b border-white/[0.04] text-white/85 hover:bg-white/[0.03]">
                      <td className="px-3 py-2.5 font-bold text-indigo-100">{r.no}</td>
                      <td className="px-3 py-2.5">{r.org || '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-cyan-100/90">{r.loginId}</td>
                      <td className="px-3 py-2.5 font-semibold text-white">{r.name}</td>
                      <td className="px-3 py-2.5 text-white/55">{maskResidentId(r.residentId)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-white/75">{maskPhone(r.phone)}</td>
                      <td className="max-w-[200px] px-3 py-2.5 text-white/60" title={r.address}>
                        <span className="line-clamp-2">{r.address || '—'}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openEdit(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-white/10"
                            >
                              <Pencil size={13} aria-hidden />
                              수정
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (await adminConfirm('이 관리자 접속 권한을 삭제할까요?')) removeAdminAccessPermissionRecord(r.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/40 px-2 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-900/55"
                            >
                              <Trash2 size={13} aria-hidden />
                              삭제
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {editOpen && editRow ? (
        <div className="fixed inset-0 z-[420] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <h4 className="flex items-center gap-2 text-lg font-bold text-white">
                <Building2 size={20} className="text-indigo-300" aria-hidden />
                접속 권한 수정
              </h4>
              <button
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  setEditRow(null);
                }}
                className="rounded-lg p-2 text-white/60 hover:bg-white/10"
              >
                닫기
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <div>
                <label className="text-[11px] font-bold text-white/50">No</label>
                <p className="mt-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white/80">{editRow.no}</p>
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">소속</label>
                <input
                  value={editRow.org}
                  onChange={(e) => setEditRow({ ...editRow, org: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">아이디</label>
                <input
                  value={editRow.loginId}
                  onChange={(e) => setEditRow({ ...editRow, loginId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">성명</label>
                <input
                  value={editRow.name}
                  onChange={(e) => setEditRow({ ...editRow, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">주민등록번호</label>
                <input
                  value={editRow.residentId}
                  onChange={(e) => setEditRow({ ...editRow, residentId: formatResidentRegistrationInput(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">핸드폰 (OTP)</label>
                <input
                  value={formatKoreanPhoneInput(editRow.phone)}
                  onChange={(e) => setEditRow({ ...editRow, phone: digitsOnly(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">주소</label>
                <input
                  value={editRow.address}
                  onChange={(e) => setEditRow({ ...editRow, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-white/50">로그인 비밀번호</label>
                <p className="mt-0.5 text-[10px] text-white/40">비워두면 기존 비밀번호를 유지합니다. 변경 시에만 입력하세요.</p>
                <input
                  type="password"
                  value={editRow.loginPassword}
                  onChange={(e) => setEditRow({ ...editRow, loginPassword: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/45"
                  autoComplete="new-password"
                  placeholder="변경 시에만 입력"
                />
              </div>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-white/10 px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  setEditRow(null);
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-white/70 hover:bg-white/5"
              >
                취소
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="rounded-xl border border-indigo-400/40 bg-indigo-600/40 px-5 py-2 text-sm font-black text-indigo-50 hover:bg-indigo-600/55"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
