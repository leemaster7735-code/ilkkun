/**
 * `fetch` 의 `init.headers` 가 `Headers` 인스턴스일 때 `{ ...obj, ...headers }` 는
 * 키가 복사되지 않아 `Authorization` 이 빠지는 경우가 있습니다. 항상 Record 로 병합합니다.
 */
export function mergeFetchHeaderRecords(
  base: Record<string, string>,
  extra?: HeadersInit,
): Record<string, string> {
  const out: Record<string, string> = { ...base };
  if (extra == null) return out;
  if (typeof Headers !== 'undefined' && extra instanceof Headers) {
    extra.forEach((value, key) => {
      const v = String(value ?? '').trim();
      if (v) out[key] = v;
    });
    return out;
  }
  if (Array.isArray(extra)) {
    for (const pair of extra) {
      const k = String(pair[0] ?? '').trim();
      const v = String(pair[1] ?? '').trim();
      if (k && v) out[k] = v;
    }
    return out;
  }
  const o = extra as Record<string, string>;
  for (const k of Object.keys(o)) {
    const v = String(o[k] ?? '').trim();
    if (v) out[k] = v;
  }
  return out;
}
