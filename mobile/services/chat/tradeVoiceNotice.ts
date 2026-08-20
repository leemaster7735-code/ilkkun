/** 일꾼 거래 채팅 미읽음 음성 알림: (1) localStorage 녹음/캡처 (2) public/sounds 파일 (3) TTS */

const SAVED_KEY = 'ilkkun_trade_voice_notice_data_url';
const PHRASE = '일꾼메세지가 있습니다';
/** `public/sounds/ilkkun-trade-notice.mp3` 를 두면 우선 재생 (로컬 파일로 “저장된 음성” 대체 가능) */
const OPTIONAL_PUBLIC_MP3 = '/sounds/ilkkun-trade-notice.mp3';

export function setSavedTradeVoiceNoticeDataUrl(dataUrl: string | null) {
  try {
    if (!dataUrl) localStorage.removeItem(SAVED_KEY);
    else localStorage.setItem(SAVED_KEY, dataUrl);
  } catch {
    /* ignore */
  }
}

export function getSavedTradeVoiceNoticeDataUrl(): string | null {
  try {
    const u = localStorage.getItem(SAVED_KEY);
    return u && u.startsWith('data:') ? u : null;
  } catch {
    return null;
  }
}

function playAudioFromUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.onended = () => resolve();
    a.onerror = () => resolve();
    void a.play().catch(() => resolve());
  });
}

/** 파일 없거나 재생 실패 시 false */
function tryPlayUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const a = new Audio(url);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    a.onended = () => finish(true);
    a.onerror = () => finish(false);
    void a.play().then(() => {}).catch(() => finish(false));
  });
}

/** 미읽음이 있을 때만 호출. 저장 음성 → speechSynthesis 순 */
export async function playTradeMessageVoiceNotice(): Promise<void> {
  const saved = getSavedTradeVoiceNoticeDataUrl();
  if (saved) {
    await playAudioFromUrl(saved);
    return;
  }

  if (await tryPlayUrl(OPTIONAL_PUBLIC_MP3)) return;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const synth = window.speechSynthesis;
    if (!synth) return;

    const speakOnce = () => {
      const u = new SpeechSynthesisUtterance(PHRASE);
      u.lang = 'ko-KR';
      u.rate = 1;
      const v = synth.getVoices().find((vo) => vo.lang.startsWith('ko'));
      if (v) u.voice = v;
      synth.speak(u);
    };

    if (synth.getVoices().length) {
      speakOnce();
    } else {
      const onVoices = () => {
        synth.removeEventListener('voiceschanged', onVoices);
        speakOnce();
      };
      synth.addEventListener('voiceschanged', onVoices);
    }
  }
}
