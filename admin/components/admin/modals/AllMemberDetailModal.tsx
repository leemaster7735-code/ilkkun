import React, { useCallback, useEffect, useState } from 'react';
import '../../../styles/memberSignupPreview.css';
import { X, Ban, Unlock, UserMinus, Hash, Save, Pencil, Trash2 } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import { adminConfirm, adminAlert } from '../../../utils/adminDialog';
import { pushService } from '../../../services/notification/pushService';
import { notifyMemberPush } from '../../../services/notification/memberAdminPush';
import MemberSignupReadOnlyDetail, {
  MemberDetailReadOnlyHeader,
} from '../member/MemberSignupReadOnlyDetail';
import MemberRegistrationAdminDetail, {
  type MemberDetailImageKey,
} from '../member/MemberRegistrationAdminDetail';
import MemberErrandListPreview from '../member/MemberErrandListPreview';
import { openDaumPostcodeSearch } from '../../../utils/daumPostcodeSearch';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

interface AllMemberDetailModalProps {
  user: UserRegistrationData;
  onClose: () => void;
  onSave: (user: UserRegistrationData, options?: { keepOpen?: boolean }) => void | Promise<UserRegistrationData | void>;
  /** 강제탈퇴 처리 (선택) — 미제공 시 onSave 로 status='Withdrawn' 저장 */
  onForceWithdraw?: (user: UserRegistrationData, reason: string, withdrawAtIso: string) => void | Promise<void>;
  /** 회원 영구 삭제 (활동중·탈퇴 모두) */
  onDeleteMember?: (user: UserRegistrationData) => void | Promise<void>;
  /** @deprecated onDeleteMember 사용 */
  onDeleteWithdrawn?: (user: UserRegistrationData) => void | Promise<void>;
}

function formatKoreanDateLabel(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  } catch {
    return iso;
  }
}

