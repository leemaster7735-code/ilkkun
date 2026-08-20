/** Gugi: WebView·오프라인에서도 적용되도록 번들(외부 fonts.googleapis.com 의존 제거) */
import '@ilkkun/rocket-brand/ilkkunRocketRing.css';
/** Gugi — 화면에 쓰는 한글·라틴(400)만 번들. @fontsource/gugi 전체+korean.css 는 미사용 서브셋 수십 개 포함 */
import '@fontsource/gugi/korean-400.css';
import '@fontsource/gugi/latin-400.css';
import './index.css';
import './styles/digital-font.css';
import './styles/map.css';
import './styles/scroll.css';
import './styles/native-shell.css';
import './styles/low-power.css';
import './styles/app-idle.css';
import './styles/common.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { applyServiceWorkerUpdate, registerServiceWorker } from './pwa/registerServiceWorker';
import { stripServiceWorkerUnlessEnabled } from './pwa/stripServiceWorkerUnlessEnabled';
import { applyBuildStampClientCacheReset } from './services/cache/buildStampClientReset';
import { installPerfTrace } from './services/debug/perfTrace';
import { installNaverMapDevConsoleFilter } from './services/map/naverMapConsole';

installNaverMapDevConsoleFilter();

// @google/genai 등 일부 번들이 Node의 `process`를 가정함. Capacitor WebView에는 없어 ReferenceError가 납니다.
const g = globalThis as typeof globalThis & { process?: any };
if (g.process == null) {
  g.process = { env: {}, versions: { node: '20.0.0' } };
}

type AnyError = unknown;

