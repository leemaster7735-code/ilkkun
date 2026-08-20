import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Star, Edit, Trash2, Save, Lock, Ban } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import { adminConfirm, adminAlert } from '../../../utils/adminDialog';
import type { AdminGrade } from '../../../types';

export function HeaderRatingPill({ label, value }: { label: string; value: number }) {
  const v = Math.max(0, Math.min(5, value));
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/25 bg-white/[0.14] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
      <span className="lmd-rating-pill-title whitespace-nowrap font-bold">{label}</span>
      <div className="flex items-center gap-1.5">
        <Star size={16} className="shrink-0 fill-amber-400 text-amber-400" strokeWidth={0} />
        <span className="lmd-rating-pill-value font-bold tabular-nums text-amber-50">{v.toFixed(1)}</span>
      </div>
    </div>
  );
}

export type LiveMatchDetailColumnProps = {
  accentClass: string;
  gradientClass: string;
  label: string;
  description: string;
  ratingPill?: React.ReactNode;
  intro?: React.ReactNode;
  children: React.ReactNode;
};

export function LiveMatchDetailColumn({
  accentClass,
  gradientClass,
  label,
  description,
  ratingPill,
  intro,
  children,
}: LiveMatchDetailColumnProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-white/10 lg:w-1/2 lg:border-b-0 lg:border-r lg:border-white/10 last:lg:border-r-0">
      <div className={`live-match-detail-modal__col-head shrink-0 border-b px-4 py-3 sm:px-5 ${gradientClass}`}>
        <p className={`lmd-col-label font-bold uppercase tracking-wider ${accentClass}`}>{label}</p>
        <p className="lmd-col-desc font-medium text-white/80">{description}</p>
        {ratingPill ? <div className="mt-2 flex flex-wrap gap-2">{ratingPill}</div> : null}
      </div>
      <div className="live-match-detail-modal__col-scroll custom-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-3">
        {intro}
        {children}
      </div>
    </div>
  );
}

export function LiveMatchDetailIntro({ children }: { children: React.ReactNode }) {
  return (
    <div className="live-match-detail-modal__intro mb-3 rounded-xl border px-4 py-3 leading-relaxed">{children}</div>
  );
}

export type LiveMatchDetailShellProps = {
  titleId: string;
  title: string;
  subtitle: string;
  metaLine?: string | null;
  icon: LucideIcon;
  iconClassName?: string;
  onClose: () => void;
  children: React.ReactNode;
  adminGrade?: AdminGrade | null;
  recordId?: string;
  onDelete?: (id: string) => void | Promise<void>;
  onCancelMatch?: (id: string) => void | Promise<void>;
  canCancelMatch?: boolean;
  canPerformCancelMatch?: boolean;
  onSave?: (id: string, patch: Record<string, unknown>) => void | Promise<void>;
  editFields?: { label: string; key: string; value: string }[];
  /** 제어 모드 — 사진 등 본문 편집과 동기화 */
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** 수정 모드 상단 안내 문구 */
  editHint?: string;
};

