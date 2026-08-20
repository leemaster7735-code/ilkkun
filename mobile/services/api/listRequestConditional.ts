import { normalizeEtagForCompare } from './httpCacheMeta';

/** listSigV1 → RFC 7232 ETag (X-List-Sig 와 동일 지문) */
export function formatListIfNoneMatch(sig: string | null | undefined): string | undefined {
  const s = String(sig ?? '').trim();
  if (!s) return undefined;
  return `"${s.replace(/"/g, '')}"`;
}

/** 응답 ETag 또는 X-List-Sig → listSigV1 */
export function readListSigFromResponseHeaders(headers: Headers): string | null {
  const xs = String(headers.get('X-List-Sig') || '').trim();
  if (xs) return xs;
  const etag = normalizeEtagForCompare(headers.get('ETag'));
  return etag || null;
}
