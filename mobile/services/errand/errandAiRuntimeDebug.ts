/**
 * AI GPS/FCM 런타임 로그 — 화면 팝업 없음 (콘솔만).
 * 과거 실기기 핀포인트용 showAppAlert 는 제거됨(발열·UX 방해).
 */
export function showErrandAiDebugToast(message: string, _opts?: { force?: boolean }): void {
  const text = String(message || '').trim();
  if (!text) return;
  console.info('[errand-ai-debug]', text);
}

export function formatGpsDebugToast(input: {
  status: number | string;
  ok: boolean;
  hasToken: boolean;
  tokenHint?: string;
  lat?: number;
  lng?: number;
  apiBase?: string;
  error?: string;
}): string {
  const hint = input.tokenHint || (input.hasToken ? '(token)' : '(none)');
  return [
    '[errand-ai-native-gps]',
    `hasToken=${input.hasToken}`,
    `status=${input.status}`,
    `ok=${input.ok}`,
    `token=${hint}`,
    input.apiBase ? `api=${input.apiBase}` : '',
    input.lat != null && input.lng != null
      ? `lat=${Number(input.lat).toFixed(5)},lng=${Number(input.lng).toFixed(5)}`
      : '',
    input.error ? `error=${input.error}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatFcmDebugToast(input: {
  source: string;
  opened: boolean;
  offerId?: unknown;
  listingId?: unknown;
}): string {
  return [
    '[errand-ai-fcm]',
    `source=${input.source}`,
    `opened=${input.opened}`,
    input.offerId != null ? `offerId=${String(input.offerId)}` : '',
    input.listingId != null ? `listingId=${String(input.listingId)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
