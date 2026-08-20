/** httpClient 가 붙이는 `status` 필드 기준 API 오류 판별 */

export function getApiErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const s = Number((err as { status?: number }).status);
  return Number.isFinite(s) ? s : undefined;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const m = err.message.trim();
    if (m) return m;
  }
  return fallback;
}

export function isForbiddenApiError(err: unknown): boolean {
  return getApiErrorStatus(err) === 403;
}
