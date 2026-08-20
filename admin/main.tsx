import './index.css';
import { applyEdgeBrowserClass } from './browser/applyEdgeBrowserClass';
import React from 'react';
import ReactDOM from 'react-dom/client';

applyEdgeBrowserClass();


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
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(165deg,#1a1d24 0%,#0f1116 100%)', color: '#c8d0dc', padding: 16, font: '14px/1.4 monospace', whiteSpace: 'pre-wrap' }}>
      <div style={{ fontSize: 18, marginBottom: 12 }}>{title}</div>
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
      return <BootFatal title="React ErrorBoundary (admin) ❌" err={this.state.error} />;
    }
    return this.props.children;
  }
}

function BootLoader() {
  const [status, setStatus] = React.useState<string>('BOOTING…');
  const [App, setApp] = React.useState<null | React.ComponentType>(null);
  const [error, setError] = React.useState<AnyError | null>(null);

  React.useEffect(() => {
    let canceled = false;
    (async () => {
      try {
        setStatus('Loading admin bundle…');
        const mod = await import('./AppEntry');
        if (canceled) return;
        setApp(() => (mod as any).default);
        setStatus('');
      } catch (e) {
        if (canceled) return;
        setError(e);
      }
    })();
    return () => {
      canceled = true;
    };
  }, []);

  if (error) return <BootFatal title="BOOT FAILED (admin) ❌" err={error} />;
  if (!App) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(165deg,#1a1d24 0%,#0f1116 100%)', color: '#c8d0dc', padding: 16, font: '14px/1.4 monospace' }}>
        {status}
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

window.addEventListener('error', (e) => {
   
  console.error((e as any).error || (e as any).message || e);
});
window.addEventListener('unhandledrejection', (e) => {
   
  console.error((e as PromiseRejectionEvent).reason);
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  document.body.innerHTML +=
    '<div style="min-height:100vh;background:linear-gradient(165deg,#1a1d24 0%,#0f1116 100%);color:#c8d0dc;padding:16px;font:14px/1.4 monospace;white-space:pre-wrap">Could not find #root in index.html</div>';
} else {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <BootLoader />
    </React.StrictMode>
  );
}
