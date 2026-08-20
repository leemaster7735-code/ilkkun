/**
 * 심부름 AI 자동배차 — 서버 자체점검 문구 저장소 (심부름 전용).
 *
 * 워밍업(10초)이 끝났는데 제안이 오지 않을 때, 서버가 판정한 사유 한 줄을
 * 토글 라벨에 보여주기 위한 최소 상태. 계산·판정은 서버가 하고 여기서는 문구만 들고 있다.
 */
export type ErrandAiStatusHint = {
  reason: string;
  message: string;
  atMs: number;
};

let hint: ErrandAiStatusHint | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

export function subscribeErrandAiStatusHint(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getErrandAiStatusHint(): ErrandAiStatusHint | null {
  return hint;
}

export function getErrandAiStatusHintServerSnapshot(): ErrandAiStatusHint | null {
  return null;
}

export function setErrandAiStatusHint(next: { reason: string; message: string } | null): void {
  if (!next || !next.reason) {
    if (hint === null) return;
    hint = null;
    emit();
    return;
  }
  if (hint && hint.reason === next.reason && hint.message === next.message) return;
  hint = { reason: next.reason, message: next.message, atMs: Date.now() };
  emit();
}

export function clearErrandAiStatusHint(): void {
  setErrandAiStatusHint(null);
}
