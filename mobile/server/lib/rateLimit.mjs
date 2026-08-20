/**
 * API 쓰기·도배 방어 — 외부 패키지 없이 인메모리 Rate Limit.
 * (배포 zip 에 node_modules 가 없어도 서버가 기동되도록)
 *
 * env:
 *   ILKKUN_RATE_LIMIT_WRITE_MAX   — /api 쓰기 공통 (기본 80 / 10분)
 *   ILKKUN_RATE_LIMIT_CREATE_MAX  — 글 등록·매칭 신청 강화 (기본 25 / 10분)
 *   ILKKUN_RATE_LIMIT_AUTH_MAX    — 로그인·가입 (기본 40 / 15분)
 *   ILKKUN_RATE_LIMIT_WINDOW_MS   — 쓰기 창 크기 ms (기본 600000)
 */

import { createHash } from 'node:crypto';

/**
 * 버킷 키 — 로그인 세션이 있으면 **세션 단위**, 없으면 IP 단위.
 * 통신사 NAT·회사 공용 IP 뒤에서 동시 접속자가 많을 때 서로의 한도를 갉아먹어
 * 정상 사용자가 429 를 맞는 문제를 막는다(토큰은 해시만 보관).
 */
function bucketKey(req) {
  const auth = String(req.headers?.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (token.length >= 8) {
    const h = createHash('sha1').update(token).digest('base64url').slice(0, 16);
    return `s:${h}`;
  }
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  return `ip:${ip}`;
}

function windowMsDefault() {
  const n = parseInt(String(process.env.ILKKUN_RATE_LIMIT_WINDOW_MS || '').trim(), 10);
  return Number.isFinite(n) && n >= 60_000 ? n : 10 * 60 * 1000;
}

function maxFromEnv(key, fallback) {
  const n = parseInt(String(process.env[key] || '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const BUCKET_MAX = 20_000;

const writeMessage = {
  ok: false,
  message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
};

/**
 * @param {{ windowMs: number, max: number, skip?: (req: import('express').Request) => boolean }} opts
 * @returns {import('express').RequestHandler}
 */
function createMemoryRateLimit(opts) {
  const windowMs = opts.windowMs;
  const max = opts.max;
  /** @type {Map<string, { resetAt: number, count: number }>} */
  const buckets = new Map();
  let lastSweep = Date.now();

  function sweep(now, force = false) {
    if (!force && now - lastSweep < Math.min(60_000, windowMs)) return;
    lastSweep = now;
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }

  /** 무작위 토큰·IP 폭주로 Map 이 무한히 커지지 않게 상한 유지 */
  function enforceCap(now) {
    if (buckets.size <= BUCKET_MAX) return;
    sweep(now, true);
    if (buckets.size <= BUCKET_MAX) return;
    const drop = buckets.size - BUCKET_MAX;
    let i = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      if (++i >= drop) break;
    }
  }

  return function memoryRateLimit(req, res, next) {
    try {
      if (typeof opts.skip === 'function' && opts.skip(req)) return next();
      const now = Date.now();
      sweep(now);
      const key = `${bucketKey(req)}:${req.baseUrl || ''}`;
      let slot = buckets.get(key);
      if (!slot || slot.resetAt <= now) {
        slot = { resetAt: now + windowMs, count: 0 };
        buckets.set(key, slot);
        enforceCap(now);
      }
      slot.count += 1;
      const remaining = Math.max(0, max - slot.count);
      res.setHeader('RateLimit-Limit', String(max));
      res.setHeader('RateLimit-Remaining', String(remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(slot.resetAt / 1000)));
      if (slot.count > max) {
        const retrySec = Math.max(1, Math.ceil((slot.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json(writeMessage);
      }
      return next();
    } catch {
      return next();
    }
  };
}

function skipSafeMethods(req) {
  const m = String(req.method || '').toUpperCase();
  return m === 'GET' || m === 'HEAD' || m === 'OPTIONS';
}

/** 모든 /api 쓰기 메서드 공통 */
export const apiWriteRateLimit = createMemoryRateLimit({
  windowMs: windowMsDefault(),
  max: maxFromEnv('ILKKUN_RATE_LIMIT_WRITE_MAX', 80),
  skip: skipSafeMethods,
});

/** 글 등록·매칭 등 남용 경로 강화 */
export const listingMutateRateLimit = createMemoryRateLimit({
  windowMs: windowMsDefault(),
  max: maxFromEnv('ILKKUN_RATE_LIMIT_CREATE_MAX', 25),
  skip: skipSafeMethods,
});

/** 로그인·OTP 등 인증 엔드포인트 */
export const authRateLimit = createMemoryRateLimit({
  windowMs: 15 * 60 * 1000,
  max: maxFromEnv('ILKKUN_RATE_LIMIT_AUTH_MAX', 40),
});
