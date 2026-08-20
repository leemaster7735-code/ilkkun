import { ApiError, GoogleGenAI } from "@google/genai";

const API_KEY = (import.meta.env.VITE_GEMINI_API_KEY ?? "").trim();

/** 시스템 지침은 config.systemInstruction 대신 본문에 포함 (SDK/모델 조합 호환성) */
const SYSTEM_SUPPORT = `당신은 '일꾼' 서비스 고객지원 AI입니다.
- 사용자의 짧은 질문에는 1~3문장으로 명확히 한국어로 답합니다.
- 구인·구직 매칭, 가입·승인, 앱 사용 안내 등 실무 위주로 도와주세요.
- 사진이 첨부되면 화면에 보이는 내용을 바탕으로 가능한 범위에서 안내하세요. 개인정보·민감 추측은 하지 마세요.
- 불확실하면 상담원 연결 또는 고객센터 안내를 권합니다.`;

const MODEL_FALLBACKS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"] as const;

function resolveModelIds(): string[] {
  const primary = (import.meta.env.VITE_GEMINI_MODEL ?? "").trim();
  const ordered = primary ? [primary, ...MODEL_FALLBACKS] : [...MODEL_FALLBACKS];
  return [...new Set(ordered)];
}

let _ai: GoogleGenAI | null = null;

function getAi(): GoogleGenAI | null {
  if (!API_KEY) return null;
  if (!_ai) _ai = new GoogleGenAI({ apiKey: API_KEY });
  return _ai;
}

function userFacingFromError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return "요청이 많아 잠시 후 다시 시도해 주세요.";
    if (err.status === 403) return "API 키가 거부되었습니다. Google AI Studio에서 키와 API 제한(HTTP 리퍼러 등)을 확인해 주세요.";
    if (err.status === 400) return "요청이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.";
    if (err.status === 404) return "모델을 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.";
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/API key|API_KEY|401|PERMISSION_DENIED/i.test(msg)) {
    return "API 키를 확인해 주세요. (Google AI Studio · aistudio.google.com/apikey)";
  }
  return "상담 연결에 문제가 있습니다. 잠시 후 다시 시도하거나 고객센터로 문의해 주세요.";
}

/** data URL에서 mime / base64(payload) 분리 */
function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
}

type GenResponse = Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>;

function extractReplyText(response: GenResponse): string | null {
  const text = response.text?.trim();
  if (text) return text;
  const anyResp = response as { promptFeedback?: { blockReason?: string } };
  const br = anyResp.promptFeedback?.blockReason;
  if (br) {
    return `메시지가 정책에 의해 처리되지 않았습니다. 표현을 바꿔 다시 시도해 주세요.`;
  }
  return null;
}

/**
 * 고객지원 채팅: 텍스트(이모지 포함) + 선택적 이미지(다중) → AI 답변
 */
export async function generateAiSupportReply(userText: string, imageDataUrls: string[] = []): Promise<string> {
  const ai = getAi();
  if (!ai) {
    return "AI 상담을 쓰려면 관리자 .env에 VITE_GEMINI_API_KEY를 넣고 npm run build 후 배포해 주세요. (키 발급: aistudio.google.com/apikey · 프로젝트 번호만으로는 연결되지 않습니다.)";
  }

  const trimmed = userText.trim();
  const hasImages = imageDataUrls.length > 0;
  if (!trimmed && !hasImages) {
    return "메시지를 입력하거나 사진을 첨부해 주세요.";
  }

  const displayPrompt = trimmed || "(사진만 첨부됨, 사진 내용을 보고 안내해 주세요.)";

  const combinedText = `${SYSTEM_SUPPORT}\n\n---\n\n사용자 메시지:\n${displayPrompt}`;

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: combinedText }];

  for (const url of imageDataUrls.slice(0, 6)) {
    const parsed = parseDataUrl(url);
    if (parsed) {
      parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    }
  }

  const models = resolveModelIds();
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          temperature: 0.65,
        },
      });

      const reply = extractReplyText(response);
      if (reply) return reply;

      return "응답을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    } catch (err) {
      lastError = err;
      console.error(`AI support chat error (model=${model}):`, err);
    }
  }

  console.error("AI support chat: all models failed", lastError);
  return userFacingFromError(lastError);
}

/** @deprecated 내부에서 generateAiSupportReply 사용 권장 */
export const generateAiChatResponse = async (userMessage: string): Promise<string> => {
  return generateAiSupportReply(userMessage, []);
};
