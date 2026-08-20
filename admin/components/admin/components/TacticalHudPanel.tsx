import React from 'react';

export type TacticalHudVariant = 'worker' | 'employer' | 'completed';

export interface TacticalHudPanelProps {
    variant: TacticalHudVariant;
    /** 중앙 제목 (텍스트) */
    title: React.ReactNode;
    /** 제목 왼쪽 아이콘 */
    titleIcon?: React.ReactNode;
    /** 좌측 상단 메타 (Total 등) */
    headLeft?: React.ReactNode;
    /** 우측 배지 */
    badge?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    bodyClassName?: string;
    /** 본문 스크롤 영역 아래 고정(페이지네이션 등) */
    footer?: React.ReactNode;
}

/**
 * 전술 HUD 스타일 컨테이너: 코너 브라켓 + 내부 제목바(텍스처) + 본문
 */
const TacticalHudPanel: React.FC<TacticalHudPanelProps> = ({
    variant,
    title,
    titleIcon,
    headLeft,
    badge,
    children,
    className = '',
    bodyClassName = '',
    footer,
}) => {
    const vClass =
        variant === 'worker'
            ? 'tac-hud-panel--worker'
            : variant === 'employer'
              ? 'tac-hud-panel--employer'
              : 'tac-hud-panel--completed';

    return (
        <div className={`tac-hud-panel ${vClass} ${className}`.trim()}>
            <span className="tac-hud-corner tac-hud-corner--tl" aria-hidden />
            <span className="tac-hud-corner tac-hud-corner--tr" aria-hidden />
            <span className="tac-hud-corner tac-hud-corner--bl" aria-hidden />
            <span className="tac-hud-corner tac-hud-corner--br" aria-hidden />

            <header className="tac-hud-panel__head">
                <div className="tac-hud-panel__head-left">{headLeft}</div>
                <div className="tac-hud-panel__head-center">
                    <span className="tac-hud-panel__glyph" aria-hidden />
                    {titleIcon ? <span className="tac-hud-panel__title-ic">{titleIcon}</span> : null}
                    <h3 className="tac-hud-panel__title">{title}</h3>
                </div>
                <div className="tac-hud-panel__head-right">{badge}</div>
            </header>

            <div className={`tac-hud-panel__body custom-scrollbar ${bodyClassName}`.trim()}>{children}</div>
            {footer ? <div className="tac-hud-panel__footer">{footer}</div> : null}
        </div>
    );
};

export default TacticalHudPanel;
