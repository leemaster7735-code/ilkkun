
import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';

// 사운드 타입 정의 (부드러운 멜로디 + 짧은 멜로디 + 편안한 추가 톤)
export type SoundType =
  | 'galaxy'
  | 'sunrise'
  | 'breeze'
  | 'piano'
  | 'harp'
  | 'ding'
  | 'tick'
  | 'drop'
  | 'dew'
  | 'meadow'
  | 'stream'
  | 'linen'
  | 'dusk';

const SOUND_TYPES: SoundType[] = [
  'galaxy',
  'sunrise',
  'breeze',
  'piano',
  'harp',
  'ding',
  'tick',
  'drop',
  'dew',
  'meadow',
  'stream',
  'linen',
  'dusk',
];

interface SoundContextType {
  selectedSound: SoundType;
  setSound: (type: SoundType) => void;
  playSound: (typeOverride?: SoundType) => void;
}

const SoundContext = createContext<SoundContextType | undefined>(undefined);

// 헬퍼: 부드러운 단일 노트 재생 (Envelope 적용)
const playSoftNote = (
  ctx: AudioContext, 
  freq: number, 
  startTime: number, 
  duration: number, 
  type: OscillatorType = 'sine',
  vol: number = 0.3
) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  // ADSR Envelope for Soft Sound
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(vol, startTime + 0.1); // Attack (Soft start)
  gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration); // Decay & Release
  
  osc.start(startTime);
  osc.stop(startTime + duration);
};

