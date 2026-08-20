/** 언마운트 시 타이머·리스너·구독 일괄 해제 — GC·발열 회귀 방지 */
export type DisposeFn = () => void;

export type DisposeBag = {
  add: (fn: DisposeFn) => void;
  dispose: () => void;
};

export function createDisposeBag(): DisposeBag {
  const fns: DisposeFn[] = [];
  return {
    add(fn: DisposeFn) {
      fns.push(fn);
    },
    dispose() {
      while (fns.length > 0) {
        const fn = fns.pop();
        try {
          fn?.();
        } catch {
          /* ignore */
        }
      }
    },
  };
}

/** interval·timeout 을 bag 에 등록하고 id 반환 */
export function armInterval(
  bag: DisposeBag,
  fn: () => void,
  ms: number,
): number {
  const id = window.setInterval(fn, ms);
  bag.add(() => window.clearInterval(id));
  return id;
}

export function armTimeout(
  bag: DisposeBag,
  fn: () => void,
  ms: number,
): number {
  const id = window.setTimeout(fn, ms);
  bag.add(() => window.clearTimeout(id));
  return id;
}
