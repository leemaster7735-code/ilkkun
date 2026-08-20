import { playTtsMp3 } from './ttsMp3Player';

/** `public/audio/tts/user.mp3` — 신규 가입 신청이 늘어날 때 재생 */
export const NEW_SIGNUP_PENDING_TTS_FILE = 'user.mp3';

export type PendingSignupTtsTracker = {
  /** 최초 스냅샷만 채우고 재생하지 않음 */
  bootstrap: (pendingKeys: Iterable<string>) => void;
  /** 새 키가 있으면 true 반환 후 내부 상태 갱신 */
  consumeAndPlayIfNew: (pendingKeys: Iterable<string>) => boolean;
};

export function createPendingSignupTtsTracker(): PendingSignupTtsTracker {
  let initialized = false;
  let prev = new Set<string>();

  return {
    bootstrap(keys) {
      prev = new Set(keys);
      initialized = true;
    },
    consumeAndPlayIfNew(keys) {
      const next = new Set(keys);
      if (!initialized) {
        prev = next;
        initialized = true;
        return false;
      }
      let hasNew = false;
      for (const k of next) {
        if (!prev.has(k)) {
          hasNew = true;
          break;
        }
      }
      prev = next;
      if (hasNew) {
        playTtsMp3(NEW_SIGNUP_PENDING_TTS_FILE, { stopPrevious: true });
      }
      return hasNew;
    },
  };
}

export function pendingSignupStableKey(u: { id: string; signupRequestId?: string }): string {
  const sid = (u.signupRequestId || '').trim();
  return sid || u.id;
}
