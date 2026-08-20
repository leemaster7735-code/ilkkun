/**
 * 부동산 진행 — 상호 리뷰·평점 알림창 (메뉴 격리).
 */
import React, { useMemo, useState } from 'react';
import { Star, X } from 'lucide-react';
import { MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS } from '../../constants/mobileContentLayout';

export type StoreMatchReviewCandidate = {
  matchHistoryId: string;
  displayName: string;
  subjectLoginId: string;
  subtitle?: string;
};

export type StoreMatchReviewModalProps = {
  open: boolean;
  title: string;
  kind: 'cancel' | 'progress' | 'final';
  subjectDisplayName?: string;
  /** 최종완료 — 진행 중 신청자 선택 */
  candidates?: StoreMatchReviewCandidate[];
  confirmLabel?: string;
  pending?: boolean;
  onClose: () => void;
  onConfirm: (value: {
    rating: number;
    comment: string;
    matchHistoryId?: string;
    subjectLoginId?: string;
    subjectDisplayName?: string;
  }) => void;
};

const StoreMatchReviewModal: React.FC<StoreMatchReviewModalProps> = ({
  open,
  title,
  kind,
  subjectDisplayName = '상대방',
  candidates,
  confirmLabel = '등록',
  pending = false,
  onClose,
  onConfirm,
}) => {
  const pickMode = Array.isArray(candidates) && candidates.length > 0;
  const [selectedId, setSelectedId] = useState(candidates?.[0]?.matchHistoryId || '');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const selected = useMemo(() => {
    if (!pickMode) return null;
    return candidates!.find((c) => c.matchHistoryId === selectedId) || candidates![0] || null;
  }, [pickMode, candidates, selectedId]);

  if (!open) return null;

  const displayName = pickMode
    ? selected?.displayName || '상대방'
    : subjectDisplayName;

  const handleConfirm = () => {
    if (pickMode && !selected) return;
    onConfirm({
      rating,
      comment,
      matchHistoryId: selected?.matchHistoryId,
      subjectLoginId: selected?.subjectLoginId,
      subjectDisplayName: displayName,
    });
  };

  return (
    <div className="fixed inset-0 z-[260] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
      <div className={`${MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS} max-h-[88dvh]`}>
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-bold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="rounded-lg p-1 text-white/70 hover:bg-white/10"
            aria-label="닫기"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {pickMode ? (
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-amber-200/90">진행 중인 상대 선택</p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {candidates!.map((c) => {
                  const active = c.matchHistoryId === (selected?.matchHistoryId || selectedId);
                  return (
                    <button
                      key={c.matchHistoryId}
                      type="button"
                      onClick={() => setSelectedId(c.matchHistoryId)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-violet-400/50 bg-violet-950/40'
                          : 'border-white/10 bg-black/30 hover:border-white/20'
                      }`}
                    >
                      <p className="text-[12px] font-bold text-white/90">{c.displayName}</p>
                      {c.subtitle ? (
                        <p className="mt-0.5 text-[10px] text-white/45">{c.subtitle}</p>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3">
            <p className="text-[11px] font-bold text-cyan-100">
              {displayName}님 리뷰 · 평점
              {kind === 'cancel' ? ' (진행취소)' : kind === 'final' ? ' (최종완료)' : ' (진행완료)'}
            </p>
            <div className="mt-2 flex items-center gap-1">
              {Array.from({ length: 5 }, (_, i) => {
                const val = i + 1;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRating(val)}
                    className="p-0.5"
                    aria-label={`${val}점`}
                    disabled={pending}
                  >
                    <Star
                      size={22}
                      className={val <= rating ? 'fill-amber-300 text-amber-300' : 'text-white/25'}
                    />
                  </button>
                );
              })}
              <span className="ml-1 text-xs font-bold text-white/80">{rating}점</span>
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="후기를 남겨 주세요 (선택)"
              rows={3}
              disabled={pending}
              className="mt-2 w-full resize-none rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-white/35"
            />
          </div>
        </div>

        <div className="flex gap-2 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white/80"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={pending || (pickMode && !selected)}
            className="flex-1 rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
          >
            {pending ? '처리 중…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default StoreMatchReviewModal;
