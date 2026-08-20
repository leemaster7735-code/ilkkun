/**
 * 구직 목록 UI — 상태·비즈니스는 `GujikContainer` 전담.
 */
import React from 'react';
import { Loader2, Plus } from 'lucide-react';
import type { GujikPostingRow } from '../../services/gujik/gujikTypes';
import { getItemId } from '../mobile/utils/itemHelpers';
import type { RecruitActiveMhCountIndex } from '../../services/gujik/gujikMatchHelpers';
import GujikListingCard from './GujikListingCard';
import DraggableFixedButton from '../mobile/common/DraggableFixedButton';
import { MOBILE_LISTING_LIST_STACK } from '../mobile/common/mobileListingCardShell';
import { menuScopedLocalKey } from '../../services/storage/menuScopedStorage';
import { unlockRecruitRegisterFabAudioForGesture } from '../../services/ui/playRegistrationSound';

export type GujikPageProps = {
  postings: GujikPostingRow[];
  isLoading: boolean;
  userName: string;
  canRegister: boolean;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onCardClick: (job: GujikPostingRow) => void;
  onFabClick: () => void;
  onOpenReviews?: (name: string) => void;
};

const GujikPage: React.FC<GujikPageProps> = ({
  postings,
  isLoading,
  userName,
  canRegister,
  listingPool,
  mhCountIndex,
  onCardClick,
  onFabClick,
  onOpenReviews,
}) => {
  return (
    <div className="w-full min-w-0 max-w-full">
      {isLoading && postings.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20">
          <Loader2 size={24} className="animate-spin text-cyan-400" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">
            불러오는 중
          </span>
        </div>
      ) : postings.length > 0 ? (
        <div className={MOBILE_LISTING_LIST_STACK}>
          {postings.map((item) => (
            <GujikListingCard
              key={String(getItemId(item))}
              item={item}
              userName={userName}
              listingPool={listingPool}
              mhCountIndex={mhCountIndex}
              onOpenReviews={onOpenReviews}
              onClick={() => onCardClick(item)}
            />
          ))}
        </div>
      ) : (
        <div className="pb-24 pt-3" aria-hidden />
      )}

      {canRegister && typeof window !== 'undefined' ? (
        <DraggableFixedButton
          storageKey={menuScopedLocalKey('구직', 'register_fab_gujik_v2')}
          fabWidth={56}
          fabHeight={56}
          defaultLeft={Math.min(window.innerWidth - 56 - 6, 16 + 56 + 10)}
          defaultBottom={72}
          zIndex={222}
          title="구직등록"
          ariaLabel="구직등록"
          className="pointer-events-auto flex items-center justify-center rounded-2xl border-2 border-blue-500 bg-gradient-to-br from-slate-950 via-slate-900 to-black text-blue-50 shadow-xl"
          onGestureStart={unlockRecruitRegisterFabAudioForGesture}
          onClick={onFabClick}
        >
          <Plus size={26} strokeWidth={2.25} />
        </DraggableFixedButton>
      ) : null}
    </div>
  );
};

export default GujikPage;
