import React from 'react';
import { HashRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import MobileAppShell from './components/MobileAppShell';

/** config EventSource 는 로그인 세션이 있을 때만 AuthContext 가 연다(설치 직후 발열 방지). */
export default function AppEntry() {
  return (
    <HashRouter>
      <AuthProvider>
        <MobileAppShell />
      </AuthProvider>
    </HashRouter>
  );
}
