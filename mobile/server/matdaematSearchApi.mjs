/**
 * 맛대맛 — AI 주문 검색 백엔드 API.
 *
 * 사용자의 자연어 입력(예: "근처 평점 높은 피자 추천")을 Gemini 로 분석해
 * { food_name, sort_order } 를 구조화 JSON 으로 추출한 뒤,
 * DB 더미 함수 searchStores(food_name, sort_order) 를 호출해 상점 목록을 돌려준다.
 *
 * - 라이브러리: @google/genai (이미 설치된 공식 SDK. 구버전 google-generative-ai 대체)
 * - API Key: .env 의 GEMINI_API_KEY (서버) 에서 로드 (loadIlkkunEnvFiles → mobile/.env)
 *
 * 사용 1) 메인 서버에 통합:  app.use('/api/matdaemat', createMatdaematSearchRouter())
 * 사용 2) 단독 실행(server.js 대용):  node server/matdaematSearchApi.mjs   (기본 PORT 8899)
 *   요청 예) POST /api/matdaemat/search  { "query": "평점 높은 피자집 찾아줘" }
 */
import express from 'express';
import cors from 'cors';
import { GoogleGenAI, Type } from '@google/genai';
import { loadIlkkunEnvFiles } from './lib/envLoader.mjs';

loadIlkkunEnvFiles();

/** 정렬 기준 — Gemini 가 이 중 하나로 분류 */
export const SORT_ORDERS = ['rating', 'distance', 'price', 'eta', 'review'];
const DEFAULT_SORT = 'rating';

/* ───────────────────────── DB 더미 ───────────────────────── */

const DUMMY_DB = [
  { id: 'pz1', name: '나폴리 화덕피자', food: '피자', rating: 4.9, distanceKm: 0.7, price: 18900, etaMin: 28, reviews: 2310 },
  { id: 'pz2', name: '슈퍼 페퍼로니', food: '피자', rating: 4.8, distanceKm: 1.4, price: 21500, etaMin: 32, reviews: 1875 },
  { id: 'pz3', name: '치즈 인 더 스카이', food: '피자', rating: 4.7, distanceKm: 0.9, price: 23900, etaMin: 25, reviews: 1340 },
  { id: 'ck1', name: '바삭 치킨하우스', food: '치킨', rating: 4.9, distanceKm: 1.1, price: 19000, etaMin: 30, reviews: 980 },
  { id: 'ck2', name: '불꽃 양념치킨', food: '치킨', rating: 4.6, distanceKm: 2.0, price: 20000, etaMin: 35, reviews: 642 },
];

const SORT_COMPARATORS = {
  rating: (a, b) => b.rating - a.rating,
  distance: (a, b) => a.distanceKm - b.distanceKm,
  price: (a, b) => a.price - b.price,
  eta: (a, b) => a.etaMin - b.etaMin,
  review: (a, b) => b.reviews - a.reviews,
};

/**
 * DB 조회 더미 — 실제로는 PostgreSQL 등에서 food_name 필터 + sort_order 정렬로 조회.
 * 여기서는 메모리 데이터로 동일 계약(시그니처)만 충족한다.
 */
export function searchStores(foodName, sortOrder = DEFAULT_SORT) {
  const food = String(foodName || '').trim();
  const order = SORT_ORDERS.includes(sortOrder) ? sortOrder : DEFAULT_SORT;
  const rows = food
    ? DUMMY_DB.filter((s) => s.food.includes(food) || food.includes(s.food))
    : [...DUMMY_DB];
  return rows.sort(SORT_COMPARATORS[order]);
}

/* ───────────────────────── Gemini 분석 ───────────────────────── */

const MODEL = 'gemini-3-flash-preview';

let _ai = null;
function getAi() {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!_ai) _ai = new GoogleGenAI({ apiKey });
  return _ai;
}

/** 키 없거나 호출 실패 시 — 단순 규칙 기반 백업 분석 */
function fallbackAnalyze(query) {
  const q = String(query || '');
  let sort_order = DEFAULT_SORT;
  if (/가까|근처|거리|가깝/.test(q)) sort_order = 'distance';
  else if (/싸|저렴|가격|최저/.test(q)) sort_order = 'price';
  else if (/빠르|빨리|배달.*빠|시간/.test(q)) sort_order = 'eta';
  else if (/리뷰|후기/.test(q)) sort_order = 'review';

  if (/비비큐|bbq/i.test(q)) {
    return { food_name: '', store_name: 'bbq', sort_order, _source: 'fallback' };
  }

  const storeM = q.match(/([가-힣A-Za-z0-9]{2,24})\s*(에서|치킨|피자|주문|배달|시켜|먹)/);
  if (storeM?.[1] && !/(피자|치킨|야식|음식|메뉴)/.test(storeM[1])) {
    return { food_name: '', store_name: storeM[1].trim(), sort_order, _source: 'fallback' };
  }

  const m = q.match(/(피자|치킨|중국|중식|한식|분식|일식|버거|족발|보쌈|초밥|회|커피|디저트)\S*/);
  const food_name = m ? m[1] : q.trim().split(/\s+/)[0] || '';
  return { food_name, store_name: '', sort_order, _source: 'fallback' };
}

