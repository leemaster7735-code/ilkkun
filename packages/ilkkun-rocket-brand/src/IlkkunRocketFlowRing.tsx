import React, { useId } from 'react';
import { ROCKET_RING_SEGMENTS } from './rocketRingPaths';
import { ROCKET_ICON_PATHS } from './rocketIconPaths';

export type IlkkunRocketLogoSize =
  | 'admin-sidebar'
  | 'admin-login'
  | 'mobile-topbar'
  | 'mobile-hero';

export type IlkkunRocketFlowRingProps = {
  size: IlkkunRocketLogoSize;
  className?: string;
  onClick?: () => void;
};

const SIZE_CLASS: Record<IlkkunRocketLogoSize, string> = {
  'admin-sidebar': 'ilkkun-rocket-logo--admin-sidebar',
  'admin-login': 'ilkkun-rocket-logo--admin-login',
  'mobile-topbar': 'ilkkun-rocket-logo--mobile-topbar',
  'mobile-hero': 'ilkkun-rocket-logo--mobile-hero',
};

const CX = 128;
const CY = 128;
/** 중앙 다크 원 반경 — 회전 링 안쪽을 덮는다 */
const CORE_R = 82;
/** 로켓(24×24) 중앙 → 256 viewBox 중앙 배치 + 확대 */
const ROCKET_SCALE = 4.2;
const ROCKET_CX = 12;
const ROCKET_CY = 11.85;

/**
 * PC·모바일 공통 브랜드 로고.
 *
 * 레이어 3장:
 *  1) 베이스(정적): 금색 외곽 림 + 흑색 디스크
 *  2) 회전 레이어: 4색 세그먼트만 — HTML div 에 CSS transform 애니메이션(합성 레이어)
 *     → 클릭/내비게이션으로 메인 스레드가 바빠도 회전이 끊기지 않는다.
 *  3) 코어(정적): 중앙 다크 원 + 정립 로켓
 */
export function IlkkunRocketFlowRingMarkup({
  size,
  className = '',
  onClick,
}: IlkkunRocketFlowRingProps) {
  const uid = useId().replace(/:/g, '');
  const goldId = `ilkkun-gold-${uid}`;

  const rootClass = [
    'ilkkun-rocket-logo',
    SIZE_CLASS[size],
    onClick ? 'ilkkun-rocket-logo--clickable' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={rootClass}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-hidden={onClick ? undefined : true}
      aria-label={onClick ? '홈으로' : undefined}
    >
      {/* 1) 베이스(정적) — 금색 외곽 림 + 흑색 디스크 */}
      <div className="ilkkun-rocket-logo__layer" aria-hidden>
        <svg
          className="ilkkun-rocket-logo__svg"
          viewBox="0 0 256 256"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <defs>
            <linearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ecd182" />
              <stop offset="48%" stopColor="#c9a44a" />
              <stop offset="100%" stopColor="#8f6e2a" />
            </linearGradient>
          </defs>
          <circle cx={CX} cy={CY} r={127} fill={`url(#${goldId})`} />
          <circle cx={CX} cy={CY} r={121.5} fill="#05070d" />
        </svg>
      </div>

      {/* 2) 회전 레이어 — 4색 세그먼트만 (HTML div 합성 회전) */}
      <div className="ilkkun-rocket-logo__layer ilkkun-rocket-logo__ring-spin" aria-hidden>
        <svg
          className="ilkkun-rocket-logo__svg"
          viewBox="0 0 256 256"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          {ROCKET_RING_SEGMENTS.map((seg) => (
            <path key={seg.fill} d={seg.d} fill={seg.fill} />
          ))}
        </svg>
      </div>

      {/* 3) 코어(정적) — 중앙 다크 원 + 정립 로켓 */}
      <div className="ilkkun-rocket-logo__layer" aria-hidden>
        <svg
          className="ilkkun-rocket-logo__svg"
          viewBox="0 0 256 256"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <circle cx={CX} cy={CY} r={CORE_R} fill="#161c2b" />
          <circle
            cx={CX}
            cy={CY}
            r={CORE_R}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="0.8"
          />
          <g
            transform={`translate(${CX} ${CY}) scale(${ROCKET_SCALE}) translate(${-ROCKET_CX} ${-ROCKET_CY})`}
            fill="none"
            stroke="#f4f9ff"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ROCKET_ICON_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
