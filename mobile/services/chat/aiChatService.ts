import { GoogleGenAI } from "@google/genai";

// ✅ 개발용 안전장치
// - API 키가 없으면 앱 부팅이 죽지 않도록 AI 기능만 비활성화
// - Vite 브라우저 환경에서는 process.env가 아니라 import.meta.env를 사용
const API_KEY = (import.meta as any)?.env?.VITE_GEMINI_API_KEY as string | undefined;

let _ai: GoogleGenAI | null = null;

function getAi(): GoogleGenAI | null {
  const key = (API_KEY || "").trim();
  if (!key) return null;
  if (!_ai) _ai = new GoogleGenAI({ apiKey: key });
  return _ai;
}

/**
 * 사용자 질문에 대한 AI 전문 상담원 답변 생성
 */
export const generateAiChatResponse = async (userMessage: string): Promise<string> => {
  const ai = getAi();

  // ✅ 키가 없으면 개발용으로 AI만 비활성화 (앱은 정상 실행)
  if (!ai) {
    return "AI 상담 기능이 현재 비활성화되어 있습니다. (VITE_GEMINI_API_KEY 미설정)";
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: userMessage,
      config: {
        systemInstruction:
          "당신은 '일꾼' 서비스의 친절한 AI 전문 상담원입니다. 구인구직 매칭, 가입 신청 승인 안내 등을 전문적으로 도와주세요. 답변은 2문장 이내로 짧고 명확하게 한국어로 하세요.",
        temperature: 0.7,
      },
    });

    return (
      response.text?.trim() ||
      "죄송합니다. 현재 상담이 지연되고 있습니다. 잠시 후 다시 문의해주세요."
    );
  } catch (error) {
    console.error("AI Chat Error:", error);
    return "상담원 연결이 원활하지 않습니다. 고객센터(1588-0000)로 문의 부탁드립니다.";
  }
};
