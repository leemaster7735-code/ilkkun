import React, { memo, useCallback, useContext } from 'react';
import { HorizontalScrollGestureContext } from './HorizontalDragScroll';

export type MatchHistoryMenuFilterChipProps = {
  id: string;
  label: string;
  active: boolean;
  onSelect: (id: string) => void;
};

function MatchHistoryMenuFilterChipInner({
  id,
  label,
  active,
  onSelect,
}: MatchHistoryMenuFilterChipProps) {
  const gesture = useContext(HorizontalScrollGestureContext);

  const handleClick = useCallback(() => {
    if (gesture?.wasRecentScroll()) return;
    onSelect(id);
  }, [gesture, id, onSelect]);

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition-colors ${
        active
          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.2)]'
          : 'border-white/10 bg-slate-900 text-white/50 hover:border-white/20'
      }`}
    >
      {label}
    </button>
  );
}

const MatchHistoryMenuFilterChip = memo(MatchHistoryMenuFilterChipInner);
MatchHistoryMenuFilterChip.displayName = 'MatchHistoryMenuFilterChip';

export default MatchHistoryMenuFilterChip;
