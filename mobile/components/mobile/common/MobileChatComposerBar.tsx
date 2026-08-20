import React, { useRef, useState } from 'react';
import { ImagePlus, Send, Smile, X, Mic, Square, Loader2, Camera, Plus } from 'lucide-react';
import {
  checkNativeMicrophonePermission,
  ensureNativeMicrophonePermission,
  NATIVE_MIC_PERMISSION_DENIED_KO,
} from '../../../services/native/nativeAppPermissions';

export type MobileChatComposerBarProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending?: boolean;
  disabled?: boolean;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  showEmoji?: boolean;
  emojiActive?: boolean;
  onToggleEmoji?: () => void;
  showPhoto?: boolean;
  onPickPhoto?: () => void;
  onTakePhoto?: () => void;
  pendingImage?: string | null;
  onClearPendingImage?: () => void;
  /** 이모지 팔레트·답글 배너 등 — 입력줄 위 */
  childrenAbove?: React.ReactNode;
  className?: string;
  /**
   * true — env(safe-area-inset-bottom) 패딩 생략.
   * MobileLayoutWrapper 가 이미 safe-area 를 줄 때 이중 빈 공간 방지.
   */
  disableSafeAreaPadding?: boolean;
  /** true — 그림자·라운드 없는 직사각 flat 바 */
  flatBar?: boolean;
};

