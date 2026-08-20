
import React, { useState, useEffect } from "react";
import MobileApp from "./MobileApp";
import MobileLayoutWrapper from "./mobile/layouts/MobileLayoutWrapper";
import { AppView, UserRole } from "../types";
import { gotoAdmin } from "../utils/appLinks";
import { isRealMobileShell } from "../utils/deviceViewport";
import { safeCapacitorIsNativeAppShell } from "../services/utils/capacitorSafe";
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

export default function MobileAppShell() {
  const [currentView, setCurrentView] = useState<AppView>(AppView.MOBILE_LOGIN);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isRealMobile, setIsRealMobile] = useState(false);
  const [employerLightActive, setEmployerLightActive] = useState(false);
  /** 실기기·APK(WebView) 저전력 모드 — 행별 무한 애니메이션 경량화(발열·GPU 절감) */
  const [lowPower] = useState(() => {
    try {
      return safeCapacitorIsNativeAppShell() || isRealMobileShell();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!lowPower || typeof document === "undefined") return;
    /** 포털(모달·채팅)로 #mobile-scope 밖에 렌더되는 요소까지 저전력 CSS 적용 */
    document.documentElement.setAttribute("data-low-power", "1");
    return () => document.documentElement.removeAttribute("data-low-power");
  }, [lowPower]);

  /** 로켓 링 등 전역 장식 애니메이션 — 탭 숨김 시 CSS로 정지 */
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      if (document.visibilityState === "hidden") {
        document.documentElement.setAttribute("data-doc-hidden", "1");
      } else {
        document.documentElement.removeAttribute("data-doc-hidden");
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      document.documentElement.removeAttribute("data-doc-hidden");
    };
  }, []);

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
    <MobileLayoutWrapper
      showSimulatorFrame={!isRealMobile}
      isMobileAppView={true}
      isRealMobile={isRealMobile}
      activeView={currentView}
    >
      <div
        id="mobile-scope"
        className="mx-auto h-full w-full max-w-[768px] border-x-2 border-slate-300 shadow-[0_0_15px_rgba(0,0,0,0.1)] bg-white overflow-hidden flex flex-col relative"
        data-active-view={currentView}
        {...(lowPower ? { "data-low-power": "1" } : {})}
        {...(employerLightActive ? { "data-employer-light": "1" } : {})}
        {...(APP_VIEWS_GUGI_FULL_FROM_MENU.has(currentView) ? { 'data-gugi-menu-pages': '' } : {})}
      >
        <MobileApp
          currentView={currentView}
          setCurrentView={setCurrentView}
          userRole={userRole}
          setUserRole={setUserRole}
          onAdminLogin={gotoAdmin}
        />
      </div>
    </MobileLayoutWrapper>
  );
}
