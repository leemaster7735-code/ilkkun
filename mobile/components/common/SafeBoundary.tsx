import React from "react";

type Props = {
  /** 어디에서 에러가 났는지 식별용 라벨 (콘솔 로그에 표시됨) */
  name?: string;
  /** 화면에 표시할 기본 안내 문구 */
  message?: string;
  /** 에러 발생 시 대체 UI를 직접 넣고 싶을 때 */
  fallback?: React.ReactNode;
  children: React.ReactNode;
};

type State = { hasError: boolean; error?: unknown };

export class SafeBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: unknown) {
    // 개발/운영 어디서든 최소한의 로그는 남기기
     
    console.error(`[SafeBoundary] ${this.props.name ?? "unknown"}`, error);
  }

  private handleReload = () => {
    // 특정 페이지에서만 터져도 전체 앱이 죽지 않게 하고,
    // 사용자는 새로고침 한 번으로 복구 가능하게.
    window.location.reload();
  };

  render() {
    const { hasError } = this.state;
    if (!hasError) return this.props.children;

    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="w-full h-full flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-black/40 backdrop-blur p-5">
          <div className="text-lg font-semibold text-white">화면을 불러오지 못했어요</div>
          <div className="text-sm text-white/70 mt-2 leading-relaxed">
            {this.props.message ??
              "이 페이지에서 일시적인 오류가 발생했습니다. 전체 기능은 유지되며, 아래 버튼으로 복구를 시도할 수 있습니다."}
          </div>
          <button
            onClick={this.handleReload}
            className="mt-4 w-full px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition"
          >
            새로고침으로 복구
          </button>
        </div>
      </div>
    );
  }
}

export default SafeBoundary;
