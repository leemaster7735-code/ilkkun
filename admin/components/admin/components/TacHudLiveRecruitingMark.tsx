import React from 'react';
import { Cog } from 'lucide-react';

/** 황금 윤곽 톱니바퀴(회전) + 중앙 Live(빨간색) */
const TacHudLiveRecruitingMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`tac-hud-live-gear-wrap inline-flex items-center ${className}`.trim()}>
    <span className="tac-hud-live-gear" aria-hidden>
      <Cog className="tac-hud-live-gear__cog" strokeWidth={2} />
      <span className="tac-hud-live-gear__live">Live</span>
    </span>
  </span>
);

export default TacHudLiveRecruitingMark;
