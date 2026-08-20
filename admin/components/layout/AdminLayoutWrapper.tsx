import React from 'react';

interface AdminLayoutWrapperProps {
  children: React.ReactNode;
}

/**
 * AdminLayoutWrapper
 * PC 관리자 전용 레이아웃 격리 래퍼
 * - 디자인/기능 100% 유지를 위해 레이아웃 틀만 제공
 * - h-screen: 전체 화면 높이 고정
 * - 배경은 투명: #admin-scope(메탈릭 테마)이 보이도록
 * - overflow-hidden: 내부 대시보드 스크롤 간섭 방지
 */
const AdminLayoutWrapper: React.FC<AdminLayoutWrapperProps> = ({ children }) => {
  return (
    // NOTE
    // - PC 관리자 화면은 차트/테이블 등으로 세로 길이가 길어질 수 있어,
    //   스크롤 컨테이너가 0으로 수축되면 Recharts(ResponsiveContainer)가 width/height를 -1로 계산하며 경고가 발생할 수 있습니다.
    // - 아래 min-h-0/min-w-0는 flex 레이아웃에서 자식이 정상적으로 스크롤/리사이즈 되도록 하는 필수 옵션입니다.
    <div className="w-full h-screen bg-transparent overflow-hidden relative flex flex-col min-h-0 min-w-0">
      {/* 
          PC 관리자 대시보드(AdminDashboard)는 
          이 래퍼 안에서 독자적인 공간을 가집니다.
      */}
      {children}
    </div>
  );
};

export default AdminLayoutWrapper;