
import React, { useCallback, useEffect, useRef, useState } from 'react';
import AdminDashboard from './admin/views/AdminDashboard';
import AdminLayoutWrapper from './layout/AdminLayoutWrapper';
import { UserRegistrationData } from '../types';
import type { AdminSession } from '../services/adminSession';
import {
  fetchMemberDirectoryFromRegistrationApi,
  fetchPendingSignupsFromApi,
  isMemberSignupApiEnabled,
  type MemberDirectoryFromApi,
} from '../services/admin/memberSignupApi';
import {
  createPendingSignupTtsTracker,
  pendingSignupStableKey,
} from '../services/audio/newSignupPendingTts';
import {
  fetchRealEstateListingsFromApi,
  hideRealEstateListingFromAdmin,
  isRealEstateListingsApiEnabled,
} from '../services/admin/realEstateListingsApi';
import { ADMIN_API_POLL_MS } from '../services/admin/adminApiPollInterval';
import type { RealEstateAdminListing } from './admin/data/mockRealEstateListings';
import { resolveViteAdminBearer } from '../services/api/adminBearerResolve';
import { buildNodeAdminHeaders } from '../services/api/nodeAdminHeaders';
import AdminToast from './admin/common/AdminToast';
import type { AdminToastVariant } from './admin/common/AdminToast';

function isProductionAdminHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = String(window.location.hostname || '').toLowerCase();
  return h === 'admin.ilkkun.store' || h.endsWith('.admin.ilkkun.store');
}

type AdminApiAuthProbe = 'idle' | 'skip' | 'no_bearer' | 'ok' | 'unauthorized_with_bearer' | 'bad_status' | 'network';

interface AdminAppShellProps {
  session: AdminSession;
  onLogout: () => void;
}

/** 서버 `member-directory`만 반영 — 로컬에만 남은 잔여·샘플 행은 제거 */
function memberDirectoryFromApi(dir: MemberDirectoryFromApi): UserRegistrationData[] {
  const pending = dir.pending.map((u) => ({ ...u, status: 'Pending' as const }));
  const approved = dir.approved.map((u) => ({ ...u }));
  return [...pending, ...approved];
}

function mergePendingList(prev: UserRegistrationData[], pending: UserRegistrationData[]): UserRegistrationData[] {
  const nonPending = prev.filter((u) => u.status !== 'Pending');
  const byId = new Map<string, UserRegistrationData>();
  for (const u of nonPending) byId.set(u.id, u);
  for (const u of pending) byId.set(u.id, u);
  return Array.from(byId.values());
}

