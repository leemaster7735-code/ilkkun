/**
 * 다중채팅 V2(운영관리자 상담) — 새 메시지 음성 알림.
 * 우선순위: public/audio/tts/message.mp3 → 실패 시 Web Audio 비프음.
 */
const MESSAGE_REL = 'audio/tts/message.mp3';

function messageSoundSrc(): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}${MESSAGE_REL}`;
}

let audioEl: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let audioUnlocked = false;
let unlockListenerAttached = false;

/**
 * 브라우저 오토플레이 정책: 사용자 제스처 없이는 소리가 막힘.
 * 관리자 첫 클릭/키입력 시 오디오를 unlock 해 이후 알림음이 자동 재생되게 한다.
 */
export function armMessagesV2AudioUnlock(): void {
  if (unlockListenerAttached || typeof window === 'undefined') return;
  unlockListenerAttached = true;
  const unlock = () => {
    audioUnlocked = true;
    try {
      if (!audioEl) {
        audioEl = new Audio(messageSoundSrc());
        audioEl.preload = 'auto';
      }
      const prevVol = audioEl.volume;
      audioEl.volume = 0;
      void audioEl
        .play()
        .then(() => {
          audioEl?.pause();
          if (audioEl) {
            audioEl.currentTime = 0;
            audioEl.volume = prevVol;
          }
        })
        .catch(() => {});
    } catch {
      /* ignore */
    }
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        if (!audioCtx) audioCtx = new Ctx();
        void audioCtx.resume?.().catch(() => {});
      }
    } catch {
      /* ignore */
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('click', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock, { once: false });
  window.addEventListener('click', unlock, { once: false });
}

function playBeepFallback(): void {
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    const ctx = audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    /* ignore */
  }
}

export function playMessagesV2NewMessageSound(): void {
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
