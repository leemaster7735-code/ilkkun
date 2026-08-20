import { GoogleGenAI } from "@google/genai";

const API_KEY = ((import.meta as any)?.env?.VITE_GEMINI_API_KEY || "").trim();

let _ai: GoogleGenAI | null = null;

function getAi(): GoogleGenAI | null {
  if (!API_KEY) return null;
  if (!_ai) _ai = new GoogleGenAI({ apiKey: API_KEY });
  return _ai;
}

/**
 * Gemini API를 활용하여 오디오(음성) Blob 데이터를 한국어 텍스트로 변환(STT)합니다.
 */
export const transcribeAudioWithGemini = async (audioBlob: Blob): Promise<string> => {
  const ai = getAi();
  if (!ai) {
    throw new Error("Gemini API Key가 설정되지 않았습니다. (.env의 VITE_GEMINI_API_KEY 확인)");
  }

  // Blob -> Base64 변환
  const arrayBuffer = await audioBlob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  // 청크 단위로 처리해 Maximum call stack size exceeded 방지 (대형 파일 대응)
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
  }
  const base64Audio = btoa(binary);

  const mimeType = audioBlob.type || "audio/webm";

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash", // 최신 STT/멀티모달 대응 빠르고 가벼운 모델
      contents: [
        {
          role: "user",
          parts: [
            { text: "사용자가 말하는 한국어 음성입니다. 오직 들리는 내용만 정확하게 한국어 텍스트로 변환해 주세요. 추가적인 설명이나 인사말, 마크다운 없이 말한 내용의 텍스트만 출력하세요." },
            {
              inlineData: {
                data: base64Audio,
                mimeType,
              }
            }
          ]
        }
      ]
    });

    return response.text?.trim() || "";
  } catch (error) {
    console.error("Gemini STT Error:", error);
    // fallback to older model if 2.0 is not available
    try {
      const responseFallback = await ai.models.generateContent({
        model: "gemini-1.5-flash", 
        contents: [
          {
            role: "user",
            parts: [
              { text: "한국어 음성을 텍스트로 변환해 주세요. 추가 설명 없이 변환된 텍스트만 출력하세요." },
              {
                inlineData: {
                  data: base64Audio,
                  mimeType,
                }
              }
            ]
          }
        ]
      });
      return responseFallback.text?.trim() || "";
    } catch (fallbackErr) {
      console.error("Gemini STT Fallback Error:", fallbackErr);
      throw fallbackErr;
    }
  }
};