function toDateInputValue(iso: string | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

const AllMemberDetailModal: React.FC<AllMemberDetailModalProps> = ({
  user,
  onClose,
  onSave,
  onForceWithdraw,
  onDeleteMember,
  onDeleteWithdrawn,
}) => {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendFrom, setSuspendFrom] = useState('');
  const [suspendUntil, setSuspendUntil] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawAt, setWithdrawAt] = useState('');
  const [memberNoDraft, setMemberNoDraft] = useState('');
  const [memberNoSaving, setMemberNoSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<UserRegistrationData>(user);
  const [geoLatStr, setGeoLatStr] = useState('');
  const [geoLngStr, setGeoLngStr] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imageDraft, setImageDraft] = useState<NonNullable<UserRegistrationData['images']>>({});
  const [imageSaving, setImageSaving] = useState(false);

  const displayUser = editing ? draft : user;
  const isWorker = displayUser.role === 'Worker';
  const borderAccent = isWorker ? 'border-cyan-500/35' : 'border-violet-500/35';
  const memberNoPrefix = isWorker ? 'IL-' : 'UN-';
  const memberNoPlaceholder = isWorker ? 'IL-12345678 (8자리)' : 'UN-1234567890 (10자리)';

  const patch = useCallback((p: Partial<UserRegistrationData>) => {
    setDraft((prev) => ({ ...prev, ...p }));
  }, []);
  const handleAddressSearch = useCallback(async () => {
    const picked = await openDaumPostcodeSearch();
    if (!picked) return;
    const { roadAddress, zonecode } = picked;
    if (displayUser.role === 'Worker') {
      const det = String(draft.detailAddress ?? '').trim();
      patch({
        addressMain: roadAddress,
        postcode: zonecode,
        address: [roadAddress, det].filter(Boolean).join(' ').trim(),
      });
      return;
    }
    const det = String(draft.businessDetailAddress ?? '').trim();
    const joined = [roadAddress, det].filter(Boolean).join(' ').trim();
    patch({
      businessAddressMain: roadAddress,
      postcode: zonecode,
      address: joined || draft.address,
      business: {
        number: '',
        name: '',
        address: joined || draft.business?.address || '',
        phone: '',
        ...(draft.business || {}),
        address: joined || draft.business?.address || '',
      },
    });
  }, [displayUser.role, draft, patch]);
  const patchImageDraft = useCallback((key: MemberDetailImageKey, url: string) => {
    setImageDraft((prev) => ({ ...prev, [key]: url }));
  }, []);
  const patchImage = useCallback((key: MemberDetailImageKey, url: string) => {
    setDraft((prev) => ({
      ...prev,
      images: { ...(prev.images || {}), [key]: url },
    }));
    patchImageDraft(key, url);
  }, [patchImageDraft]);
  const patchBusiness = useCallback((p: Partial<NonNullable<UserRegistrationData['business']>>) => {
    setDraft((prev) => ({
      ...prev,
      business: {
        number: '',
        name: '',
        address: '',
        phone: '',
        ...(prev.business || {}),
        ...p,
      },
    }));
  }, []);

  useEffect(() => {
    void pushService.requestPermission();
  }, []);

  useEffect(() => {
    setSuspendReason('');
    setSuspendFrom(toDateInputValue(user.suspendFrom) || '');
    setSuspendUntil(toDateInputValue(user.suspendUntil) || '');
    setWithdrawReason('');
    setWithdrawAt(toDateInputValue(new Date().toISOString()));
    setMemberNoDraft(user.memberNo?.trim() || '');
    setDraft(user);
    setImageDraft({ ...(user.images || {}) });
    setEditing(false);
    setGeoLatStr(user.geo?.lat != null ? String(user.geo.lat) : '');
    setGeoLngStr(user.geo?.lng != null ? String(user.geo.lng) : '');
  }, [user]);

  const handleStartEdit = () => {
    setDraft(user);
    setGeoLatStr(user.geo?.lat != null ? String(user.geo.lat) : '');
    setGeoLngStr(user.geo?.lng != null ? String(user.geo.lng) : '');
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setDraft(user);
    setEditing(false);
  };

  const handleSaveImages = async () => {
    setImageSaving(true);
    try {
      await Promise.resolve(onSave({ ...user, images: imageDraft }, { keepOpen: true }));
      await adminAlert('서류 이미지가 저장되었습니다.', 'success');
    } catch {
      /* 부모에서 오류 알림 */
    } finally {
      setImageSaving(false);
    }
  };

  const handleSaveAll = async () => {
    const lat = Number.parseFloat(geoLatStr);
    const lng = Number.parseFloat(geoLngStr);
    const next: UserRegistrationData = {
      ...draft,
      geo:
        Number.isFinite(lat) && Number.isFinite(lng)
          ? { lat, lng, source: draft.geo?.source || 'manual' }
          : draft.geo,
    };
    setSaving(true);
    try {
      await Promise.resolve(onSave(next, { keepOpen: true }));
      setEditing(false);
      await adminAlert('저장 되었습니다', 'success');
    } catch {
      /* 부모에서 오류 알림 */
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMember = async () => {
    const del = onDeleteMember || onDeleteWithdrawn;
    if (!del) {
      await adminAlert('삭제 기능을 사용할 수 없습니다.', 'error');
      return;
    }
    if (
      !(await adminConfirm('정말로 삭제하시겠습니까?', {
        confirmLabel: 'Yes',
        cancelLabel: 'No',
      }))
    ) {
      return;
    }
    setDeleting(true);
    try {
      await Promise.resolve(del(user));
      await adminAlert('삭제 되었습니다', 'success');
      onClose();
    } catch {
      /* 부모에서 오류 알림 */
    } finally {
      setDeleting(false);
    }
  };

  /** 회원번호 단독 저장 — 빈값 그대로 저장하면 서버가 자동 발번(IL-/UN-)해 응답합니다. */
  const handleSaveMemberNo = async () => {
    const next = memberNoDraft.trim();
    if (next && !next.startsWith(memberNoPrefix)) {
      if (!(await adminConfirm(`회원번호가 ${memberNoPrefix} 접두사로 시작하지 않습니다.\n그대로 저장하시겠습니까?`))) {
        return;
      }
    }
    setMemberNoSaving(true);
    try {
      await Promise.resolve(onSave({ ...user, memberNo: next }, { keepOpen: true }));
      await adminAlert('저장 되었습니다', 'success');
    } finally {
      setMemberNoSaving(false);
    }
  };

  const handleSuspend = () => {
    if (!suspendReason.trim()) {
      alert('정지 사유를 입력해 주세요.');
      return;
    }
    if (!suspendFrom.trim() || !suspendUntil.trim()) {
      alert('정지 시작일과 종료일을 모두 선택해 주세요.');
      return;
    }
    const start = new Date(suspendFrom);
    const end = new Date(suspendUntil);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      alert('정지 기간 날짜가 올바르지 않습니다.');
      return;
    }
    if (start > end) {
      alert('정지 시작일은 종료일보다 이전이어야 합니다.');
      return;
    }
    const fromIso = new Date(suspendFrom).toISOString();
    const untilIso = new Date(suspendUntil).toISOString();
    const updated: UserRegistrationData = {
      ...user,
      status: 'Hold',
      rejectReason: suspendReason.trim(),
      suspendFrom: fromIso,
      suspendUntil: untilIso,
    };
    onSave(updated);
    const body = `회원님의 계정이 관리자에 의해 정지되었습니다.\n\n■ 사유\n${suspendReason.trim()}\n\n■ 정지 기간\n${formatKoreanDateLabel(fromIso)} ~ ${formatKoreanDateLabel(untilIso)}\n\n문의는 고객센터로 연락해 주세요.`;
    notifyMemberPush('계정 정지 안내', body);
    alert('정지 처리되었으며, 회원에게 푸시(브라우저 알림)로 안내를 발송했습니다.');
    onClose();
  };

  const handleUnsuspend = () => {
    const updated: UserRegistrationData = {
      ...user,
      status: 'Active',
      rejectReason: undefined,
      suspendFrom: undefined,
      suspendUntil: undefined,
    };
    onSave(updated);
    notifyMemberPush('계정 정지 해제', '회원님의 계정 정지가 해제되었습니다. 서비스를 다시 이용하실 수 있습니다.');
    alert('정지가 해제되었습니다. 안내 푸시를 발송했습니다.');
    onClose();
  };

  const handleForceWithdraw = async () => {
    const reason = withdrawReason.trim();
    if (!reason) {
      await adminAlert('강제 탈퇴 사유를 입력해 주세요.', 'error');
      return;
    }
    if (!withdrawAt.trim()) {
      await adminAlert('강제 탈퇴 날짜를 선택해 주세요.', 'error');
      return;
    }
    const at = new Date(withdrawAt);
    if (Number.isNaN(at.getTime())) {
      await adminAlert('탈퇴 날짜가 올바르지 않습니다.', 'error');
      return;
    }
    if (
      !(await adminConfirm(
        `${user.name || '회원'}님을 강제 탈퇴 처리하시겠습니까?\n\n■ 사유\n${reason}\n■ 탈퇴 날짜\n${formatKoreanDateLabel(at.toISOString())}\n\n탈퇴 후에는 로그인 및 서비스 이용이 불가능합니다.`,
      ))
    ) {
      return;
    }
    const atIso = at.toISOString();
    const updated: UserRegistrationData = {
      ...user,
      status: 'Withdrawn',
      rejectReason: reason,
      withdrawnAt: atIso,
      withdrawReason: reason,
    } as UserRegistrationData & { withdrawnAt?: string; withdrawReason?: string };
    try {
      if (onForceWithdraw) {
        await Promise.resolve(onForceWithdraw(user, reason, atIso));
      } else {
        await Promise.resolve(onSave(updated));
      }
    } catch {
      return;
    }
    notifyMemberPush(
      '계정 강제탈퇴 안내',
      `회원님의 계정이 관리자에 의해 강제 탈퇴 처리되었습니다.\n\n■ 사유\n${reason}\n\n■ 탈퇴 일자\n${formatKoreanDateLabel(atIso)}\n\n이의가 있는 경우 고객센터로 문의해 주세요.`,
    );
    alert('강제 탈퇴 처리되었습니다. 회원에게 푸시(브라우저 알림)로 안내를 발송했습니다.');
    onClose();
  };

  const directoryIntro = (
    <p className="mb-5 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3 text-[11px] leading-relaxed text-white/55">
      모바일 앱 <span className="font-semibold text-cyan-200/95">회원가입</span> 화면과{' '}
      <span className="font-semibold text-violet-200/90">신규가입 심사 상세</span>와 동일한 순서·항목·카드로 표시됩니다. (
      {isWorker ? '개인회원' : '기업회원'})
    </p>
  );

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-md animate-[fadeIn_0.3s_ease-out] p-4"
      onClick={onClose}
    >
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[10000] flex cursor-zoom-out items-center justify-center bg-black/95 p-8"
          onClick={() => setZoomedImage(null)}
        >
          <img
            src={zoomedImage}
            alt=""
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-[zoomIn_0.3s_ease-out]"
          />
          <button
            type="button"
            className="absolute right-8 top-8 text-white/50 hover:text-white"
            aria-label="닫기"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedImage(null);
            }}
          >
            <X size={32} />
          </button>
        </div>
      )}

      <div
        className={`relative flex h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border ${borderAccent} bg-slate-900 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <MemberDetailReadOnlyHeader
          user={displayUser}
          onClose={onClose}
          actions={
            editing ? (
              <>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/80 hover:bg-white/10 disabled:opacity-50"
                >
                  취소
                </button>
                <button
                  type="button"
                  data-skip-global-save-toast="true"
                  onClick={() => void handleSaveAll()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-600/85 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Save size={14} />
                  {saving ? '저장 중…' : '저장'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-500"
                >
                  <Pencil size={14} />
                  수정
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteMember()}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  {deleting ? '삭제 중…' : '삭제'}
                </button>
              </>
            )
          }
        />

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {editing ? (
            <MemberRegistrationAdminDetail
              draft={draft}
              patch={patch}
              patchImage={patchImage}
              patchBusiness={patchBusiness}
              geoLatStr={geoLatStr}
              geoLngStr={geoLngStr}
              setGeoLatStr={setGeoLatStr}
              setGeoLngStr={setGeoLngStr}
              onAddressSearch={() => void handleAddressSearch()}
            />
          ) : (
            <MemberSignupReadOnlyDetail
              user={user}
              setZoomedImage={setZoomedImage}
              intro={directoryIntro}
              imageEdit={{
                images: imageDraft,
                onPatchImage: patchImageDraft,
                onSave: handleSaveImages,
                saving: imageSaving,
              }}
            />
          )}

          {!editing ? <MemberErrandListPreview user={user} /> : null}

          {!editing ? (
          <>
          <div className={`mt-6 rounded-2xl border ${isWorker ? 'border-cyan-500/30 bg-cyan-950/15' : 'border-violet-500/30 bg-violet-950/15'} p-4`}>
            <h4 className={`mb-2 flex items-center gap-2 text-sm font-bold ${isWorker ? 'text-cyan-200' : 'text-violet-200'}`}>
              <Hash size={16} /> {isWorker ? '개인회원번호' : '기업회원번호'} 발급 · 수정
            </h4>
            <p className="mb-3 text-[11px] leading-relaxed text-white/45">
              빈 칸으로 저장하면 서버가 자동 발번합니다 ({memberNoPrefix}{isWorker ? '8자리' : '10자리'} 형식).
              모바일 「내정보」·{ERRAND_CATEGORY_CANONICAL} 목록의 작성자 회원번호가 즉시 이 값으로 표시됩니다.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <input
                type="text"
                value={memberNoDraft}
                onChange={(e) => setMemberNoDraft(e.target.value)}
                placeholder={memberNoPlaceholder}
                className="min-w-[14rem] flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-sm tracking-wider text-white outline-none"
              />
              <button
                type="button"
                data-skip-global-save-toast="true"
                onClick={handleSaveMemberNo}
                disabled={memberNoSaving}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow ${isWorker ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-violet-600 hover:bg-violet-500'} disabled:opacity-50`}
              >
                <Save size={14} /> {memberNoSaving ? '저장 중…' : '회원번호 저장'}
              </button>
            </div>
            {user.memberNo ? (
              <p className="mt-2 text-[11px] text-white/40">
                현재 저장값: <span className="font-mono text-white/70">{user.memberNo}</span>
              </p>
            ) : (
              <p className="mt-2 text-[11px] text-amber-300/80">현재 미발급 상태입니다.</p>
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-rose-500/20 bg-rose-950/20 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-rose-200">
              <Ban size={16} /> 계정 정지
            </h4>
            {user.status === 'Hold' ? (
              <div className="space-y-3 text-sm text-white/70">
                <p>
                  현재 <span className="font-bold text-rose-300">정지</span> 상태입니다.
                </p>
                {user.rejectReason && (
                  <p className="rounded-lg bg-black/30 p-2 text-xs">사유: {user.rejectReason}</p>
                )}
                {(user.suspendFrom || user.suspendUntil) && (
                  <p className="text-xs text-white/50">
                    정지 기간:{' '}
                    {user.suspendFrom ? formatKoreanDateLabel(user.suspendFrom) : '미입력'} ~{' '}
                    {user.suspendUntil ? formatKoreanDateLabel(user.suspendUntil) : '미입력'}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleUnsuspend}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Unlock size={14} /> 정지 해제 · 푸시 안내
                </button>
              </div>
            ) : (
              <>
                <p className="mb-3 text-[11px] text-white/45">
                  정지 시 사유·기간이 회원에게 🚀 로켓 푸시(브라우저 알림)로 전달됩니다.
                </p>
                <textarea
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="정지 사유를 입력하세요"
                  rows={2}
                  className="mb-2 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
                />
                <div className="mb-3 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block text-[10px] text-white/40">정지 시작일</label>
                    <input
                      type="date"
                      value={suspendFrom}
                      onChange={(e) => setSuspendFrom(e.target.value)}
                      className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-white/40">정지 종료일</label>
                    <input
                      type="date"
                      value={suspendUntil}
                      onChange={(e) => setSuspendUntil(e.target.value)}
                      className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSuspend}
                    className="rounded-xl border border-rose-500/40 bg-rose-600/80 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    정지 처리 · 푸시 발송
                  </button>
                </div>
              </>
            )}
          </div>

          {/* ─────────────── 계정 탈퇴 ─────────────── */}
          <div className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-950/15 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-200">
              <UserMinus size={16} /> 계정 탈퇴
            </h4>
            <h5 className="mb-2 text-[12px] font-bold text-amber-100/95">계정 강제 탈퇴</h5>
            {user.status === 'Withdrawn' ? (
              <div className="space-y-2 text-[13px] text-white/75">
                <p>
                  현재 <span className="font-bold text-amber-300">강제 탈퇴</span> 상태입니다.
                </p>
                {(user as { withdrawReason?: string }).withdrawReason && (
                  <p className="rounded-lg bg-black/30 p-2 text-[12px]">
                    사유: {(user as { withdrawReason?: string }).withdrawReason}
                  </p>
                )}
                {(user as { withdrawnAt?: string }).withdrawnAt && (
                  <p className="text-[12px] text-white/55">
                    탈퇴 일자: {formatKoreanDateLabel((user as { withdrawnAt?: string }).withdrawnAt!)}
                  </p>
                )}
                {(onDeleteMember || onDeleteWithdrawn) ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteMember()}
                    className="mt-3 w-full rounded-xl border border-red-500/45 bg-red-600/25 px-4 py-2.5 text-xs font-bold text-red-100 hover:bg-red-600/40"
                  >
                    서버에서 영구 삭제
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <p className="mb-3 text-[11px] leading-relaxed text-white/55">
                  강제 탈퇴 시 사유와 탈퇴 일자가 회원에게 🚀 로켓 푸시(브라우저 알림)로 전달됩니다. 탈퇴 후에는 로그인 및 서비스 이용이 불가능합니다.
                </p>
                <textarea
                  value={withdrawReason}
                  onChange={(e) => setWithdrawReason(e.target.value)}
                  placeholder="강제 탈퇴 사유를 입력하세요"
                  rows={2}
                  className="mb-2 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/45"
                />
                <div className="mb-3 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block text-[10px] text-white/40">강제 탈퇴 날짜</label>
                    <input
                      type="date"
                      value={withdrawAt}
                      onChange={(e) => setWithdrawAt(e.target.value)}
                      className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/45"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleForceWithdraw}
                    className="rounded-xl border border-amber-500/45 bg-gradient-to-r from-amber-600/85 to-rose-600/80 px-4 py-2 text-xs font-bold text-white hover:from-amber-500 hover:to-rose-500"
                  >
                    강제 탈퇴 · 푸시 발송
                  </button>
                </div>
              </>
            )}
          </div>
          </>
          ) : null}
        </div>

        <div className="flex shrink-0 justify-end border-t border-white/10 bg-slate-900/90 px-4 py-4 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-white/15 bg-white/10 px-8 text-sm font-bold text-white hover:bg-white/15"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export default AllMemberDetailModal;
