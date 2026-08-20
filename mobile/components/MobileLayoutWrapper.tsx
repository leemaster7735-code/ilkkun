import React from 'react';

type Props = {
  children: React.ReactNode;
  showSimulatorFrame: boolean;
  isMobileAppView: boolean;
  isRealMobile: boolean;
};

const MobileLayoutWrapper: React.FC<Props> = ({
  children,
  showSimulatorFrame,
  isMobileAppView,
  isRealMobile,
}) => {
  // ✅ 실제 모바일(또는 모바일 뷰가 아닐 때)은 그냥 전체 화면
  if (isRealMobile || !isMobileAppView) {
    return <div className="min-h-screen w-full bg-black">{children}</div>;
  }

  // ✅ PC에서 모바일 화면(시뮬레이터)일 때: 무조건 가운데 고정
  return (
    <div className="min-h-screen w-full bg-slate-900 overflow-hidden">
      {/* 가운데 정렬 컨테이너 */}
      <div className="min-h-screen w-full flex items-center justify-center px-4">
        {showSimulatorFrame ? (
          // 폰 프레임
          <div className="relative w-[390px] h-[844px] rounded-[44px] border border-slate-700 bg-black shadow-2xl overflow-hidden">
            {/* 상단 노치 느낌 */}
            <div className="absolute top-2 left-1/2 -translate-x-1/2 w-36 h-6 rounded-full bg-black/70 border border-slate-800 z-50" />
            {/* 실제 화면 */}
            <div className="w-full h-full">{children}</div>
          </div>
        ) : (
          // 프레임 없이도 가운데
          <div className="w-full max-w-[430px]">{children}</div>
        )}
      </div>
    </div>
  );
};

export default MobileLayoutWrapper;