const AdminAppShell: React.FC<AdminAppShellProps> = ({ session, onLogout }) => {
  const [adminApiAuthProbe, setAdminApiAuthProbe] = useState<AdminApiAuthProbe>('idle');
  const [recentUsers, setRecentUsers] = useState<UserRegistrationData[]>([]);
  const [memberListLoadError, setMemberListLoadError] = useState<string | null>(null);
  const [realEstateListings, setRealEstateListings] = useState<RealEstateAdminListing[]>([]);
  const [realEstateListingsError, setRealEstateListingsError] = useState<string | null>(null);
  const [saveToastOpen, setSaveToastOpen] = useState(false);
  const [saveToastVariant, setSaveToastVariant] = useState<AdminToastVariant>('success');
  const [saveToastMessage, setSaveToastMessage] = useState('저장 요청을 처리하고 있습니다.');
  const showToast = useCallback((variant: AdminToastVariant, message: string) => {
    setSaveToastVariant(variant);
    setSaveToastMessage(message);
    setSaveToastOpen(true);
  }, []);
  const suppressSaveAlertToastRef = useRef(false);
  const saveTrackerActiveRef = useRef(false);

  const signupTtsRef = useRef(createPendingSignupTtsTracker());
  const signupTtsPrimedRef = useRef(false);
  /** 일시 네트워크 흔들림에 토스트가 깜박이지 않도록 N회 연속 실패에서만 표시 */
  const memberFailStreakRef = useRef(0);
  const memberInFlightRef = useRef(false);

  const announceNewPendingSignups = useCallback((merged: UserRegistrationData[]) => {
    const keys = merged.filter((u) => u.status === 'Pending').map(pendingSignupStableKey);
    if (!signupTtsPrimedRef.current) {
      signupTtsPrimedRef.current = true;
      signupTtsRef.current.bootstrap(keys);
      return;
    }
    signupTtsRef.current.consumeAndPlayIfNew(keys);
  }, []);

  const refreshMemberListFromApi = useCallback(async () => {
    if (!isMemberSignupApiEnabled()) return;
    if (memberInFlightRef.current) return;
    memberInFlightRef.current = true;
    try {
      const dir = await fetchMemberDirectoryFromRegistrationApi();
      memberFailStreakRef.current = 0;
      setMemberListLoadError((prev) => (prev ? null : prev));
      if (dir !== null) {
        setRecentUsers(() => {
          const next = memberDirectoryFromApi(dir);
          queueMicrotask(() => announceNewPendingSignups(next));
          return next;
        });
        return;
      }
      const pending = await fetchPendingSignupsFromApi();
      setRecentUsers((prev) => {
        const next = mergePendingList(prev, pending);
        queueMicrotask(() => announceNewPendingSignups(next));
        return next;
      });
    } catch (e) {
      memberFailStreakRef.current += 1;
      // 3회 연속 실패한 경우에만 에러 토스트 표시
      if (memberFailStreakRef.current >= 3) {
        const msg = e instanceof Error ? e.message : String(e);
        setMemberListLoadError((prev) => (prev === msg ? prev : msg));
      }
       
      console.warn('[AdminAppShell] 신규가입 대기 API 실패', e);
    } finally {
      memberInFlightRef.current = false;
    }
  }, [announceNewPendingSignups]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void refreshMemberListFromApi();
    }, 80);
    return () => window.clearTimeout(id);
  }, [refreshMemberListFromApi]);

  /** SSH curl 은 200 인데 브라우저만 401 일 때 — 토큰 미포함 vs Nginx 헤더 유실 구분 */
  useEffect(() => {
    if (!isProductionAdminHost()) {
      setAdminApiAuthProbe('skip');
      return;
    }
    let canceled = false;
    (async () => {
      if (!resolveViteAdminBearer()) {
        if (!canceled) setAdminApiAuthProbe('no_bearer');
        return;
      }
      try {
        const res = await fetch(`${window.location.origin.replace(/\/$/, '')}/api/admin/system-overview`, {
          method: 'GET',
          headers: buildNodeAdminHeaders(),
        });
        if (canceled) return;
        if (res.ok) setAdminApiAuthProbe('ok');
        else if (res.status === 401) setAdminApiAuthProbe('unauthorized_with_bearer');
        else setAdminApiAuthProbe('bad_status');
      } catch {
        if (!canceled) setAdminApiAuthProbe('network');
      }
    })();
    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    if (!isMemberSignupApiEnabled()) return;
    const id = window.setInterval(() => {
      void refreshMemberListFromApi();
    }, ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [refreshMemberListFromApi]);

  /** 일시 실패 시 화면 깜박이지 않도록 N회 연속 실패에서만 토스트 + 데이터 초기화 */
  const realtyFailStreakRef = useRef(0);
  const realtyInFlightRef = useRef(false);
  const refreshRealEstateListingsFromApi = useCallback(async () => {
    if (!isRealEstateListingsApiEnabled()) return;
    if (realtyInFlightRef.current) return;
    realtyInFlightRef.current = true;
    try {
      const list = await fetchRealEstateListingsFromApi();
      realtyFailStreakRef.current = 0;
      setRealEstateListings(list);
      setRealEstateListingsError((prev) => (prev ? null : prev));
    } catch (e) {
      realtyFailStreakRef.current += 1;
      if (realtyFailStreakRef.current >= 3) {
        const msg = e instanceof Error ? e.message : String(e);
        setRealEstateListingsError((prev) => (prev === msg ? prev : msg));
      }
      // 일시 실패에는 기존 목록을 유지(깜박임 방지)
       
      console.warn('[AdminAppShell] 부동산 목록 API 실패', e);
    } finally {
      realtyInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    void refreshRealEstateListingsFromApi();
  }, [refreshRealEstateListingsFromApi]);

  const handleHideRealEstateListing = useCallback(
    async (listing: RealEstateAdminListing) => {
      const { adminAlert, adminConfirm } = await import('../utils/adminDialog');
      if (
        !(await adminConfirm(
          '이 부동산 등록을 관리자 목록에서 숨기시겠습니까?\n(모바일 데이터는 유지됩니다.)',
        ))
      ) {
        return;
      }
      try {
        await hideRealEstateListingFromAdmin(listing.id);
        setRealEstateListings((prev) => prev.filter((row) => row.id !== listing.id));
        await refreshRealEstateListingsFromApi();
      } catch (e) {
        const msg =
          e instanceof Error && e.message.trim()
            ? e.message.trim()
            : '숨김 처리에 실패했습니다. 권한·로그인 상태를 확인해 주세요.';
        await adminAlert(msg, 'error');
      }
    },
    [refreshRealEstateListingsFromApi],
  );

  useEffect(() => {
    if (!isRealEstateListingsApiEnabled()) return;
    const id = window.setInterval(() => {
      void refreshRealEstateListingsFromApi();
    }, ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [refreshRealEstateListingsFromApi]);

  /**
   * 브라우저 기본 alert 대체:
   * - `admin.ilkkun.store 내용:` 같은 네이티브 헤더 제거
   * - 관리자 전역 커스텀 팝업으로 일원화
   */
  useEffect(() => {
    const nativeAlert = window.alert.bind(window);
    window.alert = (message?: unknown) => {
      const raw = String(message ?? '').trim();
      if (!raw) return;
      if (/저장되었|저장되었습니다|저장 되었/.test(raw)) {
        if (suppressSaveAlertToastRef.current || saveTrackerActiveRef.current) return;
        void import('../utils/adminDialog').then(({ adminAlert }) => adminAlert('저장 되었습니다', 'success'));
        return;
      }
      const isErrorLike = /실패|오류|불가|없습니다|확인해/i.test(raw);
      void import('../utils/adminDialog').then(({ adminAlert }) =>
        adminAlert(raw, isErrorLike ? 'error' : 'info'),
      );
    };
    return () => {
      window.alert = nativeAlert;
    };
  }, [showToast]);

  /**
   * 전역 저장 버튼 팝업:
   * - 모든 관리자 페이지에서 `저장/Save/적용` 버튼 클릭 시 공통 팝업
   * - 저장 후 발생한 비-GET fetch 응답을 감시해 성공/실패 토스트 분기
   * - 기존 저장 로직(각 페이지 onClick/onSubmit)은 그대로 유지
   */
  useEffect(() => {
    const root = document.getElementById('admin-scope');
    if (!root) return;
    const nativeFetch = window.fetch.bind(window);

    const saveWords = ['저장', 'save', '적용'];
    const tracker = {
      active: false,
      pending: 0,
      failed: false,
      doneTimer: 0 as number | 0,
      windowTimer: 0 as number | 0,
      seq: 0,
    };
    const clearTrackerTimers = () => {
      if (tracker.doneTimer) window.clearTimeout(tracker.doneTimer);
      if (tracker.windowTimer) window.clearTimeout(tracker.windowTimer);
      tracker.doneTimer = 0;
      tracker.windowTimer = 0;
    };
    const finishTracker = (seq: number) => {
      if (!tracker.active || tracker.seq !== seq) return;
      clearTrackerTimers();
      tracker.active = false;
      saveTrackerActiveRef.current = false;
      suppressSaveAlertToastRef.current = false;
      showToast(
        tracker.failed ? 'error' : 'success',
        tracker.failed ? '저장에 실패했습니다. 입력값/연결 상태를 확인해 주세요.' : '저장 되었습니다',
      );
    };
    const queueFinishWhenIdle = (seq: number) => {
      if (!tracker.active || tracker.seq !== seq) return;
      if (tracker.pending > 0) return;
      if (tracker.doneTimer) window.clearTimeout(tracker.doneTimer);
      tracker.doneTimer = window.setTimeout(() => finishTracker(seq), 220);
    };

    const isSaveLikeButton = (el: Element | null): el is HTMLButtonElement | HTMLInputElement => {
      if (!el) return false;
      const btn = el.closest('button, input[type="submit"], input[type="button"]') as
        | HTMLButtonElement
        | HTMLInputElement
        | null;
      if (!btn) return false;
      const skipGlobalToast =
        btn.getAttribute('data-skip-global-save-toast') === 'true' ||
        btn.closest('[data-skip-global-save-toast="true"]') !== null;
      if (skipGlobalToast) return false;
      if ((btn as HTMLButtonElement).disabled || (btn as HTMLInputElement).disabled) return false;
      const raw = `${btn.textContent || ''} ${(btn as HTMLInputElement).value || ''}`.toLowerCase().trim();
      if (!raw) return false;
      return saveWords.some((w) => raw.includes(w));
    };

    const onClickCapture = (ev: MouseEvent) => {
      const target = ev.target as Element | null;
      if (!isSaveLikeButton(target)) return;
      clearTrackerTimers();
      tracker.seq += 1;
      tracker.active = true;
      saveTrackerActiveRef.current = true;
      suppressSaveAlertToastRef.current = true;
      tracker.pending = 0;
      tracker.failed = false;
      const currentSeq = tracker.seq;
      setSaveToastOpen(false);
      setSaveToastVariant('success');
      setSaveToastMessage('저장 요청을 처리하고 있습니다...');
      // 저장 로직이 로컬 동작만 있는 화면도 성공 팝업이 뜨도록 보조 타임아웃
      tracker.windowTimer = window.setTimeout(() => finishTracker(currentSeq), 4500);
      queueFinishWhenIdle(currentSeq);
    };

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const method = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const trackable = tracker.active && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
      const seqAtStart = tracker.seq;
      if (trackable) tracker.pending += 1;
      try {
        const res = await nativeFetch(input, init);
        if (trackable && !res.ok && tracker.seq === seqAtStart) {
          tracker.failed = true;
        }
        return res;
      } catch (e) {
        if (trackable && tracker.seq === seqAtStart) {
          tracker.failed = true;
        }
        throw e;
      } finally {
        if (trackable && tracker.seq === seqAtStart) {
          tracker.pending = Math.max(0, tracker.pending - 1);
          queueFinishWhenIdle(seqAtStart);
        }
      }
    };

    root.addEventListener('click', onClickCapture, true);
    return () => {
      window.fetch = nativeFetch;
      clearTrackerTimers();
      saveTrackerActiveRef.current = false;
      root.removeEventListener('click', onClickCapture, true);
    };
  }, [showToast]);

  const adminBearerBanner =
    adminApiAuthProbe === 'no_bearer' ? (
      <div className="shrink-0 border-b border-amber-500/50 bg-amber-950/90 px-4 py-2.5 text-[12px] leading-snug text-amber-100">
        <strong className="text-amber-50">관리자 API 토큰이 이 브라우저에 없습니다.</strong> 서버 SSH에서{' '}
        <code className="rounded bg-black/30 px-1">curl 127.0.0.1:8888</code> 는 되는데 여기만 401이면 대부분 이 경우입니다.
        <span className="mt-1 block text-amber-200/90">
          ① <code className="rounded bg-black/30 px-1">.env</code>의 <code className="rounded bg-black/30 px-1">VITE_ADMIN_API_BEARER</code> 또는{' '}
          <code className="rounded bg-black/30 px-1">ILKKUN_ADMIN_TOKEN</code>으로 <code className="rounded bg-black/30 px-1">npm run build</code> 후{' '}
          <code className="rounded bg-black/30 px-1">dist</code> 전체 재배포 (빌드값이 <strong className="text-amber-100">localStorage보다 우선</strong>) ② 그래도 비면 meta /{' '}
          <code className="rounded bg-black/30 px-1">localStorage</code> (토큰은 채팅·캡처에 넣지 마세요)
        </span>
      </div>
    ) : adminApiAuthProbe === 'unauthorized_with_bearer' ? (
      <div className="shrink-0 border-b border-rose-500/50 bg-rose-950/90 px-4 py-2.5 text-[12px] leading-snug text-rose-100">
        <strong className="text-rose-50">토큰은 있는데 이 사이트로 요청하면 401입니다.</strong> 브라우저→Nginx→Node 사이에서{' '}
        <code className="rounded bg-black/30 px-1">Authorization</code> 또는{' '}
        <code className="rounded bg-black/30 px-1">X-Ilkkun-Admin-Token</code>이 빠졌을 가능성이 큽니다.
        <span className="mt-1 block text-rose-200/90">
          서버의 <code className="rounded bg-black/30 px-1">admin.ilkkun.store</code> <code className="rounded bg-black/30 px-1">location /api/</code>에{' '}
          <code className="rounded bg-black/30 px-1">proxy_set_header Authorization $http_authorization;</code> 및{' '}
          <code className="rounded bg-black/30 px-1">X-Ilkkun-Admin-Token</code> 전달이 있는지 확인 후{' '}
          <code className="rounded bg-black/30 px-1">nginx -t</code> · reload 하세요. (저장소{' '}
          <code className="rounded bg-black/30 px-1">deploy/nginx-ilkkun-admin-subdomain-full-replace.conf</code> 참고)
        </span>
      </div>
    ) : adminApiAuthProbe === 'network' ? (
      <div className="shrink-0 border-b border-slate-500/40 bg-slate-900/95 px-4 py-2 text-[12px] text-slate-200">
        관리자 API 연결 테스트가 네트워크 오류로 끝났습니다. 주소·HTTPS·방화벽을 확인하세요.
      </div>
    ) : null;

  return (
    <AdminLayoutWrapper>
      {/* pc-admin-scope: index.css 전역·대시보드 폰트 규칙이 이 루트에만 적용되도록 (AdminRoot와 동일) */}
      <div id="admin-scope" className="pc-admin-scope flex h-full min-h-0 w-full min-w-0 flex-col">
        {adminBearerBanner}
        {memberListLoadError ? (
          <div className="pointer-events-none fixed bottom-4 right-4 z-[5000] max-w-sm rounded-xl border border-amber-500/40 bg-slate-950/95 px-4 py-3 text-xs text-amber-100 shadow-xl">
            신규가입 API 연결 실패: {memberListLoadError}
          </div>
        ) : null}
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <AdminDashboard
            onLogout={onLogout}
            recentUsers={recentUsers}
            adminGrade={session.grade}
            adminId={session.adminId}
            onUpdateUserStatus={() => {}}
            onMemberDirectoryChanged={() => void refreshMemberListFromApi()}
            realEstateListings={realEstateListings}
            realEstateListingsError={realEstateListingsError}
            onHideRealEstateListing={handleHideRealEstateListing}
          />
        </div>
        <AdminToast
          open={saveToastOpen}
          variant={saveToastVariant}
          message={saveToastMessage}
          autoHideMs={saveToastVariant === 'success' ? 1800 : 0}
          onClose={() => setSaveToastOpen(false)}
        />
      </div>
    </AdminLayoutWrapper>
  );
};

export default AdminAppShell;
