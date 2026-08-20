import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import {
  PAGE_NOTICE_PAGE_KEYS,
  type PageNoticeItem,
  type PageNoticePageKey,
  getPageNoticesMerged,
  setAllPageNotices,
  clearStoredPageNotices,
  defaultPageNotices,
} from '../../../services/pageNotices/pageNoticeStore';
import { fetchMobilePageNoticesMap, saveMobilePageNoticesMapFull } from '../../../services/pageNotices/pageNoticesApi';
import { AdminGrade } from '../../../types';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import AdminToast from '../common/AdminToast';
import { sanitizeAdminUserVisibleMessage } from '../../../utils/sanitizeAdminUserMessage';
import { adminConfirm } from '../../../utils/adminDialog';

type PageNoticeAdminPanelProps = { adminGrade?: AdminGrade };

const NOTICE_LEFT_COLUMN_KEYS = PAGE_NOTICE_PAGE_KEYS.slice(0, Math.ceil(PAGE_NOTICE_PAGE_KEYS.length / 2));
const NOTICE_RIGHT_COLUMN_KEYS = PAGE_NOTICE_PAGE_KEYS.slice(Math.ceil(PAGE_NOTICE_PAGE_KEYS.length / 2));

function NoticePageSection({
  pageKey,
  rows,
  isFetching,
  canEditOrRegister,
  canDeleteNoticeItem,
  onAdd,
  onRemove,
  onUpdate,
}: {
  pageKey: PageNoticePageKey;
  rows: PageNoticeItem[];
  isFetching: boolean;
  canEditOrRegister: boolean;
  canDeleteNoticeItem: boolean;
  onAdd: (pageKey: PageNoticePageKey) => void;
  onRemove: (pageKey: PageNoticePageKey, index: number) => void;
  onUpdate: (pageKey: PageNoticePageKey, index: number, patch: Partial<PageNoticeItem>) => void;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/5 pb-3">
        <h4 className="text-sm font-bold text-cyan-200">{pageKey}</h4>
        <button
          type="button"
          onClick={() => onAdd(pageKey)}
          disabled={isFetching || !canEditOrRegister}
          className="flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
        >
          <Plus size={12} /> 항목 추가
        </button>
      </div>
      <div className="space-y-4">
        {rows.length === 0 ? (
          <p className="text-center text-xs text-white/35">
            등록된 공지가 없습니다. 항목 추가 또는 샘플 초기화를 사용하세요.
          </p>
        ) : (
          rows.map((row, idx) => (
            <div key={row.id} className="space-y-2 rounded-xl border border-white/5 bg-black/20 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-white/35">공지 {idx + 1}</span>
                {canDeleteNoticeItem ? (
                  <button
                    type="button"
                    onClick={() => onRemove(pageKey, idx)}
                    className="rounded-lg p-1.5 text-rose-400/80 hover:bg-rose-500/10"
                    title="삭제"
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </div>
              <input
                type="text"
                value={row.title}
                onChange={(e) => onUpdate(pageKey, idx, { title: e.target.value })}
                readOnly={!canEditOrRegister}
                placeholder="제목"
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/40 read-only:opacity-60"
              />
              <textarea
                value={row.body}
                onChange={(e) => onUpdate(pageKey, idx, { body: e.target.value })}
                readOnly={!canEditOrRegister}
                placeholder="내용 (선택)"
                rows={3}
                className="w-full resize-none rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white/90 outline-none focus:border-cyan-500/40 read-only:opacity-60"
              />
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default function PageNoticeAdminPanel({ adminGrade = AdminGrade.A }: PageNoticeAdminPanelProps) {
  const canDeleteNoticeItem = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);
  const canEditOrRegister = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);

  const [draft, setDraft] = useState<Record<PageNoticePageKey, PageNoticeItem[]>>(() => ({
    ...getPageNoticesMerged(),
  }));
  const [isFetching, setIsFetching] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; variant: 'success' | 'error'; message: string }>({
    open: false,
    variant: 'success',
    message: '',
  });

  const showToast = (variant: 'success' | 'error', message: string) => {
    setToast({ open: true, variant, message });
  };

  const reload = useCallback(async () => {
    setIsFetching(true);
    const remote = await fetchMobilePageNoticesMap();
    if (remote) {
      setFetchFailed(false);
      setDraft(remote);
    } else {
      setFetchFailed(true);
      setDraft({ ...getPageNoticesMerged() });
    }
    setIsFetching(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateItem = (pageKey: PageNoticePageKey, index: number, patch: Partial<PageNoticeItem>) => {
    if (!canEditOrRegister) return;
    setDraft((prev) => {
      const row = [...(prev[pageKey] || [])];
      const cur = row[index];
      if (!cur) return prev;
      row[index] = { ...cur, ...patch };
      return { ...prev, [pageKey]: row };
    });
  };

  const addItem = (pageKey: PageNoticePageKey) => {
    if (!canEditOrRegister) {
      showToast('error', '현재 등급에서는 등록할 수 없습니다.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [pageKey]: [...(prev[pageKey] || []), { id: `new_${Date.now()}`, title: '', body: '' }],
    }));
  };

  const removeItem = async (pageKey: PageNoticePageKey, index: number) => {
    if (!canDeleteNoticeItem) {
      showToast('error', '현재 등급에서는 삭제할 수 없습니다.');
      return;
    }
    if (!(await adminConfirm('이 공지를 삭제할까요?'))) return;
    setDraft((prev) => {
      const row = [...(prev[pageKey] || [])];
      row.splice(index, 1);
      return { ...prev, [pageKey]: row };
    });
  };

  const handleSave = async () => {
    if (!canEditOrRegister) {
      showToast('error', '현재 등급에서는 저장할 수 없습니다.');
      return;
    }
    setIsSaving(true);
    try {
      const r = await saveMobilePageNoticesMapFull(draft);
      if (r.ok) {
        if (r.merged) {
          setDraft(r.merged);
          setAllPageNotices(r.merged);
        } else {
          const remote = await fetchMobilePageNoticesMap();
          if (remote) {
            setDraft(remote);
            setAllPageNotices(remote);
          } else {
            setAllPageNotices(draft);
          }
        }
        showToast('success', '변경된 내용이 저장 되었습니다');
      } else {
        const detail = r.ok === false ? sanitizeAdminUserVisibleMessage(r.message) : '';
        showToast(
          'error',
          detail ? `저장에 실패했습니다.\n${detail}` : '저장에 실패했습니다.',
        );
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      showToast('error', sanitizeAdminUserVisibleMessage(raw));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetSamples = async () => {
    if (!canEditOrRegister) {
      showToast('error', '현재 등급에서는 초기화할 수 없습니다.');
      return;
    }
    if (
      !(await adminConfirm(
        '저장된 커스텀 공지를 지우고 샘플 문구(페이지당 2건)로 되돌릴까요?\n(서버에는 반영되지 않습니다. 필요하면 [전체 저장]을 누르세요.)',
      ))
    )
      return;
    clearStoredPageNotices();
    setDraft({ ...defaultPageNotices() });
  };

  return (
    <div className="animate-[fadeIn_0.5s_ease-out] space-y-8 pb-32">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="flex items-center gap-3 text-2xl font-bold text-white">
            <Bell size={28} className="text-amber-300" /> 공지
          </h3>
          <p className="mt-1 text-sm text-white/40">
            모바일 각 메뉴 상단에만 표시됩니다. 전체 저장 시 서버에 반영되면 앱과 동일한 공지가 됩니다.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void reload()}
              disabled={isFetching}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-bold text-white/80 hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} /> 서버에서 다시 불러오기
            </button>
            {fetchFailed && !isFetching ? (
              <p className="max-w-2xl rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-100">
                서버에서 불러오지 못해 이 기기에 저장된 내용을 표시 중입니다. 연결·설정을 확인한 뒤 다시 불러오기를 눌러 주세요.
              </p>
            ) : null}
            {isFetching ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-200/90">
                <Loader2 size={16} className="animate-spin shrink-0" />
                불러오는 중…
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleResetSamples}
            disabled={isFetching || !canEditOrRegister}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70 transition-colors hover:border-amber-500/30 hover:text-amber-200 disabled:opacity-50"
          >
            <RefreshCw size={14} /> 샘플로 초기화
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isFetching || isSaving || !canEditOrRegister}
            className="flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 transition-colors hover:bg-cyan-500 disabled:opacity-50"
          >
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} 전체 저장
          </button>
        </div>
      </div>

      <div className="grid min-h-0 grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
        <div className="flex min-h-0 flex-col gap-4 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:overscroll-y-contain xl:pr-1 xl:touch-pan-y xl:[-webkit-overflow-scrolling:touch] xl:[scrollbar-width:thin] xl:[scrollbar-color:rgba(34,211,238,0.35)_transparent]">
          {NOTICE_LEFT_COLUMN_KEYS.map((pageKey) => (
            <NoticePageSection
              key={pageKey}
              pageKey={pageKey}
              rows={draft[pageKey] || []}
              isFetching={isFetching}
              canEditOrRegister={canEditOrRegister}
              canDeleteNoticeItem={canDeleteNoticeItem}
              onAdd={addItem}
              onRemove={(pk, idx) => void removeItem(pk, idx)}
              onUpdate={updateItem}
            />
          ))}
        </div>
        <div className="flex min-h-0 flex-col gap-4 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:overscroll-y-contain xl:pr-1 xl:touch-pan-y xl:[-webkit-overflow-scrolling:touch] xl:[scrollbar-width:thin] xl:[scrollbar-color:rgba(34,211,238,0.35)_transparent]">
          {NOTICE_RIGHT_COLUMN_KEYS.map((pageKey) => (
            <NoticePageSection
              key={pageKey}
              pageKey={pageKey}
              rows={draft[pageKey] || []}
              isFetching={isFetching}
              canEditOrRegister={canEditOrRegister}
              canDeleteNoticeItem={canDeleteNoticeItem}
              onAdd={addItem}
              onRemove={(pk, idx) => void removeItem(pk, idx)}
              onUpdate={updateItem}
            />
          ))}
        </div>
      </div>

      <AdminToast
        open={toast.open}
        variant={toast.variant}
        message={toast.message}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        autoHideMs={toast.variant === 'error' ? 0 : 3200}
      />
    </div>
  );
}