// 2초 정도의 멜로디 시퀀스 생성
const createMelody = (type: SoundType, ctx: AudioContext) => {
  const now = ctx.currentTime;

  switch (type) {
    case 'galaxy': // 몽환적인 우주 느낌 (Sine Wave Arpeggio)
      playSoftNote(ctx, 392.00, now, 1.5, 'sine', 0.2);       // G4
      playSoftNote(ctx, 587.33, now + 0.3, 1.5, 'sine', 0.2); // D5
      playSoftNote(ctx, 783.99, now + 0.6, 1.5, 'sine', 0.2); // G5
      playSoftNote(ctx, 1174.66, now + 0.9, 2.0, 'sine', 0.15); // D6
      break;

    case 'sunrise': // 희망찬 아침 느낌 (Triangle Wave)
      playSoftNote(ctx, 523.25, now, 0.8, 'triangle', 0.15); // C5
      playSoftNote(ctx, 659.25, now + 0.4, 0.8, 'triangle', 0.15); // E5
      playSoftNote(ctx, 783.99, now + 0.8, 1.2, 'triangle', 0.15); // G5
      playSoftNote(ctx, 1046.50, now + 1.2, 1.5, 'triangle', 0.1); // C6
      break;

    case 'breeze': // 바람처럼 흐르는 느낌 (Sine Slide)
      playSoftNote(ctx, 440.00, now, 1.0, 'sine', 0.2); // A4
      playSoftNote(ctx, 493.88, now + 0.2, 1.0, 'sine', 0.2); // B4
      playSoftNote(ctx, 554.37, now + 0.4, 1.0, 'sine', 0.2); // C#5
      playSoftNote(ctx, 659.25, now + 0.6, 2.0, 'sine', 0.2); // E5
      break;

    case 'piano': // 부드러운 일렉트릭 피아노 느낌
      playSoftNote(ctx, 261.63, now, 1.5, 'sine', 0.3); // C4 (Bass)
      playSoftNote(ctx, 523.25, now + 0.2, 1.0, 'triangle', 0.1); // C5
      playSoftNote(ctx, 659.25, now + 0.5, 1.0, 'triangle', 0.1); // E5
      playSoftNote(ctx, 783.99, now + 0.8, 1.5, 'triangle', 0.1); // G5
      break;

    case 'harp': // 하프 뜯는 소리 (빠른 아르페지오)
      playSoftNote(ctx, 392.00, now, 1.0, 'sine', 0.2); // G4
      playSoftNote(ctx, 493.88, now + 0.15, 1.0, 'sine', 0.2); // B4
      playSoftNote(ctx, 587.33, now + 0.30, 1.0, 'sine', 0.2); // D5
      playSoftNote(ctx, 783.99, now + 0.45, 1.0, 'sine', 0.2); // G5
      playSoftNote(ctx, 987.77, now + 0.60, 1.5, 'sine', 0.15); // B5
      break;
    case 'ding': // 짧고 간결한 딩
      playSoftNote(ctx, 880.00, now, 0.25, 'sine', 0.18);
      playSoftNote(ctx, 1174.66, now + 0.08, 0.28, 'triangle', 0.12);
      break;
    case 'tick': // 짧은 2음 틱
      playSoftNote(ctx, 659.25, now, 0.18, 'square', 0.09);
      playSoftNote(ctx, 783.99, now + 0.12, 0.2, 'square', 0.08);
      break;
    case 'drop': // 짧은 드롭 톤
      playSoftNote(ctx, 987.77, now, 0.16, 'triangle', 0.12);
      playSoftNote(ctx, 659.25, now + 0.1, 0.22, 'sine', 0.14);
      break;

    case 'dew': // 이슬 — 얇은 사인 3음, 낮은 볼륨
      playSoftNote(ctx, 659.25, now, 0.5, 'sine', 0.1);
      playSoftNote(ctx, 783.99, now + 0.14, 0.5, 'sine', 0.09);
      playSoftNote(ctx, 987.77, now + 0.28, 0.55, 'sine', 0.08);
      break;

    case 'meadow': // 들판 — 낮은 삼각파, 포근한 화음
      playSoftNote(ctx, 261.63, now, 1.15, 'triangle', 0.085);
      playSoftNote(ctx, 329.63, now + 0.32, 1.0, 'triangle', 0.075);
      playSoftNote(ctx, 392.0, now + 0.52, 1.25, 'triangle', 0.065);
      break;

    case 'stream': // 시냇물 — 올라가는 부드러운 아르페지오
      playSoftNote(ctx, 440.0, now, 0.65, 'sine', 0.095);
      playSoftNote(ctx, 554.37, now + 0.16, 0.65, 'sine', 0.085);
      playSoftNote(ctx, 659.25, now + 0.32, 0.72, 'sine', 0.075);
      playSoftNote(ctx, 880.0, now + 0.48, 0.8, 'sine', 0.065);
      break;

    case 'linen': // 살결 — 짧은 두 음, 잔잔한 간격
      playSoftNote(ctx, 523.25, now, 0.55, 'sine', 0.1);
      playSoftNote(ctx, 659.25, now + 0.22, 0.65, 'sine', 0.085);
      break;

    case 'dusk': // 노을 — 낮은 화음 천천히
      playSoftNote(ctx, 293.66, now, 0.95, 'sine', 0.085);
      playSoftNote(ctx, 349.23, now + 0.38, 0.95, 'sine', 0.075);
      playSoftNote(ctx, 440.0, now + 0.72, 1.1, 'sine', 0.065);
      break;
  }
};

export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedSound, setSelectedSound] = useState<SoundType>('galaxy');
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('ilkkun_sound_pref');
    if (saved && SOUND_TYPES.includes(saved as SoundType)) {
      setSelectedSound(saved as SoundType);
    }

    // AudioContext 초기화
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }, []);

  const playSoundInner = useCallback((typeOverride?: SoundType) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const type =
      typeOverride ??
      (() => {
        const saved = localStorage.getItem('ilkkun_sound_pref');
        return saved && SOUND_TYPES.includes(saved as SoundType)
          ? (saved as SoundType)
          : selectedSound;
      })();
    createMelody(type, ctx);
  }, [selectedSound]);

  const setSound = useCallback((type: SoundType) => {
    setSelectedSound(type);
    localStorage.setItem('ilkkun_sound_pref', type);
    playSoundInner(type);
  }, [playSoundInner]);

  const playSound = playSoundInner;

  const contextValue = useMemo(
    () => ({ selectedSound, setSound, playSound }),
    [selectedSound, setSound, playSound],
  );

  return (
    <SoundContext.Provider value={contextValue}>
      {children}
    </SoundContext.Provider>
  );
};

export const useSound = () => {
  const context = useContext(SoundContext);
  if (!context) throw new Error('useSound must be used within a SoundProvider');
  return context;
};
