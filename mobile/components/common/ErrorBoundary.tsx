import React, { ErrorInfo, ReactNode } from 'react';
import { showAppAlert } from '../../services/ui/appAlertStore';

type ErrorBoundaryState = {
  hasError: boolean;
  error?: unknown;
  errorInfo?: ErrorInfo;
};

export type ErrorBoundaryFallbackArgs = {
  name?: string;
  error: unknown;
  reset: () => void;
};

export type ErrorBoundaryProps = {
  /** Optional label to help identify which screen/modal crashed */
  name?: string;
  /** Called when the user clicks reset */
  onReset?: () => void;
  /** Optional custom fallback render */
  fallback?: (args: ErrorBoundaryFallbackArgs) => ReactNode;
  children?: ReactNode;
};

function isDebugEnabled(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem('ilkkun_debug') === '1';
  } catch {
    return false;
  }
}

function toErrorMessage(err: unknown): { message: string; stack?: string } {
  if (err instanceof Error) return { message: err.message || String(err), stack: err.stack };
  try {
    return { message: JSON.stringify(err) };
  } catch {
    return { message: String(err) };
  }
}

/**
 * Generic ErrorBoundary used to prevent whole-app blank screens in production/minified environments.
 * Normal UI/UX is unchanged unless an error actually occurs.
 */
export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: unknown, errorInfo: ErrorInfo): void {
    this.setState({ error, errorInfo });
    try {
      const { message, stack } = toErrorMessage(error);
      (window as any).__ILKKUN_LAST_ERROR__ = {
        name: this.props.name,
        message,
        stack,
        componentStack: errorInfo?.componentStack,
        time: new Date().toISOString(),
      };
      // Also keep a short persisted copy for easy sharing
      window.localStorage?.setItem(
        '__ILKKUN_LAST_ERROR__',
        JSON.stringify((window as any).__ILKKUN_LAST_ERROR__)
      );
    } catch {
      // ignore
    }
    // Keep console noise minimal in production; debug mode will show details in UI.
     
    console.error('[ErrorBoundary]', this.props.name || 'Unknown', error);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined });
    this.props.onReset?.();
  };

  private copyError = async () => {
    try {
      const payload =
        (window as any).__ILKKUN_LAST_ERROR__ ||
        JSON.parse(window.localStorage?.getItem('__ILKKUN_LAST_ERROR__') || 'null');
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      showAppAlert('오류 정보가 복사되었습니다. 그대로 채팅에 붙여넣어 주세요.');
    } catch {
      showAppAlert('복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const debug = isDebugEnabled();
      const { message, stack } = toErrorMessage(this.state.error);

      if (this.props.fallback) {
        return this.props.fallback({ name: this.props.name, error: this.state.error, reset: this.handleReset });
      }

      // Default fallback UI (only visible when an error happens)
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-black/90 text-white p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-white/5 p-5 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
            <div className="text-sm font-bold tracking-tight">화면 렌더링 중 오류가 발생했습니다</div>
            <div className="mt-2 text-xs text-white/60">
              일부 UI가 중단되었습니다. 아래 버튼으로 복구하거나, 오류 정보를 복사해 주시면 빠르게 수정해 드릴 수 있습니다.
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={this.handleReset}
                className="flex-1 h-10 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-200 text-sm font-bold"
              >
                복구하기
              </button>
              <button
                onClick={this.copyError}
                className="flex-1 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 text-sm font-bold"
              >
                오류 복사
              </button>
            </div>

            {debug && (
              <div className="mt-4 rounded-xl bg-black/40 border border-white/10 p-3">
                <div className="text-[10px] text-white/50 font-mono">Boundary: {this.props.name || 'Unknown'}</div>
                <div className="mt-2 text-[11px] text-rose-200 font-mono whitespace-pre-wrap break-words">{message}</div>
                {stack && (
                  <div className="mt-2 text-[10px] text-white/40 font-mono whitespace-pre-wrap break-words">
                    {stack}
                  </div>
                )}
                {this.state.errorInfo?.componentStack && (
                  <div className="mt-2 text-[10px] text-white/30 font-mono whitespace-pre-wrap break-words">
                    {this.state.errorInfo.componentStack}
                  </div>
                )}
                <div className="mt-3 text-[10px] text-white/30">
                  디버그 모드 끄기: localStorage.ilkkun_debug 값을 0으로 변경
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
