import { GoogleGenAI } from "@google/genai";
import { UserRole } from "../../types";

/**
 * ✅ 개발 안전장치
 * - API 키가 없으면 앱 부팅이 죽지 않도록 Gemini 호출만 비활성화
 * - 키는 Vite(.env)에서는 VITE_GEMINI_API_KEY 로 받습니다.
 */
const API_KEY = ((import.meta as any)?.env?.VITE_GEMINI_API_KEY || "").trim();

let _ai: GoogleGenAI | null = null;
function getAi(): GoogleGenAI | null {
  if (!API_KEY) return null;
  if (!_ai) _ai = new GoogleGenAI({ apiKey: API_KEY });
  return _ai;
}

/** 키 없을 때 반환할 간단 템플릿 */
function fallback(role: UserRole, keywords: string) {
  const clean = (keywords || "").trim();
  if (role === UserRole.WORKER) {
    return `안녕하세요. ${clean ? `(${clean}) ` : ""}성실하게 근무하며 약속을 지키는 일꾼입니다.`;
  }
  return `안녕하세요. ${clean ? `(${clean}) ` : ""}함께 오래 일할 수 있는 성실한 인재를 찾고 있습니다.`;
}

/**
 * AI 기반 자기소개서 생성 서비스
 */
export const fetchAiIntroduction = async (
  role: UserRole,
  keywords: string,
  signal?: AbortSignal
): Promise<string> => {
  const ai = getAi();
  if (!ai) return fallback(role, keywords);

  try {
    const systemInstruction = role === UserRole.WORKER
      ? "당신은 신뢰감 있는 구직자를 위한 전문 커리어 코치입니다. 한국어로 답변하세요."
      : "당신은 따뜻하고 신뢰감 있는 매장 운영 전문가입니다. 한국어로 답변하세요.";

    const prompt = `키워드: "${keywords}". 위 키워드를 사용해 2문장 내외의 매력적인 자기소개를 작성하세요.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    if (signal?.aborted) throw new Error("Request aborted");

    return response.text?.trim() || fallback(role, keywords);
  } catch (error: any) {
    if (error?.name === "AbortError" || error?.message === "Request aborted") {
      console.log("AI request was cancelled");
      return "";
    }
    console.error("Gemini API Error:", error);
    return fallback(role, keywords);
  }
};
