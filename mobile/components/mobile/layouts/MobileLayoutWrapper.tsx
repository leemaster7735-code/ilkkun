
import React, { useState, useLayoutEffect } from "react";

type Props = {
  children: React.ReactNode;
  showSimulatorFrame: boolean;
  isMobileAppView: boolean;
  isRealMobile: boolean;
  /** 현재 앱 화면 — PC 시뮬레이터에서 로그인일 때 우측 장식 막대(물리버튼 느낌) 숨김 */
  activeView?: string;
};

const MobileLayoutWrapper: React.FC<Props> = ({
  children,
  showSimulatorFrame,
  isMobileAppView,
  isRealMobile,
  activeView,
}) => {
  const hideSimulatorRightAccent = activeView === 'MOBILE_LOGIN';
  const [scale, setScale] = useState(1);

  // 실제 모바일: 루트 높이를 JS 로 visualViewport 와 맞추면 주소창·제스처마다 px 가 바뀌어 카카오맵 타일이 깜빡임.
  // → CSS 100dvh 고정(레이아웃 안정). iOS 구버전은 -webkit-fill-available 보조.

  // PC 시뮬레이터 동적 스케일링 (화면 높이에 맞춰 축소하지만 내부 픽셀은 유지)
  useLayoutEffect(() => {
    if (isRealMobile || !showSimulatorFrame) return;

    const handleResize = () => {
      const frameHeight = 844 + 40; // 프레임 순수 높이 + 상하 여백 여유
      const frameWidth = 390 + 40;
      const winH = window.innerHeight;
      const winW = window.innerWidth;
      
      // 높이와 너비 중 더 제한적인 쪽에 맞춰 스케일 결정
      const scaleH = winH / frameHeight;
      const scaleW = winW / frameWidth;
      const newScale = Math.min(1, scaleH, scaleW); // 1보다 커지지는 않게 함
      
      setScale(Math.max(0.4, newScale)); // 최소 0.4배까지는 축소 허용
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [isRealMobile, showSimulatorFrame]);

  // 실제 모바일 기기 접속 시: 틀 없이 전체 화면 (fixed로 레이아웃 뷰포트와 어긋난 문서 스크롤 최소화)
  if (isRealMobile || !isMobileAppView) {
    return (
      <div
        className="fixed inset-0 z-0 flex h-[100dvh] max-h-[100dvh] min-h-0 w-full max-w-full flex-col overflow-hidden bg-black"
        style={{
          width: "100%",
          maxWidth: "100%",
          minHeight: "-webkit-fill-available",
          paddingTop: "env(safe-area-inset-top, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          paddingLeft: "env(safe-area-inset-left, 0px)",
        }}
      >
        <div
          id="ilkkun-portal-root"
          className="relative flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-hidden overflow-x-hidden"
        >
          {children}
        </div>
      </div>
    );
  }

  // PC 접속 시: 고정 규격(390x844) 시뮬레이터 — 브라우저에서 모바일 미리보기
  return (
    <div 
      className="w-full flex items-center justify-center bg-[#020617] overflow-hidden p-0"
      style={{ minHeight: '100vh', height: '100vh' }}
    >
      <div 
        className="relative flex items-center justify-center"
        style={{ 
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          width: '390px',
          height: '844px'
        }}
      >
        {/* Outer Frame */}
        <div 
          className="relative w-[390px] h-[844px] rounded-[55px] border-[10px] border-[#1e293b] bg-black shadow-[0_0_120px_rgba(0,0,0,1)] overflow-hidden flex flex-col"
          style={{ 
            boxShadow: '0 0 0 2px rgba(255,255,255,0.05), 0 0 80px rgba(0,0,0,0.8)',
            contain: 'size' // 크기 변화 억제
          }}
        >
          {/* 다이나믹 아일랜드 */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[120px] h-[32px] bg-black rounded-b-[20px] z-[99] flex items-center justify-center border-x border-b border-white/5">
              <div className="w-10 h-1 bg-white/10 rounded-full"></div>
          </div>
          
          {/* 내부 화면 영역: 100%를 보장하여 내용 사라짐 방지 (별도 ‘하단 홈 바’ 띠는 등록 모달·목록 하단을 가리는 것으로 인식되어 제거) */}
          <div className="relative flex-1 w-full min-h-0 overflow-hidden bg-black">
              <div
                id="ilkkun-portal-root"
                className="absolute inset-0 flex h-full w-full min-h-0 min-w-0 max-w-full flex-col overflow-hidden overflow-x-hidden"
              >
                {children}
              </div>
          </div>
        </div>

        {/* 물리 버튼 디테일 (디자인 요소) — 우측 막대는 로그인 화면에서 사이드바처럼 보여 제외 */}
        <div className="absolute -left-[12px] top-[140px] w-[4px] h-10 bg-[#1e293b] rounded-l-md"></div>
        <div className="absolute -left-[12px] top-[200px] w-[4px] h-16 bg-[#1e293b] rounded-l-md"></div>
        <div className="absolute -left-[12px] top-[280px] w-[4px] h-16 bg-[#1e293b] rounded-l-md"></div>
        {!hideSimulatorRightAccent ? (
          <div className="absolute -right-[12px] top-[230px] w-[4px] h-20 bg-[#1e293b] rounded-r-md" aria-hidden />
        ) : null}
      </div>
    </div>
  );
};

export default MobileLayoutWrapper;
