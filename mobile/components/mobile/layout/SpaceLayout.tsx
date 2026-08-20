
import React from "react";
import RadarBackground from "./RadarBackground";

type Props = {
  children?: React.ReactNode;
  className?: string;
};

export default function SpaceLayout({ children, className = "" }: Props) {
  return (
    <div className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#020617] ${className}`}>
      <RadarBackground variant="dark" />

      {/* Content Wrapper — flex 자식 스크롤(min-h-0)이 동작하도록 높이 체인 유지 */}
      <div className="relative z-10 flex h-full min-h-0 w-full flex-col overflow-hidden">
        <div className="flex min-h-0 h-full w-full flex-1 flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}
