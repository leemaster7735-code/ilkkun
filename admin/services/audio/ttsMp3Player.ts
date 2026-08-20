/**
 * 미리 만든 TTS MP3를 `public/audio/tts/` 에 두고 재생할 때 사용합니다.
 * 예: `public/audio/tts/hello.mp3` → URL `/audio/tts/hello.mp3`
 */

let current: HTMLAudioElement | null = null;

/** `public/audio/tts/` 기준 파일명만 넘기면 절대 경로 URL 반환 */
export function ttsAudioUrl(fileName: string): string {
  const safe = fileName.replace(/^\/+/, '').replace(/\\/g, '/');
  return `/audio/tts/${safe}`;
}

export type PlayTtsMp3Options = {
  /** 0 ~ 1, 기본 1 */
  volume?: number;
  /** true면 이전 재생 중지 (기본 true) */
  stopPrevious?: boolean;
};

/**
 * @param urlOrFileName — `/audio/tts/...` 전체 URL 또는 `hello.mp3` 같은 파일명
 */
export function playTtsMp3(urlOrFileName: string, opts?: PlayTtsMp3Options): void {
  const url = urlOrFileName.startsWith('/') || urlOrFileName.startsWith('http')
    ? urlOrFileName
    : ttsAudioUrl(urlOrFileName);
  const stopPrevious = opts?.stopPrevious ?? true;
  if (stopPrevious) stopTtsMp3();

  const el = new Audio(url);
  el.volume = opts?.volume ?? 1;
  current = el;
  void el.play().catch(() => {
    if (current === el) current = null;
  });
  el.addEventListener(
    'ended',
    () => {
      if (current === el) current = null;
    },
    { once: true },
  );
}

export function stopTtsMp3(): void {
  if (!current) return;
  current.pause();
  current = null;
}
