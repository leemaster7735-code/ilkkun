import React from 'react';
import { User } from 'lucide-react';
import { resolveBackendMediaUrl } from '../../../services/api/mediaUrl';
import type { MatchChatCounterpartProfile } from '../constants/matchChatTypes';

type Props = {
  /** 등록자 — 좌측 */
  registrant: MatchChatCounterpartProfile;
  /** 신청자 — 우측 */
  applicant: MatchChatCounterpartProfile;
  className?: string;
};

function KakaoProfileCell({
  profile,
  align,
  roleLabel,
}: {
  profile: MatchChatCounterpartProfile;
  align: 'left' | 'right';
  roleLabel: string;
}) {
  const portrait = resolveBackendMediaUrl(String(profile.imageUrl || '').trim());
  return (
    <div
      className={`flex min-w-0 flex-1 items-center gap-2.5 ${
        align === 'right' ? 'flex-row-reverse text-right' : 'flex-row text-left'
      }`}
    >
      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-amber-400/25 bg-[#1a2234] shadow-[0_2px_12px_rgba(0,0,0,0.35)] ring-1 ring-white/10">
        {portrait ? (
          <img src={portrait} alt="" className="ilk-sharp-media h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/30">
            <User size={20} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-amber-200/55">
          {roleLabel}
        </p>
        <p className="truncate text-[14px] font-bold leading-tight text-white/95">
          {profile.displayName}
        </p>
      </div>
    </div>
  );
}

/** 매칭 채팅 — 등록자(좌) / 신청자(우) 듀얼 프로필 */
const MatchChatDualProfileBar: React.FC<Props> = ({ registrant, applicant, className = '' }) => (
  <div
    className={`flex w-full items-center gap-3 border-b border-amber-500/15 bg-gradient-to-r from-[#2a1818] via-[#3c1e1e] to-[#2a1818] px-3 py-2.5 ${className}`}
  >
    <KakaoProfileCell profile={registrant} align="left" roleLabel="등록자" />
    <div className="flex shrink-0 flex-col items-center gap-1" aria-hidden>
      <div className="h-9 w-px bg-gradient-to-b from-transparent via-white/15 to-transparent" />
      <span className="text-[8px] font-black tracking-widest text-amber-300/40">MATCH</span>
    </div>
    <KakaoProfileCell profile={applicant} align="right" roleLabel="신청자" />
  </div>
);

export default MatchChatDualProfileBar;