/** 커뮤니티 댓글 입력 하단바와 동일한 모바일 전역 채팅·메시지 composer */
const MobileChatComposerBar: React.FC<MobileChatComposerBarProps> = ({
  value,
  onChange,
  onSend,
  sending = false,
  disabled = false,
  placeholder = '메시지 입력…',
  inputRef,
  onFocus,
  onBlur,
  onKeyDown,
  showEmoji = false,
  emojiActive = false,
  onToggleEmoji,
  showPhoto = false,
  onPickPhoto,
  onTakePhoto,
  pendingImage = null,
  onClearPendingImage,
  childrenAbove,
  className = '',
  disableSafeAreaPadding = false,
  flatBar = false,
}) => {
  const canSend = !disabled && !sending && (Boolean(value.trim()) || Boolean(pendingImage));

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);

  const toggleRecording = async () => {
    if (isRecording) {
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
      }
      return;
    }

    try {
      if (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform()) {
        const mic = await checkNativeMicrophonePermission();
        if (mic !== 'granted') {
          const req = await ensureNativeMicrophonePermission({ prompt: true });
          if (req !== 'granted') {
            alert(NATIVE_MIC_PERMISSION_DENIED_KO);
            return;
          }
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsTranscribing(true);
        try {
          const { transcribeAudioWithGemini } = await import('../../../services/ai/aiSttService');
          const text = await transcribeAudioWithGemini(audioBlob);
          if (text) {
            onChange(value ? `${value} ${text}` : text);
          }
        } catch (err) {
          console.error('STT Error', err);
          alert('음성 인식 중 오류가 발생했습니다. (API 키를 확인해 주세요)');
        } finally {
          setIsTranscribing(false);
          stream.getTracks().forEach((t) => t.stop());
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Mic error', err);
      alert('마이크 접근 권한이 필요합니다.');
    }
  };

  const barShell = flatBar
    ? 'w-full min-w-0 max-w-full shrink-0 rounded-none border-t border-[#3a3c3e] bg-[#1a1c1e] shadow-none'
    : 'w-full min-w-0 max-w-full shrink-0 border-t border-[#3a3c3e]/80 bg-[#1a1c1e] shadow-[0_-8px_24px_-8px_rgba(15,23,42,0.45)] transition-all duration-200';
  const padBottom = disableSafeAreaPadding
    ? 'pb-2'
    : 'pb-[max(0.5rem,env(safe-area-inset-bottom))]';

  return (
    <div className={`${barShell} ${className}`}>
      {childrenAbove}
      {pendingImage ? (
        <div className="w-full px-2 pt-2">
          <div className="relative w-full overflow-hidden rounded-none border border-[#3a3c3e] bg-[#2a2c2e]">
            <img src={pendingImage} alt="" className="max-h-40 w-full object-contain" />
            {onClearPendingImage ? (
              <button
                type="button"
                onClick={onClearPendingImage}
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#2a2c2e]/70 text-white hover:bg-rose-600"
                aria-label="첨부 이미지 제거"
              >
                <X size={12} strokeWidth={2} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className={`flex w-full flex-col gap-2 px-2 py-2 ${padBottom}`}>
        {/* 첫 번째 줄: 첨부 서랍 열기(+), 입력란, 마이크, 전송 */}
        <div className="relative flex w-full min-h-[52px] min-w-0 items-center gap-2">
          {(showEmoji || showPhoto) && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setPlusOpen(!plusOpen)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${
                  plusOpen ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/10'
                }`}
                aria-label="첨부 메뉴 열기"
              >
                <div className={`transition-transform duration-200 ${plusOpen ? 'rotate-45' : 'rotate-0'}`}>
                  <Plus size={24} strokeWidth={2} />
                </div>
              </button>

              {/* 확장 팝업: 말풍선 알림창 방식 (+ 바로 위) */}
              {plusOpen && (
                <div className="absolute bottom-[calc(100%+12px)] left-0 flex min-w-[140px] flex-col rounded-2xl border border-[#3a3c3e] bg-[#2a2c2e] p-1.5 shadow-2xl shadow-black/80 animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200 z-50">
                  {/* 말풍선 꼬리 (아래쪽 화살표) */}
                  <div className="absolute -bottom-1.5 left-4 h-3 w-3 rotate-45 border-b border-r border-[#3a3c3e] bg-[#2a2c2e]" />
                  
                  {showEmoji && onToggleEmoji ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        onToggleEmoji();
                        setPlusOpen(false);
                      }}
                      className={`relative z-10 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 transition-all ${
                        emojiActive ? 'bg-slate-700 text-amber-400' : 'text-slate-200 hover:bg-[#3a3c3e]'
                      }`}
                      aria-label="이모티콘"
                      aria-expanded={emojiActive}
                    >
                      <Smile size={18} strokeWidth={2} className="text-amber-400" />
                      <span className="text-[13px] font-semibold">이모티콘</span>
                    </button>
                  ) : null}
                  {showPhoto && onPickPhoto ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onPickPhoto();
                        setPlusOpen(false);
                      }}
                      disabled={disabled}
                      className="relative z-10 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-slate-200 transition-all hover:bg-[#3a3c3e] disabled:opacity-40"
                      aria-label="사진 첨부"
                    >
                      <ImagePlus size={18} strokeWidth={2} className="text-emerald-400" />
                      <span className="text-[13px] font-semibold">사진</span>
                    </button>
                  ) : null}
                  {showPhoto && onTakePhoto ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onTakePhoto();
                        setPlusOpen(false);
                      }}
                      disabled={disabled}
                      className="relative z-10 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-slate-200 transition-all hover:bg-[#3a3c3e] disabled:opacity-40"
                      aria-label="카메라 촬영"
                    >
                      <Camera size={18} strokeWidth={2} className="text-sky-400" />
                      <span className="text-[13px] font-semibold">카메라</span>
                    </button>
                  ) : null}
                </div>
              )}
            </>
          )}
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => {
              setPlusOpen(false);
              onFocus?.();
            }}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            disabled={disabled || sending}
            placeholder={placeholder}
            className="box-border min-h-[44px] min-w-0 max-w-full flex-1 rounded-2xl border border-[#3a3c3e] bg-[#2a2c2e] px-4 text-[14px] text-white outline-none placeholder:text-slate-500 focus:border-indigo-500 focus:bg-[#2a2c2e] focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleRecording}
            disabled={disabled || sending || isTranscribing}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${
              isRecording ? 'bg-rose-600 text-white animate-pulse' : 
              isTranscribing ? 'bg-purple-500/10 text-purple-400' :
              'bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 border border-purple-500/30'
            }`}
            aria-label="음성 인식"
          >
            {isTranscribing ? <Loader2 size={16} className="animate-spin" /> :
             isRecording ? <Square size={14} fill="currentColor" /> : <Mic size={16} />}
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onSend}
            disabled={!canSend}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${
              canSend
                ? 'bg-amber-400 text-amber-950 shadow-md shadow-amber-500/30 font-bold'
                : 'bg-amber-500/10 text-amber-500/40 border border-amber-500/20'
            }`}
            aria-label="보내기"
          >
            <Send size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobileChatComposerBar;
