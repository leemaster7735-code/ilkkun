import { GoogleGenAI } from '@google/genai';

const pickKey = (raw: string): string => {
  const s = String(raw || '').trim();
  if (!s || s.includes('<<<')) return '';
  return s;
};

const getHtmlInjectedGeminiKey = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const w = window as unknown as { __ILKKUN_GEMINI_API_KEY__?: string };
    return pickKey(String(w.__ILKKUN_GEMINI_API_KEY__ || ''));
  } catch {
    return '';
  }
};

const getApiKey = (): string => {
  const viteKey = pickKey(String((import.meta as any)?.env?.VITE_GEMINI_API_KEY || ''));
  const htmlKey = getHtmlInjectedGeminiKey();
  const processGeminiKey = pickKey(String((process as any)?.env?.GEMINI_API_KEY || ''));
  const processApiKey = pickKey(String((process as any)?.env?.API_KEY || ''));
  let lsKey = '';
  if (typeof window !== 'undefined') {
    try {
      const a = pickKey(String(window.localStorage.getItem('VITE_GEMINI_API_KEY') || ''));
      const b = pickKey(String(window.localStorage.getItem('ilkkun_gemini_api_key') || ''));
      lsKey = a || b;
    } catch {
      lsKey = '';
    }
  }
  // vite 번들·import.meta가 비어도 index.html 주입 키로 동작 (카카오 키와 동일 패턴)
  return viteKey || htmlKey || processGeminiKey || processApiKey || lsKey || '';
};

let _ai: GoogleGenAI | null = null;
let _aiKeyUsed = '';
const getAi = () => {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  if (!_ai || _aiKeyUsed !== apiKey) {
    _ai = new GoogleGenAI({ apiKey });
    _aiKeyUsed = apiKey;
  }
  return _ai;
};

const sanitizeProductName = (raw: string): string => {
  const cleaned = String(raw || '')
    .replace(/["'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 40);
};

const parseDataUrl = (dataUrl: string): { mimeType: string; data: string } | null => {
  const match = String(dataUrl || '').match(/^data:(.+?);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
};

/** SDK 응답에서 본문 텍스트 추출(candidates 폴백) */
const extractGenContentText = (res: unknown): string => {
  if (res == null || typeof res !== 'object') return '';
  const r = res as { text?: string; candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  try {
    const direct = r.text;
    if (typeof direct === 'string' && direct.trim()) return direct.trim();
  } catch {
    /* getter 예외 무시 */
  }
  const parts = r.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
};

/** WebP 등은 일부 환경에서 비전 API가 불안정할 수 있어 JPEG data URL로 통일 */
const normalizeToJpegDataUrl = (dataUrl: string): Promise<string> => {
  if (!dataUrl.includes('image/webp')) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.min(img.naturalWidth || img.width, 1280);
        const h = Math.min(img.naturalHeight || img.height, 1280);
        const scale = Math.min(1, w / (img.naturalWidth || 1), h / (img.naturalHeight || 1));
        const cw = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
        const ch = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
};

/** REST 직접 호출(SDK가 빈 텍스트를 줄 때 폴백). 브라우저 CORS가 막으면 실패할 수 있음. */
const inferProductNameViaRest = async (
  apiKey: string,
  mimeType: string,
  base64Data: string,
  promptText: string,
): Promise<string> => {
  const models = ['gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'];
  const body = {
    contents: [
      {
        parts: [{ text: promptText }, { inline_data: { mime_type: mimeType, data: base64Data } }],
      },
    ],
  };
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!resp.ok) {
        console.warn('[inferProductNameViaRest]', model, json?.error?.message || resp.status);
        continue;
      }
      const parts = json.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts) ? parts.map((p) => p?.text || '').join('').trim() : '';
      if (text) return text;
    } catch (e) {
      console.warn('[inferProductNameViaRest] fetch', model, e);
    }
  }
  return '';
};

export type ProductNameInferenceResult = {
  name: string | null;
  reason?: 'no_api_key' | 'invalid_image' | 'api_error';
};

export const inferProductNameFromImage = async (dataUrl: string): Promise<ProductNameInferenceResult> => {
  const apiKey = getApiKey();
  const normalizedUrl = await normalizeToJpegDataUrl(String(dataUrl || ''));
  const parsed = parseDataUrl(normalizedUrl);
  if (!apiKey) return { name: null, reason: 'no_api_key' };
  if (!parsed) return { name: null, reason: 'invalid_image' };

  const promptText =
    '이 사진의 판매 제품명을 한국어로 1개만 추천해 주세요. 브랜드/모델이 보이면 포함해 주세요. ' +
    '반드시 제품명 텍스트만 반환하고, 설명/문장/기호는 제외하세요. 최대 20자.';

  const trySanitize = (raw: string) => sanitizeProductName(raw);
  const ai = getAi();
  const modelsSdk = [
    'gemini-2.0-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-1.5-flash',
    'gemini-2.5-pro',
  ];

  const inlineMime = (() => {
    const m = String(parsed.mimeType || '').split(';')[0].trim().toLowerCase();
    if (m === 'image/png') return 'image/png';
    return 'image/jpeg';
  })();

  if (ai) {
    for (const model of modelsSdk) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: promptText },
                { inlineData: { mimeType: inlineMime, data: parsed.data } },
              ],
            },
          ],
        });
        const raw = extractGenContentText(response);
        const name = trySanitize(raw);
        if (name) return { name };
      } catch (e) {
        console.warn('[inferProductNameFromImage] sdk', model, e);
      }
    }
  }

  try {
    const mimeForRest =
      String(parsed.mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase() || 'image/jpeg';
    const restRaw = await inferProductNameViaRest(apiKey, mimeForRest, parsed.data, promptText);
    const name = trySanitize(restRaw);
    if (name) return { name };
  } catch (e) {
    console.error('[inferProductNameFromImage] rest', e);
  }

  return { name: null, reason: 'api_error' };
};
