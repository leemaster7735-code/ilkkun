/**
 * 맛대맛 음성 인식 — Capacitor 네이티브(APK/iOS) 우선, 웹은 Web Speech API.
 *
 * - APK/iOS: @capacitor-community/speech-recognition (Android System WebView 에는 webkitSpeechRecognition 이 없음)
 * - 웹: window.SpeechRecognition / webkitSpeechRecognition
 *
 * 플러그인은 동적 import — 미설치/웹 환경에서도 번들이 깨지지 않게 한다.
 */
import { ensureNativeMicrophonePermission } from '../native/nativeAppPermissions';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

export type MdmSpeechStartOpts = {
  /** handleMic 등에서 권한을 이미 확인했을 때 중복 prompt·import 생략 */
  skipMicPermissionCheck?: boolean;
};

let speechRecognitionModulePromise: Promise<any> | null = null;

function loadSpeechRecognitionModule(): Promise<any> {
  if (!speechRecognitionModulePromise) {
    speechRecognitionModulePromise = import('@capacitor-community/speech-recognition').catch((e) => {
      speechRecognitionModulePromise = null;
      throw e;
    });
  }
  return speechRecognitionModulePromise;
}

/** 맛대맛 화면 진입 시 idle 에 미리 로드 — 마이크 첫 탭 지연 감소 */
export function preloadMdmSpeech(): void {
  if (typeof window === 'undefined') return;
  void loadSpeechRecognitionModule().catch(() => {});
}

export type MdmSpeechHandlers = {
  onPartial?: (text: string) => void;
  onResult: (text: string) => void;
  onError: (code: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
};

export type MdmSpeechSession = {
  stop: () => void;
};

export function isSpeechSupported(): boolean {
  if (safeCapacitorIsNativeAppShell()) return true; // 네이티브는 플러그인으로 시도
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

/* ───────────────────────── 네이티브(Capacitor) ───────────────────────── */

async function startNative(
  h: MdmSpeechHandlers,
  opts?: MdmSpeechStartOpts,
): Promise<MdmSpeechSession | null> {
  try {
    const mod: any = await loadSpeechRecognitionModule();
    const SpeechRecognition = mod?.SpeechRecognition;
    if (!SpeechRecognition) return null;

    const avail = await SpeechRecognition.available().catch(() => ({ available: false }));
    if (!avail?.available) return null;

    if (!opts?.skipMicPermissionCheck) {
      const micPerm = await ensureNativeMicrophonePermission({ prompt: true });
      if (micPerm === 'denied' || micPerm === 'unsupported') {
        h.onError('not-allowed');
        h.onEnd?.();
        return { stop: () => {} };
      }
    }

    /** 리스너 등록 전 즉시 UI 반응(마이크 탭 체감 지연 감소) */
    h.onStart?.();

    let lastText = '';
    let done = false;
    let safety: ReturnType<typeof setTimeout> | null = null;
    const listeners: any[] = [];

    const clearSafety = () => {
      if (safety) {
        clearTimeout(safety);
        safety = null;
      }
    };
    const cleanup = () => {
      clearSafety();
      for (const l of listeners) {
        try {
          l?.remove?.();
        } catch {
          /* ignore */
        }
      }
      listeners.length = 0;
    };
    const finalize = () => {
      if (done) return;
      done = true;
      cleanup();
      if (lastText) h.onResult(lastText);
      else h.onError('no-speech');
      h.onEnd?.();
    };
    const fail = (code: string) => {
      if (done) return;
      done = true;
      cleanup();
      h.onError(code);
      h.onEnd?.();
    };
    // 마지막 부분 결과 이후 일정 시간 지나면 종료(무음 종료 보완)
    const armSilence = (ms: number) => {
      clearSafety();
      safety = setTimeout(finalize, ms);
    };

    try {
      listeners.push(
        await SpeechRecognition.addListener('partialResults', (data: any) => {
          const text = Array.isArray(data?.matches) ? String(data.matches[0] ?? '').trim() : '';
          if (text) {
            lastText = text;
            h.onPartial?.(text);
            armSilence(1800);
          }
        }),
      );
    } catch {
      /* partial 미지원 — listeningState/타임아웃으로 종료 */
    }
    try {
      listeners.push(
        await SpeechRecognition.addListener('listeningState', (data: any) => {
          // onEndOfSpeech → 'stopped'. 마지막 결과가 들어올 약간의 여유 후 종료.
          if (data?.status === 'stopped') armSilence(500);
        }),
      );
    } catch {
      /* listeningState 미지원 — 타임아웃으로 종료 */
    }

    // partialResults:true 면 start() 는 즉시 resolve 된다(완료 아님). 결과는 리스너로 받는다.
    void SpeechRecognition.start({
      language: 'ko-KR',
      maxResults: 5,
      partialResults: true,
      popup: false,
    }).catch((e: any) => {
      const msg = String(e?.message || e || '').toLowerCase();
      if (msg.includes('permission')) fail('not-allowed');
      else if (msg.includes('no match') || msg.includes('no speech') || msg.includes('timeout')) finalize();
      else if (msg.includes('busy')) fail('failed');
      // 그 외(정상 즉시 resolve 시엔 catch 안 탐)는 무시
    });

    // 전체 안전 타임아웃: 아무 이벤트도 없을 때(완전 무음 등) 12초 후 종료
    armSilence(12000);

    return {
      stop: () => {
        try {
          void SpeechRecognition.stop();
        } catch {
          /* ignore */
        }
        // stop 후 짧게 기다렸다 결과 없으면 종료
        armSilence(700);
      },
    };
  } catch {
    return null;
  }
}

/* ───────────────────────── 웹(Web Speech API) ───────────────────────── */

function startWeb(h: MdmSpeechHandlers): MdmSpeechSession | null {
  const SR: any =
    (typeof window !== 'undefined' && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)) ||
    null;
  if (!SR) {
    h.onError('not-supported');
    return null;
  }
  let rec: any;
  try {
    rec = new SR();
  } catch {
    h.onError('failed');
    return null;
  }
  let finalText = '';
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  rec.onstart = () => {
    /* onStart 는 rec.start() 직전에 이미 호출 */
  };
  rec.onresult = (e: any) => {
    let interim = '';
    let final = '';
    for (let i = e.resultIndex; i < e.results.length; i += 1) {
      const chunk = e.results[i][0]?.transcript ?? '';
      if (e.results[i].isFinal) final += chunk;
      else interim += chunk;
    }
    if (final) finalText = final;
    const shown = (final || interim).trim();
    if (shown) h.onPartial?.(shown);
  };
  rec.onerror = (e: any) => h.onError(String(e?.error || 'failed'));
  rec.onend = () => {
    const t = finalText.trim();
    if (t) h.onResult(t);
    h.onEnd?.();
  };

  /** onstart 는 모바일 웹에서 늦게 올 수 있음 — 탭 직후 UI 반응용 */
  h.onStart?.();

  try {
    rec.start();
  } catch {
    h.onError('failed');
    return null;
  }
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    },
  };
}

/** 음성 인식 시작 — 네이티브 우선, 실패 시 웹. 세션(중지 핸들) 반환. */
export async function startMdmSpeech(
  h: MdmSpeechHandlers,
  opts?: MdmSpeechStartOpts,
): Promise<MdmSpeechSession | null> {
  if (safeCapacitorIsNativeAppShell()) {
    const native = await startNative(h, opts);
    if (native) return native;
    // 네이티브 사용 불가 — 웹 폴백 시도(일부 WebView는 webkitSpeechRecognition 지원)
  }
  return startWeb(h);
}
