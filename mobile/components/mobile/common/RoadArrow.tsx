
import React from 'react';
import { ChevronsRight, ChevronsLeft } from 'lucide-react';

interface RoadArrowProps {
  active?: boolean;
  color?: 'cyan' | 'purple' | 'amber';
  /**
   *  - 'right' : ≫≫≫
   *  - 'left'  : ≪≪≪
   *  - 'both'  : ≪≪≪ ↔ ≫≫≫  (매칭중 양방향 표시)
   */
  direction?: 'right' | 'left' | 'both';
  variant?: 'default' | 'match';
  /** true면 부모 가로폭을 채우며 셰브론을 펼쳐 뱃지 직전까지 길게 보이게 함 */
  stretch?: boolean;
  /** true면 arrowFlash 순차 점등(레거시). 대기중·매칭중은 false — 화살표 정적 점등 */
  animated?: boolean;
}

const RoadArrow: React.FC<RoadArrowProps> = ({
  active = true,
  color = 'cyan',
  direction = 'right',
  variant = 'default',
  stretch = false,
  animated = false,
}) => {
    if (!active) return null;

    // stretch 시 개수를 늘려 뱃지 직전까지 궤적이 길어 보이게 함
    const count = stretch ? 8 : 5;
    
    let colorClass = '';
    let shadowClass = '';

    if (variant === 'match') {
        if (color === 'cyan') {
            colorClass = 'text-cyan-400';
            shadowClass = 'drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]';
        } else if (color === 'amber') {
            colorClass = 'text-amber-400';
            shadowClass = 'drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]';
        } else {
            colorClass = 'text-orange-500'; 
            shadowClass = 'drop-shadow-[0_0_5px_rgba(249,115,22,0.8)]';
        }
    } else {
        if (color === 'purple') {
            colorClass = 'text-purple-500';
            shadowClass = 'drop-shadow-[0_0_5px_rgba(168,85,247,0.8)]';
        } else if (color === 'amber') {
            colorClass = 'text-amber-500';
            shadowClass = 'drop-shadow-[0_0_5px_rgba(245,158,11,0.8)]';
        } else {
            colorClass = 'text-cyan-500';
            shadowClass = 'drop-shadow-[0_0_5px_rgba(34,211,238,0.8)]';
        }
    }

    const renderRow = (rowDir: 'right' | 'left', rowCount: number) => {
        const items = Array.from({ length: rowCount });
        return items.map((_, i) => {
            const delay = rowDir === 'right' ? i * 0.08 : (rowCount - 1 - i) * 0.08;
            const animClass = animated ? 'animate-[arrowFlash_0.8s_infinite]' : 'opacity-100';
            return (
                <div
                    key={`${rowDir}-${i}`}
                    className={`${colorClass} ${shadowClass} ${animClass}`}
                    style={animated ? { animationDelay: `${delay}s` } : undefined}
                >
                    {rowDir === 'right' ? (
                        <ChevronsRight size={14} strokeWidth={3} className="-ml-1" />
                    ) : (
                        <ChevronsLeft size={14} strokeWidth={3} className="-mr-1" />
                    )}
                </div>
            );
        });
    };

    if (direction === 'both') {
        /** 양방향: 좌측 화살표(왼쪽) + 우측 화살표(오른쪽) — 매칭중 카드 등록자↔신청자 흐름 표현 */
        const half = Math.max(2, Math.floor(count / 2));
        return (
            <div className={`flex items-center gap-0 min-w-0 ${stretch ? 'w-full justify-between' : ''}`}>
                {renderRow('left', half)}
                {renderRow('right', half)}
            </div>
        );
    }

    return (
        <div className={`flex items-center gap-0 min-w-0 ${stretch ? 'w-full justify-between' : ''}`}>
            {renderRow(direction === 'left' ? 'left' : 'right', count)}
        </div>
    );
};

export default RoadArrow;
