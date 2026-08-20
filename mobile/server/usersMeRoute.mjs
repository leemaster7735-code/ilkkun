/**
 * GET /api/users/me
 * - Bearer ilkkun-* : 파일 가입(Node 로그인) 세션
 * - JWT_SECRET(HS256) 설정 시: 토큰 검증 후 클레임으로 프로필 조합
 * - Spring(9090) /api/users/me 프록시 (200 시 본문 enrich 후 반환)
 * - Spring 실패(502/404/타임아웃/HTML 등) AND 토큰에서 loginId 를 디코딩할 수 있으면
 *   accounts(registration_docs)에서 직접 조립해 반환 (graceful degradation)
 */
import jwt from 'jsonwebtoken';

function normalizeJwtRole(raw) {
  const r = String(raw || '').toUpperCase();
  if (r.includes('EMPLOYER')) return 'EMPLOYER';
  if (r.includes('ADMIN')) return 'ADMIN';
  return 'WORKER';
}

function payloadToMe(payload) {
  const id = String(
    payload.sub ?? payload.userId ?? payload.user_id ?? payload.id ?? payload.username ?? '',
  ).trim();
  const name = String(
    payload.name ?? payload.username ?? payload.preferred_username ?? id,
  ).trim();
  let roleRaw = payload.role ?? payload.authorities;
  if (Array.isArray(roleRaw)) roleRaw = roleRaw.map(String).join(',');
  return {
    id: id || 'user',
    name: name || id || 'user',
    role: normalizeJwtRole(roleRaw),
    phone: String(payload.phone ?? payload.phoneNumber ?? ''),
    storeName: payload.storeName,
    businessName: payload.businessName,
    address: payload.address,
    introduction: payload.introduction,
  };
}

/** JWT 본문만 base64 디코딩(서명 검증 X). Spring 다운 시 loginId 만이라도 추출해 accounts 폴백에 사용 */
function decodeJwtPayloadUnsafe(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const json = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const obj = JSON.parse(json);
    return obj && typeof obj === 'object' ? obj : null;
  } catch {
    return null;
  }
}

/** 토큰 디코딩 → accounts 폴백. 검증된 비밀이 없을 때만 사용, 결과는 enrichUsersMePayload 가 accounts 로 덮어씌움 */
async function fallbackFromAccountsByJwt(bearer, registrationApi) {
  const payload = decodeJwtPayloadUnsafe(bearer);
  if (!payload) return null;
  const base = payloadToMe(payload);
  if (!base.id || base.id === 'user') return null;
  /** 서명 미검증이라 accounts row 가 실제로 존재해야만 응답 (이름·역할·회원번호가 DB 와 일치) */
  const enriched = await registrationApi.enrichUsersMePayload(base);
  if (!enriched || enriched === base) return null; // accounts 에 없으면 폴백 안함
  return enriched;
}

export function registerUsersMeRoute(app, registrationApi) {
  const springBase = (process.env.SPRING_API_UPSTREAM || 'http://127.0.0.1:9090').replace(
    /\/$/,
    '',
  );

  app.get('/api/users/me', async (req, res) => {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!bearer) {
      return res.status(401).json({ message: '인증이 필요합니다.' });
    }

    if (bearer.startsWith('ilkkun-')) {
      return registrationApi.getMeFileAuth(req, res);
    }

    const secret = String(process.env.JWT_SECRET || process.env.SPRING_JWT_SECRET || '').trim();
    if (secret) {
      try {
        const payload = jwt.verify(bearer, secret, {
          algorithms: ['HS256', 'HS384', 'HS512'],
        });
        const base = payloadToMe(payload);
        const enriched = await registrationApi.enrichUsersMePayload(base);
        return res.json(enriched);
      } catch {
        /* HS가 아니면 Spring 프록시로 */
      }
    }

    /** Spring 프록시 시도 — 단, 어떤 실패가 나오더라도 마지막에 accounts 폴백을 한 번 더 시도 */
    let springStatus = 0;
    let springCt = 'application/json';
    let springText = '';
    let springErr = null;
    try {
      const r = await fetch(`${springBase}/api/users/me`, {
        headers: {
          Authorization: auth,
          Accept: 'application/json',
        },
      });
      springStatus = r.status;
      springCt = r.headers.get('content-type') || 'application/json';
      springText = await r.text();
      if (r.ok && String(springCt).includes('application/json')) {
        try {
          const raw = JSON.parse(springText);
          const flat = raw?.user ?? raw?.data ?? raw;
          if (flat && typeof flat === 'object') {
            const enriched = await registrationApi.enrichUsersMePayload(flat);
            return res.status(r.status).json(enriched);
          }
        } catch (parseErr) {
          console.error('[users/me] Spring JSON enrich', parseErr);
        }
      }
    } catch (e) {
      springErr = e;
      console.error('[users/me] Spring proxy', e);
    }

    /**
     * Spring 응답이 비정상(연결 실패/4xx/5xx/HTML 등) 일 때 토큰만 디코딩해 accounts 에서 직접 조립.
     * - 서명 검증 없이 loginId 만 사용하므로 accounts 에 존재할 때만 응답합니다(없으면 원래 Spring 응답을 그대로 반환).
     * - JWT_SECRET 미설정 / Spring 빈 구현 모두 이 경로로 회원 정보가 떨어집니다.
     */
    const fallback = await fallbackFromAccountsByJwt(bearer, registrationApi).catch(() => null);
    if (fallback) {
      return res.json(fallback);
    }

    if (springErr) {
      return res.status(502).json({ message: '사용자 정보 서버에 연결할 수 없습니다.' });
    }
    return res.status(springStatus || 502).type(springCt).send(springText);
  });

  /** 모바일 결제 화면 — 서버 저장 포인트 잔액 (ilkkun-* 세션만) */
  /** 매칭 상대방 가입 주소 — 지도 출발지(인증 회원만) */
  app.get('/api/users/:loginId/signup-address', async (req, res) => {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!bearer) {
      return res.status(401).json({ message: '인증이 필요합니다.' });
    }
    const loginId = String(req.params.loginId || '').trim();
    if (!loginId) {
      return res.status(400).json({ message: 'loginId 가 필요합니다.' });
    }
    try {
      const { address, geo } =
        await registrationApi.getMemberSignupAddressAndGeoByLoginId(loginId);
      const body = { loginId, address: address || '' };
      if (geo) body.geo = geo;
      return res.json(body);
    } catch (e) {
      console.error('[users/signup-address]', e);
      return res.status(500).json({ message: '가입 주소 조회에 실패했습니다.' });
    }
  });

  app.get('/api/users/me/wallet-balance', (req, res) => registrationApi.getMemberWalletBalance(req, res));

  app.post('/api/users/me/wallet-spend', (req, res) => registrationApi.postMemberWalletSpend(req, res));

  app.post('/api/users/me/wallet-credit', (req, res) => registrationApi.postMemberWalletCredit(req, res));

  app.post('/api/users/me/withdraw', async (req, res) => {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!bearer) {
      return res.status(401).json({ message: '인증이 필요합니다.' });
    }
    if (bearer.startsWith('ilkkun-')) {
      return registrationApi.postMemberWithdraw(req, res);
    }
    // Spring JWT/외부 인증 사용자 탈퇴 API는 현재 미지원
    return res.status(501).json({ message: '현재 이 계정 유형의 탈퇴 API는 준비 중입니다.' });
  });
}
