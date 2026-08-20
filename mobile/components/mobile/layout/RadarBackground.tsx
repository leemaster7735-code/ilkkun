
import React, { useEffect, useState } from 'react';
import { isRealMobileShell } from '../../../utils/deviceViewport';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

type RadarVariant = 'dark' | 'light';

interface RadarBackgroundProps {
  variant?: RadarVariant;
}

/**
 * 실기기·APK(WebView) 여부 1회 판별.
 * 모바일에서는 3D `perspective`+`preserve-3d`+무한 회전 라다 애니메이션이
 * 스크롤 중에도 매 프레임 대형 레이어를 GPU 재합성해 발열의 근본 원인이 됨.
 * → 모바일/네이티브에서는 애니메이션·3D 없는 정적 배경으로 대체.
 */
function detectLowPowerBackground(): boolean {
  try {
    return safeCapacitorIsNativeAppShell() || isRealMobileShell();
  } catch {
    return false;
  }
}

/** 애니메이션·3D 없는 정적 다크 배경 — GPU 연속 합성 제거 */
const StaticDarkBackground: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none z-0 bg-[#020617] isolation-auto">
    <div className="absolute inset-0 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:50px_50px]" />
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.08),transparent_60%)]" />
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_10%,#020617_85%)]" />
  </div>
);

const RadarBackground: React.FC<RadarBackgroundProps> = ({ variant = 'dark' }) => {
  const [motionPaused, setMotionPaused] = useState(
    () => typeof document !== 'undefined' && document.visibilityState !== 'visible',
  );
  const [lowPower] = useState(detectLowPowerBackground);

  useEffect(() => {
    if (lowPower) return;
    const sync = () => setMotionPaused(document.visibilityState !== 'visible');
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [lowPower]);

  /** 모바일/APK: 정적 배경(라이트 변형 제외) — 발열·GPU 절약 */
  if (lowPower && variant !== 'light') {
    return <StaticDarkBackground />;
  }

  if (variant === 'light') {
    return (
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0 bg-white isolation-auto">
        {/* 흰 배경 위에 아주 옅은 그리드만 — 로그인/대시보드용 */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(8,145,178,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(8,145,178,0.05)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(6,182,212,0.06),transparent_55%)]" />
      </div>
    );
  }

  const animStyle = motionPaused ? ({ animationPlayState: 'paused' } as const) : undefined;

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0 bg-[#020617] isolation-auto">
      <div className="absolute inset-0 flex items-center justify-center" style={{ perspective: '1200px' }}>
        <div
          className="relative w-[150%] h-[150%] opacity-30"
          style={{
            transform: 'rotateX(70deg) translateZ(0)',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'hidden',
          }}
        >
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 border-[0.5px] border-cyan-400/20 rounded-full"
              style={{
                width: `${(i + 1) * 20}%`,
                height: `${(i + 1) * 20}%`,
              }}
            />
          ))}

          {[...Array(3)].map((_, i) => (
            <div
              key={`wave-${i}`}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 border-[1px] border-cyan-400/40 rounded-full"
              style={{
                width: '0%',
                height: '0%',
                animation: `radar-line-wave 6s linear infinite`,
                animationDelay: `${i * 2}s`,
                ...animStyle,
              }}
            />
          ))}

          <div className="absolute inset-0 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:50px_50px]" />

          <div
            className="absolute top-1/2 left-1/2 w-[100%] h-[1px] bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent -translate-y-1/2 origin-left animate-[radar-spin_8s_linear_infinite]"
            style={animStyle}
          />
        </div>
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_10%,#020617_85%)]" />

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes radar-line-wave {
          0% { width: 0%; height: 0%; opacity: 0; }
          5% { opacity: 0.5; }
          100% { width: 100%; height: 100%; opacity: 0; }
        }
        @keyframes radar-spin {
          from { transform: rotate(0deg) translateY(-50%); }
          to { transform: rotate(360deg) translateY(-50%); }
        }
      `,
        }}
      />
    </div>
  );
};

export default RadarBackground;
