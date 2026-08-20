
import React, { useState, useEffect } from "react";
import MobileApp from "./MobileApp";
import MobileLayoutWrapper from "./mobile/layouts/MobileLayoutWrapper";
import { AppView, UserRole } from "../types";
import { gotoAdmin } from "../utils/appLinks";
import RadarBackground from "./mobile/layout/RadarBackground";
import { isRealMobileShell } from "../utils/deviceViewport";
import {
  COMPLEX_EMPLOYER_LIGHT_EVENT,
  type ComplexEmployerLightEventDetail,
} from "./mobile/constants/complexEmployerLightTheme";

/** 시스템 메뉴(우측 상단)로 진입하는 화면 — 본문·폼 전체 Gugi (`public/styles/mobile.theme.css`) */
const APP_VIEWS_GUGI_FULL_FROM_MENU: ReadonlySet<AppView> = new Set([
  AppView.MOBILE_DASHBOARD,
  AppView.ADMIN_MONITOR,
  AppView.MOBILE_MY_INFO,
  AppView.MOBILE_PAYMENT,
  AppView.MOBILE_SETTINGS,
  AppView.MOBILE_JOB_HISTORY,
  AppView.MOBILE_NOTICE,
]);

/**
 * MobileRoot - React Router 기반 모바일 앱 (RadarBackground 포함)
 * RadarBackground가 필요한 경우 이 컴포넌트를 사용합니다.
 * 그 외는 MobileAppShell을 추천합니다.
 */
export default function MobileRoot() {
  const [currentView, setCurrentView] = useState<AppView>(AppView.MOBILE_LOGIN);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isRealMobile, setIsRealMobile] = useState(false);
  /** 일당·아르바이트 「기업회원」 필터 — mobile.theme.css 와 동기화 */
  const [employerLightActive, setEmployerLightActive] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onEmployerLight = (ev: Event) => {
      const detail = (ev as CustomEvent<ComplexEmployerLightEventDetail>).detail;
      setEmployerLightActive(!!detail?.active);
    };
    window.addEventListener(COMPLEX_EMPLOYER_LIGHT_EVENT, onEmployerLight);
    return () =>
      window.removeEventListener(COMPLEX_EMPLOYER_LIGHT_EVENT, onEmployerLight);
  }, []);

  useEffect(() => {
    const checkMobile = () => {
      setIsRealMobile(isRealMobileShell());
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // 로그인한 회원 역할을 로컬 스토리지에 저장/복구하여
  // 새로고침·재진입 후에도 구인 페이지 권한이 유지되도록 처리
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedRole = window.localStorage.getItem('ilkkun_userRole');
    if (savedRole === 'WORKER' || savedRole === 'EMPLOYER' || savedRole === 'ADMIN') {
      setUserRole(savedRole as UserRole);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (userRole) {
      window.localStorage.setItem('ilkkun_userRole', userRole);
    } else {
      window.localStorage.removeItem('ilkkun_userRole');
    }
  }, [userRole]);

  return (
    <div className="mobile-app-scope">
      {/* 배경 레이어: 실제 모바일이 아닐 때만 외곽 배경 표시 */}
      {!isRealMobile && <div className="absolute inset-0 bg-[#020617] -z-10" />}
      
      <MobileLayoutWrapper
        showSimulatorFrame={!isRealMobile}
        isMobileAppView={true}
        isRealMobile={isRealMobile}
        activeView={currentView}
      >
        <div
          id="mobile-scope"
          className="mx-auto h-full w-full max-w-[768px] relative overflow-hidden"
          data-active-view={currentView}
          {...(employerLightActive ? { "data-employer-light": "1" } : {})}
          {...(APP_VIEWS_GUGI_FULL_FROM_MENU.has(currentView) ? { 'data-gugi-menu-pages': '' } : {})}
        >
          {/* RadarBackground 추가 */}
          <RadarBackground />
          
          <div className="relative z-10 flex h-full min-h-0 w-full flex-1 flex-col">
            <MobileApp
              currentView={currentView}
              setCurrentView={setCurrentView}
              userRole={userRole}
              setUserRole={setUserRole}
              onAdminLogin={gotoAdmin}
            />
          </div>
        </div>
      </MobileLayoutWrapper>
    </div>
  );
}
