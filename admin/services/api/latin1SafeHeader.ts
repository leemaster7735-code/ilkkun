/**
 * Fetch `Headers` 값은 ISO-8859-1(ByteString)만 허용됩니다.
 * 토큰에 한글·스마트따옴표·ZWNBSP 등이 섞이면 요청 전에
 * `Failed to read the 'headers' property ... non ISO-8859-1 code point` 가 납니다.
 */
export function latin1SafeHeaderValue(raw: string): string {
  const t = String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!t) return '';
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c <= 0xff) out += t[i];
  }
  return out.trim();
}
