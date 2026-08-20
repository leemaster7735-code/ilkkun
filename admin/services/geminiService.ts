import { GoogleGenAI } from "@google/genai";
import { UserRole } from "../types";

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

/** 키가 없을 때도 UI가 계속 동작하도록, 간단한 템플릿 소개를 반환 */
function fallbackIntroduction(role: UserRole, keywords: string): string {
  const clean = (keywords || "").trim();
  if (role === UserRole.WORKER) {
    return `안녕하세요. ${clean ? `(${clean}) ` : ""}성실함과 책임감을 바탕으로 맡은 일을 끝까지 해내는 일꾼입니다.`;
  }
  return `안녕하세요. ${clean ? `(${clean}) ` : ""}믿을 수 있는 서비스로 함께 성장할 파트너를 찾고 있습니다.`;
}

export const generateIntroduction = async (role: UserRole, keywords: string): Promise<string> => {
  const ai = getAi();
  if (!ai) return fallbackIntroduction(role, keywords);

  try {
    const prompt = role === UserRole.WORKER
      ? `다음 키워드를 사용하여 한국 구직자를 위한 짧고 전문적이며 매력적인 2문장 자기소개를 작성해 주세요. 키워드: "${keywords}". 톤: 신뢰감 있는, 성실한. 반드시 한국어로 작성하세요.`
      : `다음 키워드를 사용하여 한국 고용주(사장님)를 위한 짧고 전문적인 2문장 회사/가게 소개를 작성해 주세요. 키워드: "${keywords}". 톤: 신뢰할 수 있는, 환영하는. 반드시 한국어로 작성하세요.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });

    return response.text?.trim() || fallbackIntroduction(role, keywords);
  } catch (error) {
    console.error("Gemini API Error:", error);
    return fallbackIntroduction(role, keywords);
  }
};
