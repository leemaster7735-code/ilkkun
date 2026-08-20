import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { UserRole, AdminGrade } from '../types';
import { clearStoredAccessToken } from '../services/api/authToken';
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import {
  setupFcmAfterLogin,
  teardownFcmOnLogout,
} from '../services/notification/fcmRegistration';
import { needsNativePermissionSetup } from '../services/native/nativePermissionSetup';
import { schedulePrefetchHomeBanners } from '../services/repositories/bannerRepo';
import { startRemoteConfigSync, stopRemoteConfigSync } from '../services/config/remoteSync';

interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  adminGrade?: AdminGrade;
  /** ?�인 계정 ?�로?�에 ?�으�?채팅 ?�기?�·�?리자 ?�시??*/
  memberNo?: string;
  /** 기업?�원 ?�호·???�단 ?�사�?(?�???�명?� name) */
  tradeName?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (userData: AuthUser, token: string, rememberAutoLogin?: boolean) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** �??�인???�에 ?�기 복원 ????그리??채팅·?��?름·맛?��?가 `auth.isAuthenticated`�?보고 비활?�으�?깜빡?��? ?�게 */
export function readStoredAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const savedUser =
      localStorage.getItem('ilkkun_user') || sessionStorage.getItem('ilkkun_user');
    const token =
      localStorage.getItem('ilkkun_access_token') || sessionStorage.getItem('ilkkun_access_token');
    if (!savedUser || !token) return null;
    const parsed = JSON.parse(savedUser) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as AuthUser).id === 'string' &&
      typeof (parsed as AuthUser).name === 'string'
    ) {
      return parsed as AuthUser;
    }
  } catch {
    /* ?�상???�???�이????*/
  }
  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => readStoredAuthUser());
  const AUTO_LOGIN_KEY = 'ilkkun_auto_login_enabled';

  /** httpClient 401 ???�큰 ?�거 ?????�?�소?� UI�?맞춤(커�??�티 글?�기 ?�「로그인?�데 ?�큰 ?�음?�방지) */
  useEffect(() => {
    const onStale = () => {
      setUser(null);
      try {
        localStorage.removeItem('ilkkun_user');
        sessionStorage.removeItem('ilkkun_user');
        localStorage.removeItem('ilkkun_auto_login_enabled');
      } catch {
        /* ignore */
      }
    };
    const unsubscribe = subscribeToEvent(EVENT_TOPICS.AUTH_SESSION_STALE, onStale);
    return () => unsubscribe();
  }, []);

  /** 세션 복원·로그인 직후 FCM 토큰 서버 등록 (권한 일괄 안내 완료 후) */
  useEffect(() => {
    if (!user?.id) return;
    if (needsNativePermissionSetup()) return;
    void setupFcmAfterLogin();
  }, [user?.id]);

  /** 로그인 세션이 있을 때만 config EventSource — 설치·로그인 화면에서 상시 SSE 금지 */
  useEffect(() => {
    if (!user?.id) {
      stopRemoteConfigSync();
      return;
    }
    startRemoteConfigSync();
    return () => stopRemoteConfigSync();
  }, [user?.id]);

  /** 마운트 시 배너 API 선행 — APK 권한 안내·재로그인에서 상·하단 광고 지연 완화 */
  useEffect(() => {
    if (!user?.id) return;
    schedulePrefetchHomeBanners('auth-session');
  }, [user?.id]);

  const login = useCallback((userData: AuthUser, token: string, rememberAutoLogin = false) => {
    sessionStorage.removeItem('ilkkun_access_token');
    sessionStorage.removeItem('ilkkun_user');
    localStorage.removeItem('ilkkun_access_token');
    localStorage.removeItem('ilkkun_user');
    localStorage.removeItem(AUTO_LOGIN_KEY);
    if (rememberAutoLogin) {
      localStorage.setItem('ilkkun_access_token', token);
      localStorage.setItem('ilkkun_user', JSON.stringify(userData));
      localStorage.setItem(AUTO_LOGIN_KEY, '1');
    } else {
      sessionStorage.setItem('ilkkun_access_token', token);
      sessionStorage.setItem('ilkkun_user', JSON.stringify(userData));
    }
    setUser(userData);
    schedulePrefetchHomeBanners('auth-login');
    if (!needsNativePermissionSetup()) {
      void setupFcmAfterLogin();
    }
  }, []);

  const logout = useCallback(() => {
    void teardownFcmOnLogout();
    clearStoredAccessToken();
    localStorage.removeItem('ilkkun_user');
    localStorage.removeItem(AUTO_LOGIN_KEY);
    sessionStorage.removeItem('ilkkun_user');
    setUser(null);
  }, []);

  const contextValue = useMemo(
    () => ({ user, isAuthenticated: !!user, login, logout }),
    [user, login, logout],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
