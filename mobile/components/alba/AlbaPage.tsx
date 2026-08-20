/**
 * 아르바이트 목록 UI — 상태·비즈니스는 `AlbaContainer` 전담.
 */
import React from 'react';
import { Loader2, Plus } from 'lucide-react';
import type { AlbaPostingRow } from '../../services/alba/albaTypes';
import { getItemId } from '../mobile/utils/itemHelpers';
import type { RecruitActiveMhCountIndex } from '../../services/alba/albaMatchHelpers';
import AlbaListingCard from './AlbaListingCard';
import DraggableFixedButton from '../mobile/common/DraggableFixedButton';
import { MOBILE_LISTING_LIST_STACK } from '../mobile/common/mobileListingCardShell';
import { menuScopedLocalKey } from '../../services/storage/menuScopedStorage';
import { unlockRecruitRegisterFabAudioForGesture } from '../../services/ui/playRegistrationSound';

export type AlbaPageProps = {
  postings: AlbaPostingRow[];
  isLoading: boolean;
  userName: string;
  canRegister: boolean;
  registerFabLabel?: string;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onCardClick: (job: AlbaPostingRow) => void;
  onFabClick: () => void;
  onOpenReviews?: (name: string) => void;
};

const AlbaPage: React.FC<AlbaPageProps> = ({
  postings,
  isLoading,
  userName,
  canRegister,
  registerFabLabel = '아르바이트 등록',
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
            <AlbaListingCard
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
          storageKey={menuScopedLocalKey('아르바이트', 'register_fab_alba_v2')}
          fabWidth={56}
          fabHeight={56}
          defaultLeft={Math.min(window.innerWidth - 56 - 6, 16 + 56 + 10)}
          defaultBottom={72}
          zIndex={222}
          title={registerFabLabel}
          ariaLabel={registerFabLabel}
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

export default AlbaPage;
