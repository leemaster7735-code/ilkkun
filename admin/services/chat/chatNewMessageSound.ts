/**
 * 다중 채팅 상담: 신규 미읽음 증가 시 알림음 재생
 * mp3 파일이 없을 때도 Web Audio API로 비프음을 생성합니다.
 */
const MESSAGE_REL = 'audio/tts/message.mp3';

function messageSoundSrc(): string {
  const base = import.meta.env.BASE_URL || '/';
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}${MESSAGE_REL}`;
}

let audioEl: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;

/** Web Audio API로 간단한 알림음 생성 (mp3 없을 때 대체) */
function playBeepFallback(): void {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.3);
  } catch {
    /* Web Audio 미지원 */
  }
}

export function playChatNewMessageSoundOnce(): void {
  try {
    if (!audioEl) {
      audioEl = new Audio(messageSoundSrc());
      audioEl.preload = 'auto';
      audioEl.onerror = () => {
        audioEl = null;
        playBeepFallback();
      };
    }
    audioEl.pause();
    audioEl.currentTime = 0;
    audioEl.play().catch(() => playBeepFallback());
  } catch {
    playBeepFallback();
  }
}
