/**
 * APK·웹 발열·API 루프 진단 — Logcat/Network 대용 요약.
 * DevTools 또는 `adb shell` 후 WebView 콘솔:
 *   localStorage.setItem('ilkkun_perf_trace', '1'); location.reload();
 * 5초마다 `[ilkkun-perf]` 요약. 키당 10회/5초 초과 시 warn.
 */
const FLAG = 'ilkkun_perf_trace';
const WINDOW_MS = 5_000;
const WARN_PER_WINDOW = 10;

const buckets = new Map<string, number>();
let installed = false;
let flushTimer: ReturnType<typeof setInterval> | null = null;

export function isPerfTraceEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

function flush(): void {
  if (buckets.size === 0) return;
  const parts: string[] = [];
  for (const [key, count] of buckets) {
    parts.push(`${key}=${count}`);
    if (count >= WARN_PER_WINDOW) {
      console.warn(`[ilkkun-perf] HIGH ${count}/${WINDOW_MS / 1000}s — ${key}`);
    }
  }
  console.info('[ilkkun-perf] summary', parts.join(' '));
  buckets.clear();
}

export function tracePerf(kind: string, key: string): void {
  if (!isPerfTraceEnabled()) return;
  const bucket = `${kind}|${key}`;
  buckets.set(bucket, (buckets.get(bucket) || 0) + 1);
}

export function installPerfTrace(): void {
  if (!isPerfTraceEnabled() || installed) return;
  installed = true;
  flushTimer = setInterval(flush, WINDOW_MS);
  console.info('[ilkkun-perf] trace ON — 5s window summaries (disable: localStorage.removeItem("ilkkun_perf_trace"))');
}

export function shutdownPerfTrace(): void {
  if (flushTimer != null) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  installed = false;
  buckets.clear();
}
