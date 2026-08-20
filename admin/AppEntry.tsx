import React, { useEffect, useState } from 'react';
import { HashRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AdminAppShell from './components/AdminAppShell';
import AdminLoginView from './components/admin/views/AdminLoginView';
import MonitorMapPopoutApp from './components/admin/components/MonitorMapPopoutApp';
import LiveMatchingPopoutApp from './components/admin/components/LiveMatchingPopoutApp';
import { loadAdminSession, saveAdminSession, clearAdminSession, type AdminSession } from './services/adminSession';
import { clearDomainTwoFactor, clearLoginOtpChallenge } from './services/admin/adminLoginTwoFactor';
import { consumeMonitorMapPopoutSessionHandoff } from './services/admin/monitorMapPopoutHandoff';
import { consumeLiveMatchingPopoutSessionHandoff } from './services/admin/liveMatchingPopoutHandoff';
import { startRemoteConfigSync } from './services/config/remoteSync';
import { ensureMenuDefaults } from './services/config/menuDefaults';

try {
  ensureMenuDefaults('admin', { silent: true });
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      try {
        startRemoteConfigSync();
      } catch (e) {
        console.warn('remoteSync disabled due to error:', e);
      }
    }, 0);
  } else {
    startRemoteConfigSync();
  }
} catch (e) {
  console.warn('remoteSync disabled due to error:', e);
}

/** HashRouter: `#/path`, `#path`, `#/path?x=1` 등 첫 세그먼트만 정규화 */
function hashFirstSegment(): string {
  if (typeof window === 'undefined') return '';
  const raw = window.location.hash.replace(/^#\/?/i, '').trim();
  const seg = raw.split(/[?/&#]/)[0] ?? '';
  return seg.toLowerCase();
}

function initialSessionForHash(): AdminSession | null {
  if (typeof window === 'undefined') return loadAdminSession();
  if (hashFirstSegment() === 'login') {
    clearAdminSession();
    clearDomainTwoFactor();
    clearLoginOtpChallenge();
    return null;
  }
  return loadAdminSession();
}

function isMonitorMapPopoutHash(): boolean {
  return hashFirstSegment() === 'monitor-map-popout';
}

function liveMatchingPopoutVariant(): 'worker' | 'employer' | null {
  const h = hashFirstSegment();
  if (h === 'live-matching-worker-popout') return 'worker';
  if (h === 'live-matching-employer-popout') return 'employer';
  return null;
}

function isAnyAdminPopoutHash(): boolean {
  return isMonitorMapPopoutHash() || liveMatchingPopoutVariant() != null;
}

function AdminBoot() {
  const [session, setSession] = useState<AdminSession | null>(initialSessionForHash);
  const [monitorMapPopout, setMonitorMapPopout] = useState(() => isMonitorMapPopoutHash());
  const [liveMatchingPopout, setLiveMatchingPopout] = useState<'worker' | 'employer' | null>(() => liveMatchingPopoutVariant());
  /** 분리 창: sessionStorage 핸드오프를 effect에서 소비하기 전 잠깐 대기(로그인 화면 깜빡임 방지) */
  const [popoutHandoffPending, setPopoutHandoffPending] = useState(
    () => typeof window !== 'undefined' && isAnyAdminPopoutHash(),
  );

  useEffect(() => {
    const onHash = () => {
      if (hashFirstSegment() === 'login') {
        clearAdminSession();
        clearDomainTwoFactor();
        clearLoginOtpChallenge();
        setSession(null);
      }
      setMonitorMapPopout(isMonitorMapPopoutHash());
      setLiveMatchingPopout(liveMatchingPopoutVariant());
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!monitorMapPopout && !liveMatchingPopout) {
      setPopoutHandoffPending(false);
      return;
    }
    setPopoutHandoffPending(true);
    if (monitorMapPopout) {
      const s = consumeMonitorMapPopoutSessionHandoff();
      if (s) setSession(s);
    }
    if (liveMatchingPopout) {
      const hand = consumeLiveMatchingPopoutSessionHandoff(liveMatchingPopout);
      if (hand) setSession(hand.session);
    }
    setPopoutHandoffPending(false);
  }, [monitorMapPopout, liveMatchingPopout]);

  if (!session) {
    if (popoutHandoffPending) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0b0f14] px-6 text-center text-sm text-white/55">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-500/25 border-t-emerald-400" />
          <p>
            {monitorMapPopout
              ? '실시간관제 지도 창을 연결하는 중입니다…'
              : '실시간매칭 분리 창을 연결하는 중입니다…'}
          </p>
        </div>
      );
    }
    return (
      <AdminLoginView
        onLoginSuccess={(s) => {
          saveAdminSession(s);
          setSession(s);
          if (/login/i.test(window.location.hash)) {
            window.location.hash = '#/';
          }
        }}
      />
    );
  }

  if (monitorMapPopout) {
    return <MonitorMapPopoutApp />;
  }

  if (liveMatchingPopout) {
    return <LiveMatchingPopoutApp variant={liveMatchingPopout} />;
  }

  return (
    <AdminAppShell
      session={session}
      onLogout={() => {
        clearAdminSession();
        clearDomainTwoFactor();
        clearLoginOtpChallenge();
        setSession(null);
      }}
    />
  );
}

export default function AppEntry() {
  return (
    <HashRouter>
      <AuthProvider>
        <AdminBoot />
      </AuthProvider>
    </HashRouter>
  );
}
