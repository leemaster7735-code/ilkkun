import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

function resolveTtsMp3Url(filename: string): string {
  const file = String(filename || '').trim() || 'Message13.mp3';
  if (typeof window === 'undefined') return `/audio/tts/${file}`;
  /**
   * 문서 위치(document.baseURI) 기준 상대 해석 — 웹은 `/mobile/`, APK(webDir 루트)는 `/` 로
   * 자동 정합된다. `window.location.origin + BASE_URL('./')` 로 만들면 origin 루트로 붕괴해
   * `/audio/tts/…`(404) 가 되고, FQDN 끝점(`ilkkun.store.`) 이 그대로 남아 CORS 가 난다.
   * baseURI 는 현재 문서와 동일 origin 이라 CORS·경로 문제가 모두 사라진다.
   */
  const baseHref =
    (typeof document !== 'undefined' && document.baseURI) || window.location.href;
  try {
    return new URL(`audio/tts/${file}`, baseHref).href;
  } catch {
    return `audio/tts/${file}`;
  }
}

const audioBySrc = new Map<string, HTMLAudioElement>();
const audioBufferBySrc = new Map<string, AudioBuffer>();
const audioBufferPromises = new Map<string, Promise<AudioBuffer | null>>();
const audioReadyPromises = new Map<string, Promise<void>>();
const nativeAudioReadyPromises = new Map<string, Promise<boolean>>();
let webAudioCtx: AudioContext | null = null;
let errandAiLoopSource: AudioBufferSourceNode | null = null;
let errandAiLoopGain: GainNode | null = null;

function nativeAssetId(filename: string): string {
  return `tts_${String(filename || 'audio').replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}`;
}

async function ensureNativeAudioReady(filename: string): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  const key = nativeAssetId(filename);
  const existing = nativeAudioReadyPromises.get(key);
  if (existing) return existing;
  const task = (async (): Promise<boolean> => {
    try {
      const { NativeAudio } = await import('@capacitor-community/native-audio');
      await NativeAudio.preload({
        assetId: key,
        assetPath: `public/audio/tts/${filename}`,
        audioChannelNum: 1,
        isUrl: false,
        volume: 1,
      });
      return true;
    } catch {
      return false;
    }
  })();
  nativeAudioReadyPromises.set(key, task);
  return task;
}

async function playViaNativeAudio(filename: string): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  try {
    const ready = await ensureNativeAudioReady(filename);
    if (!ready) return false;
    const { NativeAudio } = await import('@capacitor-community/native-audio');
    await NativeAudio.play({ assetId: nativeAssetId(filename) });
    return true;
  } catch {
    return false;
  }
}

/** APK 전용 — 네이티브 오디오 반복 재생(WebView autoplay 정책 우회, 가장 안정적) */
async function startNativeAudioLoop(filename: string): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  try {
    const ready = await ensureNativeAudioReady(filename);
    if (!ready) return false;
    const { NativeAudio } = await import('@capacitor-community/native-audio');
    const assetId = nativeAssetId(filename);
    try {
      await NativeAudio.stop({ assetId });
    } catch {
      /* 재생 중이 아니면 무시 */
    }
    /**
     * ⚠ 플러그인 버그 우회:
     * `@capacitor-community/native-audio`(MediaPlayer 백엔드)의 `loop()` 는
     * `mediaPlayer.setLooping(true)` 플래그만 세팅하고 `start()` 를 호출하지 않는다.
     * 즉 `loop()` 단독으로는 소리가 나지 않는다(무음). 또한 loop 액션은 JS 프라미스를
     * resolve 하지 않아 `await` 하면 영영 멈춘다.
     * → 실제 재생은 `play()`(내부 invokePlay→start) 로 시작하고,
     *   그 다음 `loop()` 로 setLooping(true) 만 얹어 클립 끝에서 반복되게 한다.
     *   loop() 는 프라미스가 안 와도 되므로 await 하지 않는다.
     */
    await NativeAudio.play({ assetId });
    void NativeAudio.loop({ assetId }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function stopNativeAudioLoop(filename: string): void {
  if (!safeCapacitorIsNativeAppShell()) return;
  void import('@capacitor-community/native-audio')
    .then(({ NativeAudio }) => NativeAudio.stop({ assetId: nativeAssetId(filename) }).catch(() => {}))
    .catch(() => {});
}

/** Web Audio 버퍼 반복 재생 — resume 된 AudioContext 는 제스처 밖에서도 재생됨 */
async function startWebAudioLoop(filename: string): Promise<boolean> {
  try {
    const ctx = getWebAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return false;
    const src = resolveTtsMp3Url(filename);
    let task = audioBufferPromises.get(src);
    if (!task) {
      primeWebAudioBuffer(filename);
      task = audioBufferPromises.get(src);
    }
    const buffer = task ? await task.catch(() => null) : null;
    if (!buffer) return false;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 1;
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
    errandAiLoopSource = source;
    errandAiLoopGain = gain;
    return true;
  } catch {
    return false;
  }
}

function getWebAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!webAudioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      webAudioCtx = new Ctx();
    }
    return webAudioCtx;
  } catch {
    return null;
  }
}