export function LiveMatchDetailShell({
  titleId,
  title,
  subtitle,
  metaLine,
  icon: Icon,
  iconClassName = 'border-violet-400/30 bg-violet-500/15 text-violet-100',
  onClose,
  children,
  adminGrade = null,
  recordId,
  onDelete,
  onCancelMatch,
  canCancelMatch = false,
  canPerformCancelMatch = false,
  onSave,
  editFields = [],
  isEditing: isEditingProp,
  onEditingChange,
  editHint,
}: LiveMatchDetailShellProps) {
  const canEdit = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);
  const canDelete = hasAdminPermission(adminGrade ?? null, AdminAction.DELETE);
  const [isEditingInternal, setIsEditingInternal] = useState(false);
  const isControlled = typeof isEditingProp === 'boolean';
  const isEditing = isControlled ? Boolean(isEditingProp) : isEditingInternal;
  const setIsEditing = (v: boolean) => {
    if (!isControlled) setIsEditingInternal(v);
    onEditingChange?.(v);
  };
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const startEdit = () => {
    const next: Record<string, string> = {};
    for (const f of editFields) next[f.key] = f.value;
    setDraft(next);
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!recordId || !onSave) return;
    setBusy(true);
    try {
      const patch: Record<string, unknown> = {};
      for (const f of editFields) {
        const v = String(draft[f.key] ?? '').trim();
        patch[f.key] = v;
        if (f.key === 'name') patch.title = v;
        if (f.key === 'errandTitle') {
          patch.title = v;
          patch.errandTitle = v;
        }
      }
      await Promise.resolve(onSave(recordId, patch));
      setIsEditing(false);
      await adminAlert('저장 되었습니다', 'success');
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '저장에 실패했습니다.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!recordId || !onDelete) return;
    if (!(await adminConfirm('정말 삭제 하시겠습니까?'))) return;
    setBusy(true);
    try {
      await Promise.resolve(onDelete(recordId));
      onClose();
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '삭제에 실패했습니다.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelMatch = async () => {
    if (!recordId || !onCancelMatch) return;
    if (!canPerformCancelMatch) {
      await adminAlert('매칭 진행 중인 건만 취소할 수 있습니다.', 'info');
      return;
    }
    if (!(await adminConfirm('매칭을 취소하고 원글을 구인중(대기중)으로 되돌리시겠습니까?'))) return;
    setBusy(true);
    try {
      await Promise.resolve(onCancelMatch(recordId));
      onClose();
      await adminAlert('매칭이 취소되었습니다. 원글이 다시 목록에 표시됩니다.', 'success');
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '매칭 취소에 실패했습니다.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="live-match-detail-modal live-match-detail-modal__backdrop fixed inset-0 z-[9998] flex items-center justify-center p-3 backdrop-blur-md animate-[fadeIn_0.25s_ease-out] sm:p-4"
      onClick={onClose}
    >
      <div
        className="live-match-detail-modal__shell flex w-full flex-col overflow-hidden rounded-3xl border"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="live-match-detail-modal__header flex shrink-0 items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-inner ${iconClassName}`}
            >
              <Icon size={24} />
            </div>
            <div className="min-w-0">
              <h2 id={titleId} className="lmd-title truncate font-bold tracking-tight text-white">
                {title}
              </h2>
              <p className="lmd-subtitle truncate text-white/60">{subtitle}</p>
              {metaLine ? <p className="lmd-meta mt-0.5 truncate text-white/45">{metaLine}</p> : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {!canEdit && !canDelete ? (
              <span className="mr-1 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-white/40">
                <Lock size={12} /> 읽기 전용
              </span>
            ) : null}
            {canEdit && onSave ? (
              isEditing ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setIsEditing(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white/80 hover:bg-white/10 disabled:opacity-50"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Save size={14} /> 저장
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={startEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Edit size={14} /> 수정
                </button>
              )
            ) : null}
            {canCancelMatch && onCancelMatch ? (
              <button
                type="button"
                disabled={busy || !canPerformCancelMatch}
                onClick={() => void handleCancelMatch()}
                title={canPerformCancelMatch ? '매칭 진행 건 취소' : '매칭 진행 중인 건만 취소 가능'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-50 hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Ban size={14} /> 매칭취소
              </button>
            ) : null}
            {canDelete && onDelete ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-50"
              >
                <Trash2 size={14} /> 삭제
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-xl border border-white/12 bg-white/10 p-2 text-white/70 transition hover:bg-white/15 hover:text-white"
              aria-label="닫기"
            >
              <X size={22} />
            </button>
          </div>
        </header>

        {isEditing ? (
          <div className="shrink-0 border-b border-white/10 bg-slate-700/40 px-4 py-3 sm:px-6">
            <p className="mb-2 text-xs font-bold text-amber-200/90">
              {editHint || '수정 모드 — 아래 사진·필드를 바꾼 뒤 저장하면 서버에 반영됩니다'}
            </p>
            {editFields.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {editFields.map((f) => (
                  <label key={f.key} className="block text-xs text-white/55">
                    <span className="mb-1 block font-semibold text-white/70">{f.label}</span>
                    <input
                      type="text"
                      value={draft[f.key] ?? ''}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full rounded-lg border border-white/15 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50"
                    />
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">{children}</div>

        <footer className="live-match-detail-modal__footer flex shrink-0 justify-end px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/12 bg-white/10 px-9 py-2.5 text-sm font-bold text-white/90 transition hover:bg-white/16"
          >
            닫기
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
