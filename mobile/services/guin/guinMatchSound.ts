/**
 * 구인매칭 결제 성공음 — `public/sounds/looking1-1.mp3`
 * 다른 메뉴 등록음(Message13)과 분리. 구인 전용.
 */
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

const LOOKING_MP3 = 'looking1-1.mp3';
const NATIVE_ASSET_ID = 'guin_looking1_1';
const audioBySrc = new Map<string, HTMLAudioElement>();
let unlocked = false;
let nativeReady: Promise<boolean> | null = null;

function resolveLookingMp3Url(): string {
  if (typeof window === 'undefined') return `/sounds/${LOOKING_MP3}`;
  const baseHref =
    (typeof document !== 'undefined' && document.baseURI) || window.location.href;
  try {
    return new URL(`sounds/${LOOKING_MP3}`, baseHref).href;
  } catch {
    return `sounds/${LOOKING_MP3}`;
  }
}

function getLookingAudio(): HTMLAudioElement {
  const src = resolveLookingMp3Url();
  let audio = audioBySrc.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audio.setAttribute('webkit-playsinline', 'true');
    audioBySrc.set(src, audio);
  }
  return audio;
}

/** 결제매칭 버튼 pointerdown — WebView autoplay 잠금 해제 */
export function unlockGuinMatchLookingSoundForGesture(): void {
  if (typeof window === 'undefined') return;
  try {
    const audio = getLookingAudio();
    audio.muted = true;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      void p
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          unlocked = true;
        })
        .catch(() => {
          audio.muted = false;
        });
    } else {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      unlocked = true;
    }
  } catch {
    /* ignore */
  }
}

let lastPlayAt = 0;

async function playViaNativeAudio(): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  try {
    if (!nativeReady) {
      nativeReady = (async () => {
        const { NativeAudio } = await import('@capacitor-community/native-audio');
        await NativeAudio.preload({
          assetId: NATIVE_ASSET_ID,
          assetPath: `public/sounds/${LOOKING_MP3}`,
          audioChannelNum: 1,
          isUrl: false,
          volume: 1,
        });
        return true;
      })().catch(() => false);
    }
    const ok = await nativeReady;
    if (!ok) return false;
    const { NativeAudio } = await import('@capacitor-community/native-audio');
    await NativeAudio.play({ assetId: NATIVE_ASSET_ID });
    return true;
  } catch {
    return false;
  }
}

function playLookingNow(): void {
  void playViaNativeAudio().then((ok) => {
    if (ok) return;
    try {
      const audio = getLookingAudio();
      audio.muted = false;
      audio.currentTime = 0;
      void audio.play().catch(() => {
        if (!unlocked) return;
        void audio.play().catch(() => {});
      });
    } catch {
      /* ignore */
    }
  });
}

/** 구인매칭 결제·확정 후 구인매칭 탭 출력과 동시에 재생 */
export function playGuinMatchLookingMp3AfterUiCommit(): void {
  const now = Date.now();
  if (now - lastPlayAt < 2000) return;
  lastPlayAt = now;
  if (typeof window === 'undefined') {
    playLookingNow();
    return;
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      playLookingNow();
    });
  });
}
