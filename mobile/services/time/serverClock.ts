/**
 * 서버 시계 오프셋 보정 — 기기(APK/브라우저) 로컬 시계가 어긋나면
 * 매칭 30분 카운트다운이 화면(모바일 웹·앱·PC관리자)마다 다르게 보인다.
 *
 * 서버 응답의 `serverTime`(본문 ISO) 또는 HTTP `Date` 헤더로부터 오프셋을 학습해
 * `serverNow()` 를 "현재 시각"의 SSOT 로 사용하면, 기기 시계 편차와 무관하게
 * 모든 화면의 잔여 시간이 서버 기준으로 동일하게 계산된다.
 */
let offsetMs = 0;
let learned = false;

/** 서버 epoch(ms) 를 받아 로컬 시계와의 오프셋 학습 */
export function noteServerEpochMs(serverEpochMs: number): void {
  if (!Number.isFinite(serverEpochMs) || serverEpochMs <= 0) return;
  const skew = serverEpochMs - Date.now();
  // 왕복 지연(수백 ms)은 30분 카운트다운에 무의미 → 최신값을 그대로 사용.
  // 명백한 이상치(±24h 초과)는 파싱 오류로 보고 무시.
  if (Math.abs(skew) > 24 * 60 * 60 * 1000) return;
  offsetMs = skew;
  learned = true;
}

/** 서버 시각 ISO 문자열(본문 serverTime · Date 헤더) 로부터 오프셋 학습 */
export function noteServerTimeIso(iso: unknown): void {
  if (typeof iso !== 'string' || !iso) return;
  const ms = Date.parse(iso);
  if (Number.isFinite(ms) && ms > 0) noteServerEpochMs(ms);
}

export function getServerClockOffsetMs(): number {
  return learned ? offsetMs : 0;
}

/** 서버 기준 현재 시각(ms). 오프셋 미학습 시 로컬 Date.now() 로 폴백. */
export function serverNow(): number {
  return Date.now() + (learned ? offsetMs : 0);
}
