import React, { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import {
  getDailyMatchReview,
  saveDailyMatchReview,
  type DailyMatchReviewRecord,
} from '../../../services/daily/dailyMatchReviewStore';
import { isDailyMatchReviewWindowOpen, GUJIK_MATCH_REVIEW_WINDOW_DAYS } from '../../../services/daily/dailyMatchAppointment';

export type DailyMatchReviewPanelProps = {
  matchRow: Record<string, unknown>;
  viewerRole: 'owner' | 'applicant';
  viewerLoginId: string;
  subjectLoginId: string;
  subjectDisplayName: string;
};

const DailyMatchReviewPanel: React.FC<DailyMatchReviewPanelProps> = ({
  matchRow,
  viewerRole,
  viewerLoginId,
  subjectLoginId,
  subjectDisplayName,
}) => {
  const mhId = String(matchRow.id || '').trim();
  const canWrite = isDailyMatchReviewWindowOpen(matchRow);
  const existing = useMemo(
    () => getDailyMatchReview(mhId, viewerLoginId, viewerRole),
    [mhId, viewerLoginId, viewerRole, matchRow],
  );
  const [rating, setRating] = useState(existing?.rating ?? 5);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [saved, setSaved] = useState<DailyMatchReviewRecord | null>(existing);

  if (!canWrite && !saved) return null;

  const handleSave = () => {
    const rec = saveDailyMatchReview({
      matchHistoryId: mhId,
      reviewerLoginId: viewerLoginId,
      reviewerRole: viewerRole,
      subjectLoginId,
      subjectDisplayName,
      rating,
      comment,
    });
    setSaved(rec);
  };

  if (saved && !canWrite) {
    return (
      <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-3">
        <p className="text-[11px] font-bold text-amber-100/90">내가 남긴 리뷰</p>
        <div className="mt-1 flex items-center gap-1">
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              size={14}
              className={i < saved.rating ? 'fill-amber-300 text-amber-300' : 'text-white/20'}
            />
          ))}
          <span className="ml-1 text-xs font-bold text-white/80">{saved.rating}점</span>
        </div>
        {saved.comment ? <p className="mt-2 text-xs text-white/70">{saved.comment}</p> : null}
      </div>
    );
  }

  if (!canWrite) return null;

  return (
    <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-3">
      <p className="text-[11px] font-bold text-cyan-100">
        {subjectDisplayName}님 리뷰 · 평점 ({GUJIK_MATCH_REVIEW_WINDOW_DAYS}일 이내)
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
            >
              <Star
                size={22}
                className={val <= rating ? 'fill-amber-300 text-amber-300' : 'text-white/25'}
              />
            </button>
          );
        })}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="후기를 남겨 주세요 (선택)"
        rows={3}
        className="mt-2 w-full resize-none rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-white/35"
      />
      <button
        type="button"
        onClick={handleSave}
        className="mt-2 h-9 w-full rounded-lg border border-cyan-500/40 bg-cyan-600 text-xs font-bold text-white active:scale-[0.98]"
      >
        {saved ? '리뷰 수정' : '리뷰 등록'}
      </button>
    </div>
  );
};

export default DailyMatchReviewPanel;
