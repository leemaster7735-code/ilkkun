
import React from 'react';
import RadarBackground from './RadarBackground';

interface CalmLuxuryLayoutProps {
  children?: React.ReactNode;
  className?: string;
  /** 레이더 애니메이션 끔 — 홈 등 상시 화면 발열·GPU 절약 */
  plainBackground?: boolean;
}

const CalmLuxuryLayout: React.FC<CalmLuxuryLayoutProps> = ({
  children,
  className = '',
  plainBackground = false,
}) => {
  return (
    <div
      className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden font-sans ${plainBackground ? '' : 'text-white bg-[#020617]'} ${className}`}
      style={{ isolation: 'isolate', height: '100%' }}
    >
      {!plainBackground ? (
        <>
          <RadarBackground variant="dark" />
          <div
            className="pointer-events-none absolute inset-0 z-0 opacity-[0.04] mix-blend-overlay"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 30%, rgba(255,255,255,0.15) 0%, transparent 45%), radial-gradient(circle at 80% 70%, rgba(255,255,255,0.1) 0%, transparent 40%)',
            }}
            aria-hidden
          />
        </>
      ) : null}

      <div
        className="relative z-20 flex min-h-0 w-full flex-1 flex-col"
        style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0%', minHeight: 0, height: '100%' }}
      >
        {children}
      </div>
    </div>
  );
};

export default CalmLuxuryLayout;