/**
 * 사용자 입력 → { food_name, sort_order } 구조화 추출.
 * @param {string} query 자연어 주문 검색 입력
 */
export async function analyzeOrderQuery(query) {
  const ai = getAi();
  if (!ai) return fallbackAnalyze(query);

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: String(query || ''),
      config: {
        systemInstruction:
          '너는 음식 배달 주문 검색어 분석기다. 사용자의 한국어 입력에서 ' +
          '주문하려는 음식 종류(food_name), 상호명(store_name), 원하는 정렬 기준(sort_order)을 추출한다. ' +
          "sort_order 는 rating(평점), distance(거리), price(가격), eta(배달시간), review(리뷰수) 중 하나. " +
          '명시가 없으면 rating 을 사용한다. ' +
          '상호명을 찾으면 store_name 에 영문·한글 그대로 넣고 food_name 은 빈 문자열로 둔다. ' +
          '예: "비비큐에서 치킨" → store_name "bbq" 또는 "비비큐". ' +
          '음식 카테고리만 있으면 food_name 에 핵심 음식명 한 단어(한국어)로 답한다.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            food_name: { type: Type.STRING, description: '핵심 음식명 (예: 피자, 치킨)' },
            store_name: { type: Type.STRING, description: '상호명 (예: bbq, 나폴리 화덕피자)' },
            sort_order: { type: Type.STRING, enum: SORT_ORDERS, description: '정렬 기준' },
          },
          required: ['food_name', 'sort_order'],
        },
        temperature: 0,
      },
    });

    const text = (response.text || '').trim();
    const parsed = JSON.parse(text);
    return {
      food_name: String(parsed.food_name || '').trim(),
      store_name: String(parsed.store_name || '').trim(),
      sort_order: SORT_ORDERS.includes(parsed.sort_order) ? parsed.sort_order : DEFAULT_SORT,
      _source: 'gemini',
    };
  } catch (err) {
    console.warn('[matdaemat-search] Gemini 분석 실패 → fallback', err?.message || err);
    return fallbackAnalyze(query);
  }
}

/* ───────────────────────── Express 라우터 ───────────────────────── */

export function createMatdaematSearchRouter() {
  const router = express.Router();

  // POST /api/matdaemat/search  { query: "평점 높은 피자집" }
  router.post('/search', async (req, res) => {
    const query = String(req.body?.query || req.body?.input || '').trim();
    if (!query) {
      return res.status(400).json({ ok: false, message: 'query 가 필요합니다.' });
    }
    try {
      const analysis = await analyzeOrderQuery(query);
      const stores = analysis.store_name
        ? searchStores(analysis.store_name, analysis.sort_order)
        : searchStores(analysis.food_name, analysis.sort_order);
      return res.json({
        ok: true,
        query,
        analysis: {
          food_name: analysis.food_name,
          store_name: analysis.store_name || '',
          sort_order: analysis.sort_order,
        },
        source: analysis._source,
        count: stores.length,
        stores,
      });
    } catch (err) {
      console.error('[matdaemat-search] error', err);
      return res.status(500).json({ ok: false, message: '검색 처리 중 오류가 발생했습니다.' });
    }
  });

  // GET /api/matdaemat/health
  router.get('/health', (_req, res) => {
    res.json({ ok: true, gemini: Boolean(getAi()), model: MODEL });
  });

  return router;
}

/* ───────────────────────── 단독 실행 (server.js 대용) ───────────────────────── */

const isDirectRun = (() => {
  try {
    const thisFile = new URL(import.meta.url).pathname;
    const invoked = process.argv[1] ? new URL(`file://${process.argv[1]}`).pathname : '';
    return thisFile.endsWith(invoked.split(/[/\\]/).pop() || '\u0000');
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/matdaemat', createMatdaematSearchRouter());

  const PORT = Number(process.env.MATDAEMAT_PORT || 8899);
  app.listen(PORT, () => {
    const hasKey = Boolean(getAi());
    console.log(`[matdaemat-search] listening on http://127.0.0.1:${PORT}`);
    console.log(`[matdaemat-search] Gemini ${hasKey ? '활성(.env GEMINI_API_KEY)' : '비활성 → 규칙 기반 fallback'}`);
    console.log(`[matdaemat-search] POST /api/matdaemat/search  { "query": "평점 높은 피자집" }`);
  });
}