async function resumeWebAudioContext(): Promise<void> {
  try {
    const ctx = getWebAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

function primeWebAudioBuffer(filename: string): void {
  const src = resolveTtsMp3Url(filename);
  if (audioBufferPromises.has(src)) return;
  const task = (async (): Promise<AudioBuffer | null> => {
    const ctx = getWebAudioContext();
    if (!ctx) return null;
    try {
      const res = await fetch(src, { cache: 'force-cache' });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(arr.slice(0));
      if (buffer) audioBufferBySrc.set(src, buffer);
      return buffer;
    } catch {
      return null;
    }
  })();
  audioBufferPromises.set(src, task);
}

/** 사용자 제스처(click/tap) 동기 스택 — 모바일 웹 autoplay 정책 우회 */
function tryResumeWebAudioSyncFromGesture(): void {
  try {
    const ctx = getWebAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

function playViaWebAudioSync(filename: string): boolean {
  try {
    const ctx = getWebAudioContext();
    if (!ctx || ctx.state !== 'running') return false;
    const src = resolveTtsMp3Url(filename);
    const buffer = audioBufferBySrc.get(src);
    if (!buffer) return false;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 1;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

function playViaHtmlAudioSync(filename: string): boolean {
  try {
    const audio = getTtsAudio(filename);
    audio.loop = false;
    audio.volume = 1;
    audio.muted = false;
    audio.pause();
    audio.currentTime = 0;
    const maybePlay = audio.play();
    if (maybePlay && typeof maybePlay.catch === 'function') {
      void maybePlay.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 제스처 핸들러(click/tap) 안에서 즉시 재생 시도.
 * microtask 로 미루면 모바일 브라우저에서 무음이 되는 경우가 많다.
 */
function playTtsMp3FromUserGesture(filename: string): void {
  tryResumeWebAudioSyncFromGesture();
  if (playViaWebAudioSync(filename)) return;
  if (playViaHtmlAudioSync(filename)) return;
  playTtsMp3(filename);
}

async function playViaWebAudio(filename: string): Promise<boolean> {
  try {
    const ctx = getWebAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state === 'suspended') return false;
    const src = resolveTtsMp3Url(filename);
    let task = audioBufferPromises.get(src);
    if (!task) {
      primeWebAudioBuffer(filename);
      task = audioBufferPromises.get(src);
    }
    const buffer = task ? await task : null;
    if (!buffer) return false;
    audioBufferBySrc.set(src, buffer);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 1;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

function getTtsAudio(filename: string): HTMLAudioElement {
  const src = resolveTtsMp3Url(filename);
  let audio = audioBySrc.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audio.setAttribute('webkit-playsinline', 'true');
    audioBySrc.set(src, audio);
  } else if (audio.src !== src) {
    audio.src = src;
  }
  return audio;
}

function unlockAudioForGesture(filename: string): void {
  try {
    /**
     * 반드시 사용자 제스처 "동기" 시점에 AudioContext.resume() 을 호출해야
     * 이후(제스처 밖) Web Audio 재생이 suspended 로 막히지 않는다.
     * (async 태스크 안에서 resume 하면 제스처 컨텍스트를 잃어 무음이 된다.)
     */
    try {
      const ctx = getWebAudioContext();
      if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
    } catch {
      /* ignore */
    }
    const audio = getTtsAudio(filename);
    audio.preload = 'auto';
    audio.loop = false;
    audio.muted = true;
    const maybePlay = audio.play();
    if (maybePlay && typeof maybePlay.then === 'function') {
      void maybePlay
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        })
        .catch(() => {
          audio.muted = false;
        });
    } else {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
    }
    /**
     * 핵심 원인:
     * - 결제 성공음은 사용자 제스처 이후 비동기(포인트 확인/등록 API)로 재생된다.
     * - 단순 HTMLAudio 는 환경에 따라 autoplay 정책에 다시 막히거나,
     *   unlock play/pause 타이밍과 성공 재생이 경합해 씹힐 수 있다.
     *
     * 해결:
     * - 제스처 시점에는 AudioContext 를 resume 해 두고 mp3 를 미리 decode.
     * - 성공 시점에는 해제된 AudioContext 로 재생하고,
     *   필요할 때만 HTMLAudio 를 fallback 으로 사용한다.
     */
    const src = resolveTtsMp3Url(filename);
    const task =
      audioReadyPromises.get(src) ||
      (async () => {
        await ensureNativeAudioReady(filename).catch(() => false);
        await resumeWebAudioContext();
        primeWebAudioBuffer(filename);
        const audio = getTtsAudio(filename);
        audio.preload = 'auto';
        /** load() 는 unlock 직후 src 를 다시 읽어 제스처 축복을 깨는 경우가 있어 생략 */
        const bufTask = audioBufferPromises.get(src);
        if (bufTask) await bufTask.catch(() => null);
      })();
    audioReadyPromises.set(src, task);
  } catch {
    /* ignore */
  }
}

function playTtsMp3(filename: string): void {
  try {
    const src = resolveTtsMp3Url(filename);
    const ready = audioReadyPromises.get(src) || Promise.resolve();
    void ready
      .catch(() => {})
      .then(() => playViaNativeAudio(filename))
      .then((ok) => {
        if (ok) return true;
        return playViaWebAudio(filename);
      })
      .then((ok) => {
        if (ok) return;
        const audio = getTtsAudio(filename);
        audio.volume = 1;
        audio.pause();
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      });
  } catch {
    /* ignore */
  }
}

/** 구인·구직·일당·아르바이트 등록 성공(결제 완료 후 목록 출력과 동시) 효과음 */
const REGISTRATION_SUBMIT_MP3 = 'Message13.mp3';
const RECRUIT_REGISTER_SUBMIT_MP3 = REGISTRATION_SUBMIT_MP3;
const ERRAND_AI_PROPOSAL_MP3 = 'ilkkun3.mp3';

function playRecruitSubmitMp3Deferred(): void {
  /** 제스처 밖(등록 API 완료 후) — Web Audio 버퍼만 신뢰 */
  try {
    const ctx = getWebAudioContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    /* ignore */
  }
  if (playViaWebAudioSync(RECRUIT_REGISTER_SUBMIT_MP3)) return;
  playTtsMp3(RECRUIT_REGISTER_SUBMIT_MP3);
}

/**
 * iOS·모바일 WebView — 등록 제출 버튼 pointerdown 시 오디오 잠금 해제(무음).
 */
export function unlockRegistrationAudioForGesture(): void {
  unlockAudioForGesture(REGISTRATION_SUBMIT_MP3);
}

/** 구인·구직·일당·아르바이트 등록 제출 — `Message13.mp3` */
export function playRegistrationMp3(): void {
  playTtsMp3(REGISTRATION_SUBMIT_MP3);
}

/** 등록 버튼 click/tap 동기 스택 — 모바일 웹 브라우저용 */
export function playRegistrationMp3FromUserGesture(): void {
  playTtsMp3FromUserGesture(REGISTRATION_SUBMIT_MP3);
}

/**
 * 구인·구직·일당·아르바이트 등록 「등록」 버튼 pointerdown — `Message13.mp3` 오디오 잠금 해제.
 * iOS·모바일 WebView 는 사용자 제스처 동안 unlock 해야 click 재생이 막히지 않음.
 */
export function unlockRecruitRegisterSubmitAudioForGesture(): void {
  unlockAudioForGesture(RECRUIT_REGISTER_SUBMIT_MP3);
}

/** 구인·구직·일당·아르바이트 등록 성공 — 목록 출력과 동시에 `Message13.mp3` */
export function playRecruitRegisterSubmitMp3(): void {
  playTtsMp3(RECRUIT_REGISTER_SUBMIT_MP3);
}

/**
 * 등록 성공 직후에는 결제 모달 닫힘 + 목록 렌더가 한 프레임에 몰린다.
 * 두 번의 rAF 뒤에 재생하면 페이지 출력 직후 시점에 맞고,
 * WebView 에서 모달 전환과 겹쳐 재생이 씹히는 경우도 줄어든다.
 */
export function playRecruitRegisterSubmitMp3AfterUiCommit(): void {
  if (typeof window === 'undefined') {
    playRecruitSubmitMp3Deferred();
    return;
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      playRecruitSubmitMp3Deferred();
    });
  });
}

/** 등록 FAB pointerdown — 성공음만 미리 잠금 해제 */
export function unlockRecruitRegisterFabAudioForGesture(): void {
  unlockAudioForGesture(REGISTRATION_SUBMIT_MP3);
}

/** 등록 FAB 클릭 — 페이지 열림 시 소리는 내지 않고 성공음만 미리 준비 */
export function onRecruitRegisterPageOpenGesture(isNewPost: boolean): void {
  if (!isNewPost) return;
  unlockAudioForGesture(RECRUIT_REGISTER_SUBMIT_MP3);
}

/** @deprecated 등록 제출 버튼용 — `onRecruitRegisterPageOpenGesture` 와 파일이 다릅니다 */
export function onRecruitRegisterButtonGesture(isNewPost: boolean): void {
  if (!isNewPost) return;
  unlockRegistrationAudioForGesture();
  playRegistrationMp3();
}

/** AI 자동배차 전용 상세 효과음 루프 활성 세대 — stop 시 증가해 in-flight start 무시 */
let errandAiProposalLoopGen = 0;
let errandAiHtmlEndedBound: ((this: HTMLAudioElement, ev: Event) => void) | null = null;

/** AI 자동배차 ON 제스처 시 전용 상세 효과음 미리 준비 */
export function unlockErrandAiProposalAudioForGesture(): void {
  unlockAudioForGesture(ERRAND_AI_PROPOSAL_MP3);
}

/**
 * AI 자동배차 전용 상세가 열려 있는 동안 반복 재생.
 *
 * ⚠ 이 모달은 사용자 제스처가 아니라 매칭 유입 시 "자동"으로 열린다.
 * 따라서 ready 프라미스를 await 하며 지연시키지 않고, 즉시 재생을 시도한다.
 * 재생 우선순위: 네이티브(APK) → 제스처에서 unlock 된 HTMLAudio → Web Audio 버퍼.
 */
export function startErrandAiProposalLoop(): void {
  try {
    stopErrandAiProposalLoop();
    const gen = ++errandAiProposalLoopGen;
    /** 제스처 밖에서도 재생되도록 ctx resume 재시도(이미 running 이면 무해) */
    try {
      const ctx = getWebAudioContext();
      if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
    } catch {
      /* ignore */
    }
    /** Web Audio 폴백용 버퍼 미리 디코드 */
    primeWebAudioBuffer(ERRAND_AI_PROPOSAL_MP3);

    const playHtmlThenWebAudio = () => {
      if (gen !== errandAiProposalLoopGen) return;
      /** 제스처에서 unlock(축복)된 HTMLAudio 요소를 그대로 재사용 — load() 금지(축복 무효화) */
      const audio = getTtsAudio(ERRAND_AI_PROPOSAL_MP3);
      audio.loop = true;
      audio.volume = 1;
      audio.muted = false;
      if (errandAiHtmlEndedBound) {
        try {
          audio.removeEventListener('ended', errandAiHtmlEndedBound);
        } catch {
          /* ignore */
        }
      }
      /** loop 속성 실패·중간 정지 시 ended 로 재개 */
      errandAiHtmlEndedBound = () => {
        if (gen !== errandAiProposalLoopGen) return;
        try {
          audio.loop = true;
          audio.currentTime = 0;
          void audio.play().catch(() => {
            void startWebAudioLoop(ERRAND_AI_PROPOSAL_MP3);
          });
        } catch {
          void startWebAudioLoop(ERRAND_AI_PROPOSAL_MP3);
        }
      };
      audio.addEventListener('ended', errandAiHtmlEndedBound);
      try {
        audio.currentTime = 0;
      } catch {
        /* ignore */
      }
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        void p.catch(() => {
          if (gen !== errandAiProposalLoopGen) return;
          /** HTMLAudio 가 막히면(제스처 밖) Web Audio 버퍼 루프로 폴백 */
          void startWebAudioLoop(ERRAND_AI_PROPOSAL_MP3);
        });
      }
    };

    /** 1) APK 네이티브 루프 → 실패 시 2) HTMLAudio → 3) Web Audio */
    void startNativeAudioLoop(ERRAND_AI_PROPOSAL_MP3)
      .then((ok) => {
        if (gen !== errandAiProposalLoopGen) return;
        if (!ok) playHtmlThenWebAudio();
      })
      .catch(() => {
        if (gen !== errandAiProposalLoopGen) return;
        playHtmlThenWebAudio();
      });
  } catch {
    /* ignore */
  }
}

/** AI 자동배차 전용 상세 종료 시 반복 재생 중지 */
export function stopErrandAiProposalLoop(): void {
  try {
    errandAiProposalLoopGen += 1;
    stopNativeAudioLoop(ERRAND_AI_PROPOSAL_MP3);
    if (errandAiLoopSource) {
      try {
        errandAiLoopSource.stop(0);
      } catch {
        /* ignore */
      }
      try {
        errandAiLoopSource.disconnect();
      } catch {
        /* ignore */
      }
      errandAiLoopSource = null;
    }
    if (errandAiLoopGain) {
      try {
        errandAiLoopGain.disconnect();
      } catch {
        /* ignore */
      }
      errandAiLoopGain = null;
    }
    const audio = getTtsAudio(ERRAND_AI_PROPOSAL_MP3);
    if (errandAiHtmlEndedBound) {
      try {
        audio.removeEventListener('ended', errandAiHtmlEndedBound);
      } catch {
        /* ignore */
      }
      errandAiHtmlEndedBound = null;
    }
    audio.pause();
    audio.currentTime = 0;
    audio.loop = false;
  } catch {
    /* ignore */
  }
}
