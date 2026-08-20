
import React from 'react';
import { ChevronsRight, ChevronsLeft } from 'lucide-react';

interface RoadArrowProps {
  active?: boolean;
  color?: 'cyan' | 'purple' | 'amber';
  direction?: 'right' | 'left';
  variant?: 'default' | 'match';
  /** 실시간매칭 행 등 — 좌·우 동일 개수 (기본 7) */
  chevronCount?: number;
  iconSize?: number;
  /** false면 애니메이션 없이 전부 점등(매칭완료 등) */
  animated?: boolean;
}

const RoadArrow: React.FC<RoadArrowProps> = ({
  active = true,
  color = 'cyan',
  direction = 'right',
  variant = 'default',
  chevronCount = 7,
  iconSize = 15,
  animated = true,
}) => {
    if (!active) return null;

    const count = Math.max(1, Math.min(12, chevronCount));
    const items = Array.from({ length: count });
    
    let colorClass = '';
    let shadowClass = '';

    if (variant === 'match') {
        if (color === 'amber') {
            colorClass = 'text-amber-400';
            shadowClass = 'drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]';
        } else if (color === 'cyan') {
            colorClass = 'text-green-500';
            shadowClass = 'drop-shadow-[0_0_5px_rgba(34,197,94,0.8)]';
        } else {
            colorClass = 'text-orange-500'; 
            shadowClass = 'drop-shadow-[0_0_5px_rgba(249,115,22,0.8)]';
        }
    } else {
        colorClass = color === 'purple' ? 'text-purple-500' : color === 'amber' ? 'text-amber-500' : 'text-cyan-500';
        shadowClass = color === 'purple'
          ? 'drop-shadow-[0_0_5px_rgba(168,85,247,0.8)]'
          : color === 'amber'
            ? 'drop-shadow-[0_0_5px_rgba(245,158,11,0.8)]'
            : 'drop-shadow-[0_0_5px_rgba(34,211,238,0.8)]';
    }

    return (
        <div className="flex shrink-0 items-center gap-0 mx-0.5">
            <style>
                {`
                    @keyframes arrowFlash {
                        0% { opacity: 0.2; transform: scale(0.9); }
                        50% { opacity: 1; transform: scale(1.1); filter: brightness(1.5); }
                        100% { opacity: 0.2; transform: scale(0.9); }
                    }
                    .animate-arrow-custom {
                        animation: arrowFlash 1.2s infinite;
                    }
                `}
            </style>
            {items.map((_, i) => {
                const delay = direction === 'right' ? i * 0.15 : (count - 1 - i) * 0.15;
                const animClass = animated ? 'animate-arrow-custom opacity-30' : 'opacity-100';
                
                return (
                    <div 
                        key={i} 
                        className={`${colorClass} ${shadowClass} ${animClass}`}
                        style={animated ? { animationDelay: `${delay}s` } : undefined}
                    >
                        {direction === 'right' ? (
                            <ChevronsRight size={iconSize} strokeWidth={2.6} />
                        ) : (
                            <ChevronsLeft size={iconSize} strokeWidth={2.6} />
                        )}
                    </div>
                );
            })}
        </div>
    );
};

export default RoadArrow;
