/**
 * Express 5 — async 라우트 미처리 reject 시 404/빈 응답 방지
 * @param {(req: import('express').Request, res: import('express').Response) => Promise<void> | void} fn
 */
export function wrapAsyncRoute(fn) {
  return (req, res, next) => {
    try {
      const out = fn(req, res);
      if (out && typeof out.then === 'function') {
        out.catch(next);
      }
    } catch (e) {
      next(e);
    }
  };
}