function formatErr(err: AnyError) {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}\n${err.stack ?? ''}`.trim();
  }
  try {
    return JSON.stringify(err, null, 2);
  } catch {
    return String(err);
  }
}

function BootFatal({ title, err }: { title: string; err: AnyError }) {
  const isBootChunk = /BOOT FAILED/i.test(title);
  const hints = isBootChunk
    ? [
        '앱 번들(AppEntry)을 불러오지 못했습니다. 반드시 DB·API 문제는 아닙니다.',
        '라이브 모드: PC에서 npm run dev:alt 실행 → npm run android:live:sync → Wi-Fi·방화벽·CAPACITOR_SERVER_URL(예: http://PC_IP:5180) 확인.',
        '번들 APK: vite build 후 cap sync, 또는 npm run android:apk:debug(백엔드 LAN 주소 자동 주입).',
      ]
    : [
        '화면을 그리는 중 예외가 났습니다. 메시지·스택이 원인 힌트입니다.',
        'Minified React error #300: 보통 훅(useEffect 등) 호출 순서가 렌더마다 달라질 때입니다. 캐시·서비스워커 제거 후 강력 새로고침을 해 보세요.',
        'API/서버 오류와는 별개일 수 있습니다. 로그인 전 초기 렌더에서 난 JS 오류인 경우가 많습니다.',
        '백엔드·APK: PC에서 npm run server(0.0.0.0), 휴대폰과 같은 Wi-Fi, VITE_CONFIG_API_BASE_URL 또는 localStorage ilkkun_api_base.',
      ];

  return (
    <div
      style={{
        height: '100%',
        minHeight: 0,
        overflow: 'auto',
        boxSizing: 'border-box',
        background: '#000',
        color: '#00ff66',
        padding: 16,
        font: '14px/1.4 monospace',
        whiteSpace: 'pre-wrap',
      }}
    >
      <div style={{ fontSize: 18, marginBottom: 12 }}>{title}</div>
      <div style={{ marginBottom: 8, color: '#94a3b8' }}>URL: {typeof location !== 'undefined' ? location.href : '(n/a)'}</div>
      <ul style={{ margin: '0 0 12px 0', paddingLeft: 20, color: '#94a3b8' }}>
        {hints.map((h) => (
          <li key={h} style={{ marginBottom: 6 }}>
            {h}
          </li>
        ))}
      </ul>
      {formatErr(err)}
    </div>
  );
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: AnyError | null }> {
  state = { error: null as AnyError | null };
  static getDerivedStateFromError(error: AnyError) {
    return { error };
  }
  componentDidCatch(error: AnyError) {
     
    console.error('React render error:', error);
  }
  render() {
    if (this.state.error) {
      return <BootFatal title="React ErrorBoundary (mobile) ❌" err={this.state.error} />;
    }
    return this.props.children;
  }
}

function BootLoader() {
  const [App, setApp] = React.useState<null | React.ComponentType>(null);
  const [error, setError] = React.useState<AnyError | null>(null);

  React.useEffect(() => {
    let canceled = false;
    (async () => {
      try {
        const mod = await import('./AppEntry');
        if (canceled) return;
        setApp(() => (mod as any).default);
      } catch (e) {
        if (canceled) return;
        setError(e);
      }
    })();
    return () => {
      canceled = true;
    };
  }, []);

  if (error) return <BootFatal title="BOOT FAILED (mobile) ❌" err={error} />;
  if (!App) {
    /** 릴리스(APK 포함): 번들 로딩 문구가 잠깐이라도 노출되면 상단 좌측에 영문·URL 깜빡임처럼 보임 → 빈 화면만 */
    if (import.meta.env.PROD) {
      return (
        <div
          style={{
            height: '100%',
            minHeight: 0,
            width: '100%',
            overflow: 'hidden',
            boxSizing: 'border-box',
            background: '#000',
          }}
          aria-busy="true"
        />
      );
    }
    return (
      <div
        style={{
          height: '100%',
          minHeight: 0,
          overflow: 'auto',
          boxSizing: 'border-box',
          background: '#000',
          color: '#00ff66',
          padding: 16,
          font: '14px/1.4 monospace',
        }}
      >
        앱을 불러오는 중…
        <div style={{ opacity: 0.8, marginTop: 10 }}>URL: {location.href}</div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

// Global handlers (helps when an error happens before React renders)
window.addEventListener('error', (e) => {
   
  console.error((e as any).error || (e as any).message || e);
});
window.addEventListener('unhandledrejection', (e) => {
   
  console.error((e as PromiseRejectionEvent).reason);
});

const rootElement = document.getElementById('root');
const swEnabled = import.meta.env.VITE_ENABLE_SW === 'true';

if (!rootElement) {
  document.body.innerHTML +=
    '<div style="min-height:100vh;background:#000;color:#00ff66;padding:16px;font:14px/1.4 monospace;white-space:pre-wrap">Could not find #root in index.html</div>';
} else {
  void (async () => {
    const buildBumped = applyBuildStampClientCacheReset();
    if (buildBumped) {
      // 새 배포 직후 구 index/번들이 남는 경우 1회 강제 새로고침
      window.location.reload();
      return;
    }
    installPerfTrace();
    const swPurgeReload = await stripServiceWorkerUnlessEnabled(swEnabled);
    if (swPurgeReload) {
      const n = Number(sessionStorage.getItem('ilkkun_sw_reload_n') || '0');
      if (n < 2) {
        sessionStorage.setItem('ilkkun_sw_reload_n', String(n + 1));
        window.location.reload();
        return;
      }
      sessionStorage.removeItem('ilkkun_sw_reload_n');
    } else {
      sessionStorage.removeItem('ilkkun_sw_reload_n');
    }
    // 프로덕션에서는 StrictMode 이중 마운트가 일부 훅/타이머와 겹치며 React #300(훅 수 불일치)로 터지는 사례가 있어 비활성화.
    const root = (
      <BootLoader />
    );
    ReactDOM.createRoot(rootElement).render(import.meta.env.DEV ? <React.StrictMode>{root}</React.StrictMode> : root);

    if (swEnabled) {
      registerServiceWorker((reg) => {
        try {
          if (window.confirm('새 버전이 있습니다. 지금 새로고침할까요?')) {
            void applyServiceWorkerUpdate(reg);
          }
        } catch {
          /* ignore */
        }
      });
    }
  })();
}
