/**
 * 기사 AI ON 후 서버 워밍업(10초) — 모바일 연산 없이 DB/Node 가 첫 재배차 시점을 결정.
 */

export const ERRAND_AI_ONLINE_WARMUP_MS = 10_000;

/** @type {Map<string, number>} login → online 시작 ms */
const onlineSinceByLogin = new Map();

/** @type {Map<string, ReturnType<typeof setTimeout>>} */
const warmupTimersByLogin = new Map();

/**
 * @param {string} loginId
 * @param {boolean} isOnline
 * @returns {{ newlyOnline: boolean, warmed: boolean, sinceMs: number }}
 */
export function noteDriverOnlineState(loginId, isOnline) {
  const id = String(loginId || '').trim().toLowerCase();
  if (!id) return { newlyOnline: false, warmed: false, sinceMs: 0 };

  if (!isOnline) {
    onlineSinceByLogin.delete(id);
    const t = warmupTimersByLogin.get(id);
    if (t) clearTimeout(t);
    warmupTimersByLogin.delete(id);
    return { newlyOnline: false, warmed: false, sinceMs: 0 };
  }

  const prev = onlineSinceByLogin.get(id);
  if (prev == null) {
    const now = Date.now();
    onlineSinceByLogin.set(id, now);
    return { newlyOnline: true, warmed: false, sinceMs: now };
  }
  return {
    newlyOnline: false,
    warmed: Date.now() - prev >= ERRAND_AI_ONLINE_WARMUP_MS,
    sinceMs: prev,
  };
}

/**
 * 첫 online 후 10초 뒤 한 번 재배차. 이미 타이머가 있으면 좌표만 갱신.
 *
 * 새로 온라인이 된 기사는 이전 배차가 볼 수 없던 **새 후보**이므로 listing 재배차 스로틀을
 * 우회(force)한다. 등록 직후 AI ON 시 「10초 후 배차」가 스킵되던 원인.
 * @param {string} loginId
 * @param {{ lat: number, lng: number, radiusM: number }} pos
 * @param {(pos: { lat: number, lng: number, radiusM: number }, opts?: { force?: boolean, trigger?: string }) => void} scheduleFn
 */
export function scheduleWarmupThenRedispatch(loginId, pos, scheduleFn) {
  const id = String(loginId || '').trim().toLowerCase();
  if (!id || typeof scheduleFn !== 'function') return;

  const since = onlineSinceByLogin.get(id) || Date.now();
  if (!onlineSinceByLogin.has(id)) onlineSinceByLogin.set(id, since);

  const elapsed = Date.now() - since;
  const waitMs = Math.max(0, ERRAND_AI_ONLINE_WARMUP_MS - elapsed);

  const run = () => {
    warmupTimersByLogin.delete(id);
    if (!onlineSinceByLogin.has(id)) return;
    scheduleFn(
      {
        lat: Number(pos.lat),
        lng: Number(pos.lng),
        radiusM: Number(pos.radiusM),
      },
      { force: true, trigger: 'driver_warmup' },
    );
  };

  const prev = warmupTimersByLogin.get(id);
  if (prev) clearTimeout(prev);

  if (waitMs <= 0) {
    run();
    return;
  }

  const timer = setTimeout(run, waitMs);
  if (typeof timer.unref === 'function') timer.unref();
  warmupTimersByLogin.set(id, timer);
}
