import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Send,
  User,
  Bot,
  Loader2,
  X,
  ChevronLeft,
  Sparkles,
  Layers,
  Radio,
  Activity,
  ImagePlus,
  Smile,
  PhoneOff,
} from 'lucide-react';
import { adminAlert, adminConfirm } from '../../../utils/adminDialog';
import { useChatService } from '../../../services/chat/chatService';
import { chatRepo } from '../../../services/repositories';
import type { ChatMessage } from '../../../services/repositories/chatRepo';
import { CHAT_EMOJI_CATEGORIES, splitEmojiGraphemes } from './chatEmojiData';
import { ChatMessageText, parseMessageVisual, splitConsultationEnd } from './chatMessageVisual';
import {
  CHAT_MESSAGE_IMAGE_MAX_SIDE_PX,
  encodeImageFileForChatMessage,
  isLikelyImageFile,
} from './chatSendImage';
import '../../../styles/chat-nexus.css';

const MAX_ATTACH = 6;

const FAREWELL_PRESETS = [
  '오늘 상담은 여기까지입니다. 좋은 하루 되세요!',
  '문의 주셔서 감사합니다. 추가 도움이 필요하시면 언제든 연락 주세요.',
  '상담을 마칩니다. 이용해 주셔서 감사합니다!',
];

type NexusChatMessageRowProps = {
  msg: ChatMessage;
  idx: number;
  isMe: boolean;
  currentUser: { id: string; name: string };
};

function NexusChatMessageRow({ msg, idx, isMe, currentUser }: NexusChatMessageRowProps) {
  const { main, hasClosing } = splitConsultationEnd(msg.text || '');
  const vis = parseMessageVisual(main);
  const hasImg = (msg.imageUrls?.length ?? 0) > 0;
  const soloEmoji = vis.kind === 'emoji-only-one';
  const soloEmojiChar = soloEmoji ? vis.emoji : '';
  const utterlyEmpty = !main.trim() && !hasImg && !hasClosing;
  const showTextInBubble = !!(main.trim() && !soloEmoji);
  const showBubble = utterlyEmpty || hasImg || showTextInBubble || (soloEmoji && hasImg);
  const showBigEmojiOutside = soloEmoji;
  const bodyClass = msg.isAi ? 'm-0 leading-relaxed text-slate-100' : 'm-0 leading-relaxed';
  const outerMax = msg.isAi ? 'max-w-[88%] sm:max-w-[82%]' : 'max-w-[88%] sm:max-w-[90%]';

  const bubbleInner = () => {
    if (utterlyEmpty) {
      return (
        <p className={`m-0 text-xs ${msg.isAi ? 'text-slate-500' : 'opacity-70'}`}>(내용 없음)</p>
      );
    }
    const imgCount = msg.imageUrls?.length ?? 0;
    return (
      <div className="ilk-msg-bubble-stack">
        {hasImg ? (
          <div
            className={`ilk-msg-gallery ${imgCount > 1 ? 'ilk-msg-gallery--multi' : 'ilk-msg-gallery--solo'}`}
          >
            {(msg.imageUrls ?? []).map((src, i) => (
              <a key={i} href={src} target="_blank" rel="noreferrer" className="ilk-msg-gallery-tile">
                <img src={src} alt="" loading="lazy" />
              </a>
            ))}
          </div>
        ) : null}
        {showTextInBubble ? (
          <div className="ilk-msg-bubble-text">
            <ChatMessageText text={main} bodyClassName={bodyClass} />
          </div>
        ) : null}
      </div>
    );
  };

  const afterBubble =
    showBigEmojiOutside || hasClosing ? (
      <div className={`flex w-full flex-col gap-1.5 ${outerMax} ${showBubble ? 'mt-1.5' : 'mt-0.5'}`}>
        {showBigEmojiOutside ? (
          <div
            className={`ilk-msg-emoji-outside-line flex w-full ${isMe ? 'ilk-msg-emoji-outside-line--end' : 'justify-start'}`}
          >
            <span className="ilk-msg-emoji-one-big select-none" role="img" aria-label="이모티콘">
              {soloEmojiChar}
            </span>
          </div>
        ) : null}
        {hasClosing ? (
          <div className={`ilk-msg-session-end-row ${isMe ? 'justify-end' : 'justify-start'}`}>
            <span className="ilk-msg-session-end-pill" role="status">
              상담종료
            </span>
          </div>
        ) : null}
      </div>
    ) : null;

  return (
    <div
      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} animate-[fadeIn_0.35s_ease-out]`}
      style={{ animationDelay: `${Math.min(idx * 45, 420)}ms` }}
    >
      <div className={`ilk-nexus-meta ${isMe ? 'ilk-nexus-meta--end' : ''}`}>
        {!isMe && (
          <span
            className={`max-w-[10rem] truncate font-semibold ${msg.isAi ? 'text-cyan-300' : 'text-slate-400'}`}
          >
            {msg.senderName}
          </span>
        )}
        {isMe && <span className="font-semibold text-cyan-200/80">{currentUser.name}</span>}
        <span className="font-['Gugi'] text-[9px] text-slate-600">
          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {msg.isAi ? (
        showBubble ? (
          <div className={`ilk-nexus-bubble-ai-wrap${hasImg ? ' ilk-nexus-bubble-ai-wrap--has-gallery' : ''}`}>
            <div className={`ilk-nexus-bubble--ai${hasImg ? ' ilk-nexus-bubble--has-gallery' : ''}`}>
              <div className="ilk-nexus-ai-badge">
                <Bot size={12} /> Neural 응답
              </div>
              {bubbleInner()}
            </div>
          </div>
        ) : null
      ) : showBubble ? (
        <div
          className={`ilk-nexus-bubble ${isMe ? 'ilk-nexus-bubble--me' : 'ilk-nexus-bubble--peer'}${hasImg ? ' ilk-nexus-bubble--has-gallery' : ''}`}
        >
          {bubbleInner()}
        </div>
      ) : null}

      {afterBubble}
    </div>
  );
}

interface ChatWindowProps {
  roomId: string;
  currentUser: { id: string; name: string };
  onClose?: () => void;
  /** 상담 종료 — 목록으로 돌아가기 등 (패널 닫기와 별개) */
  onEndChat?: () => void;
  /** 상담종료 후 방나가기(대화/채팅방 삭제) */
  onLeaveRoomDelete?: (roomId: string) => void | Promise<void>;
  className?: string;
  title?: string;
  subtitle?: string;
  isSupportMode?: boolean;
  onMessageSent?: () => void;
  /** 운영관리자 패널: 운영관리자 전송에는 AI 없음, 회원 신규 메시지에만 AI */
  viewerRole?: 'admin' | 'member';
  /** 상담 종료된 방 — 읽기 전용 */
  sessionClosed?: boolean;
  /** 정책상 입력/전송 금지 (비회원 문의방은 PC에서 수신·열람만) */
  messageSendDisabled?: boolean;
  /** 인사말 전송 후 종료 시: 종료 처리 + 동일 이용자 새 상담 방 생성 등 */
  onFarewellSessionClosed?: (closedRoomId: string) => void | Promise<void>;
}

const ChatWindow: React.FC<ChatWindowProps> = ({
  roomId,
  currentUser,
  onClose,
  onEndChat,
  onLeaveRoomDelete,
  className = '',
  title = '일꾼 고객지원 센터',
  subtitle = '실시간 · AI 보조',
  isSupportMode = true,
  onMessageSent,
  viewerRole = 'member',
  sessionClosed = false,
  messageSendDisabled = false,
  onFarewellSessionClosed,
}) => {
  const { messages, sendMessage, refresh } = useChatService(roomId, currentUser, { viewerRole });
  const readOnly = !!sessionClosed;
  const sendBlocked = readOnly || !!messageSendDisabled;
  const [inputText, setInputText] = useState('');
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiCatKey, setEmojiCatKey] = useState(CHAT_EMOJI_CATEGORIES[0]?.key ?? 'smileys');
  const [isAddingImages, setIsAddingImages] = useState(false);
  const [endSessionOpen, setEndSessionOpen] = useState(false);
  const [farewellText, setFarewellText] = useState(FAREWELL_PRESETS[0]);
  const [leaveEnabled, setLeaveEnabled] = useState(!!sessionClosed);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dockRef = useRef<HTMLElement>(null);

  const sessionLabel = useMemo(() => {
    const r = roomId.replace(/^#/, '');
    return r.length > 14 ? `${r.slice(0, 12)}…` : r;
  }, [roomId]);

  const emojiGrid = useMemo(() => {
    const cat = CHAT_EMOJI_CATEGORIES.find((c) => c.key === emojiCatKey) ?? CHAT_EMOJI_CATEGORIES[0];
    return cat ? splitEmojiGraphemes(cat.chars) : [];
  }, [emojiCatKey]);

  const scrollToBottom = useCallback(() => {
    const root = scrollRef.current;
    const end = bottomSentinelRef.current;
    if (end) {
      end.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else if (root) {
      root.scrollTo({ top: root.scrollHeight, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => scrollToBottom(), 50);
    return () => window.clearTimeout(t);
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (isSending) return;
    const t = window.setTimeout(() => scrollToBottom(), 80);
    return () => window.clearTimeout(t);
  }, [isSending, scrollToBottom]);

  useEffect(() => {
    if (!endSessionOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEndSessionOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [endSessionOpen]);

  useEffect(() => {
    if (sessionClosed) {
      setLeaveEnabled(true);
      return;
    }
    setLeaveEnabled(false);
  }, [roomId, sessionClosed]);

  useEffect(() => {
    if (!emojiOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmojiOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const el = dockRef.current;
      if (!el || !(e.target instanceof Node)) return;
      if (!el.contains(e.target)) setEmojiOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [emojiOpen]);

  const handleSend = async () => {
    if (sendBlocked) return;
    const text = inputText;
    const imgs = pendingImages;
    if ((!text.trim() && !imgs.length) || isSending) return;
    setEmojiOpen(false);
    setIsSending(true);
    try {
      await sendMessage({
        text: text.trim(),
        imageUrls: imgs.length ? imgs : undefined,
      });
      onMessageSent?.();
      setInputText('');
      setPendingImages([]);
    } catch (err) {
      void adminAlert(err instanceof Error ? err.message : '전송에 실패했습니다.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const canSend =
    !sendBlocked && (inputText.trim().length > 0 || pendingImages.length > 0) && !isSending;

  const charCount = inputText.length;

  const openEndSession = () => {
    if (!onEndChat || readOnly) return;
    setFarewellText(FAREWELL_PRESETS[0]);
    setEndSessionOpen(true);
  };

  const flushDraftThen = async (then: () => void) => {
    const text = inputText.trim();
    const imgs = pendingImages;
    if ((text.length > 0 || imgs.length > 0) && !isSending) {
      setIsSending(true);
      try {
        await sendMessage({
          text,
          imageUrls: imgs.length ? imgs : undefined,
        });
        onMessageSent?.();
        setInputText('');
        setPendingImages([]);
      } finally {
        setIsSending(false);
      }
    }
    setEmojiOpen(false);
    then();
  };

  const handleLeaveToList = async () => {
    if (!onEndChat) return;
    if (readOnly) {
      setEndSessionOpen(false);
      onEndChat();
      return;
    }
    if (!(await adminConfirm('목록으로 돌아갈까요? (저장되지 않은 입력은 먼저 전송됩니다.)'))) return;
    await flushDraftThen(() => {
      setEndSessionOpen(false);
      onEndChat();
    });
  };

  const handleLeaveRoomDelete = async () => {
    if (!onLeaveRoomDelete || !leaveEnabled) return;
    if (!(await adminConfirm('이 방의 상담내용을 삭제하고 방을 나가시겠습니까? 삭제 후 복구할 수 없습니다.'))) return;
    try {
      await onLeaveRoomDelete(roomId);
      setEndSessionOpen(false);
      onEndChat?.();
    } catch (e) {
      void adminAlert(e instanceof Error ? e.message : '채팅방 삭제에 실패했습니다.', 'error');
    }
  };

  /** 인사말 + 자동 '상담종료' 한 덩어리 전송 → 방 종료 → 동일 이용자 새 방(부모 처리) */
  const handleFarewellAndEnd = async () => {
    const t = farewellText.trim();
    if (!t) {
      void adminAlert('인사말을 입력하거나 프리셋을 선택해 주세요.', 'info');
      return;
    }
    if (isSending || readOnly) return;
    setIsSending(true);
    try {
      const body = `${t}\n\n상담종료`;
      await sendMessage({ text: body });
      onMessageSent?.();
      await chatRepo.closeChatSession?.(roomId);
      if (onFarewellSessionClosed) {
        await onFarewellSessionClosed(roomId);
      } else {
        await chatRepo.createFollowUpChatRoom?.(roomId).catch(() => {});
        await refresh();
      }
      setLeaveEnabled(true);
      setEndSessionOpen(false);
      window.setTimeout(() => scrollToBottom(), 150);
    } catch (err) {
      void adminAlert(err instanceof Error ? err.message : '종료 처리 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const addImageFiles = useCallback(
    async (rawFiles: File[]) => {
      if (!rawFiles.length || sendBlocked || isSending) return;
      const filtered = rawFiles.filter((f) => isLikelyImageFile(f));
      if (!filtered.length) {
        if (rawFiles.length > 0) {
          void adminAlert('이미지 형식만 첨부할 수 있습니다. (JPG, PNG, WebP, GIF 등)', 'info');
        }
        return;
      }

      const remaining = MAX_ATTACH - pendingImages.length;
      if (remaining <= 0) {
        void adminAlert(`사진은 최대 ${MAX_ATTACH}장까지 첨부할 수 있습니다.`, 'info');
        return;
      }
      const list = filtered.slice(0, remaining);
      setIsAddingImages(true);
      try {
        const next: string[] = [];
        for (const f of list) {
          try {
            const encoded = await encodeImageFileForChatMessage(f);
            if (encoded) next.push(encoded);
          } catch (err) {
            console.error(err);
            void adminAlert(err instanceof Error ? err.message : '이미지 처리에 실패했습니다.', 'error');
          }
        }
        if (next.length) {
          setPendingImages((prev) => [...prev, ...next].slice(0, MAX_ATTACH));
          window.setTimeout(() => textareaRef.current?.focus(), 0);
        } else if (list.length > 0) {
          void adminAlert('이미지를 불러오지 못했습니다. 다른 형식(JPG, PNG)으로 저장한 뒤 다시 시도해 주세요.', 'error');
        }
      } finally {
        setIsAddingImages(false);
      }
    },
    [readOnly, isSending, pendingImages.length],
  );

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    /** value 초기화 전에 File 배열로 복사해야 함 — 일부 브라우저는 reset 직후 FileList 가 비어 조용히 실패함 */
    const snapshot = input.files?.length ? Array.from(input.files) : [];
    input.value = '';
    if (!snapshot.length) return;
    void addImageFiles(snapshot);
  };

  const handlePasteImages = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (sendBlocked || isSending || isAddingImages) return;
      const items = e.clipboardData?.items;
      if (!items?.length) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind === 'file') {
          const f = it.getAsFile();
          if (f && isLikelyImageFile(f)) files.push(f);
        }
      }
      if (!files.length) return;
      e.preventDefault();
      void addImageFiles(files);
    },
    [readOnly, isSending, isAddingImages, addImageFiles],
  );

  const filePickDisabled =
    sendBlocked || isSending || isAddingImages || pendingImages.length >= MAX_ATTACH;

  const removePendingAt = (i: number) => {
    setPendingImages((prev) => prev.filter((_, idx) => idx !== i));
  };

  const insertEmoji = (ch: string) => {
    if (readOnly) return;
    setInputText((t) => t + ch);
    textareaRef.current?.focus();
  };

  const vesselClass = `ilk-nexus-vessel relative flex min-h-[240px] flex-1 flex-col overflow-hidden ${!isSupportMode ? 'ilk-nexus-vessel--purple' : ''} ${className}`;

  return (
    <div className={vesselClass}>
      <div className="ilk-nexus-lights" aria-hidden />

      <div className="ilk-nexus-chrome">
        <header className="ilk-nexus-head">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-0.5 shrink-0 rounded-full p-1.5 text-white/65 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              <div
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border sm:h-12 sm:w-12 ${
                  isSupportMode
                    ? 'border-cyan-400/45 bg-gradient-to-br from-cyan-500/35 via-slate-900/40 to-sky-950/50 shadow-[0_0_24px_rgba(34,211,238,0.25)]'
                    : 'border-purple-400/45 bg-gradient-to-br from-purple-500/35 via-slate-900/40 to-fuchsia-950/50 shadow-[0_0_20px_rgba(168,85,247,0.2)]'
                }`}
              >
                {isSupportMode ? (
                  <Bot size={22} className="text-cyan-100" />
                ) : (
                  <User size={20} className="text-purple-100" />
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 ${
                    isSupportMode ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.65)]' : 'bg-white/40'
                  }`}
                >
                  <Radio size={9} className="text-white" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="truncate bg-gradient-to-r from-white via-cyan-50 to-sky-100 bg-clip-text text-sm font-bold tracking-tight text-transparent sm:text-base">
                    {title}
                  </h4>
                  {isSupportMode && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-gradient-to-r from-cyan-500/20 to-teal-600/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-cyan-50 shadow-[0_0_16px_rgba(34,211,238,0.2)]">
                      <Sparkles size={10} className="text-cyan-200" /> Live
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-400 sm:text-[11px]">{subtitle}</p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 font-['Gugi'] text-[9px] text-slate-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                    세션 · {sessionLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 text-[9px] font-medium text-slate-400">
                    <Layers size={10} className="text-cyan-400/90" />
                    메시지 {messages.length}
                  </span>
                  {isSupportMode && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[9px] font-semibold text-cyan-100/95">
                      AI 보조
                    </span>
                  )}
                  {onEndChat && !readOnly && (
                    <button
                      type="button"
                      onClick={() => openEndSession()}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[9px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                    >
                      <PhoneOff size={10} className="shrink-0" />
                      상담 종료
                    </button>
                  )}
                  {onLeaveRoomDelete && (
                    <button
                      type="button"
                      disabled={!leaveEnabled}
                      onClick={() => void handleLeaveRoomDelete()}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[9px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      방 나가기
                    </button>
                  )}
                  {isSupportMode && (
                    <>
                      <div className="ilk-nexus-hud ml-auto hidden sm:flex" title="채널 활성" aria-hidden>
                        <span />
                        <span />
                        <span />
                      </div>
                      <Activity size={14} className="hidden text-cyan-400/50 sm:block sm:ml-0" aria-hidden />
                    </>
                  )}
                </div>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] p-2 text-white/50 transition-colors hover:border-white/20 hover:bg-white/12 hover:text-white"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </header>

        {readOnly && (
          <div className="mx-3 mt-2 shrink-0 rounded-xl border border-amber-500/35 bg-amber-950/40 px-3 py-2 text-center text-[11px] font-semibold text-amber-100/95">
            <p className="m-0">
              종료된 상담입니다. 메시지를 보내거나 받을 수 없습니다. 동일 이용자의 새 문의는 목록의 새 상담 방에서 이어집니다.
            </p>
            {onLeaveRoomDelete ? (
              <button
                type="button"
                disabled={!leaveEnabled}
                onClick={() => void handleLeaveRoomDelete()}
                className="mt-2 rounded-lg border border-rose-400/45 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
              >
                방나가기
              </button>
            ) : null}
          </div>
        )}

        <div className="ilk-nexus-feed-wrap flex-1 min-h-0">
          <div ref={scrollRef} className="ilk-nexus-feed">
            <div className="ilk-nexus-spine" aria-hidden />
            <div className="ilk-nexus-stack">
              {messages.length === 0 && (
                <div className="ilk-nexus-empty">
                  <p>아직 메시지가 없습니다</p>
                  <p>
                    {messageSendDisabled
                      ? '비회원 문의는 PC 관리자에서 답장을 보낼 수 없습니다. (내용 확인만 가능)'
                      : '아래 입력창에서 문의를 남기면 AI 상담원이 함께 응답합니다.'}
                  </p>
                </div>
              )}

              {messages.map((msg, idx) => (
                <NexusChatMessageRow
                  key={msg.id}
                  msg={msg}
                  idx={idx}
                  isMe={msg.senderId === currentUser.id}
                  currentUser={currentUser}
                />
              ))}
              <div ref={bottomSentinelRef} className="h-px w-full shrink-0 scroll-mt-2" aria-hidden />
            </div>
          </div>
        </div>

        {endSessionOpen && onEndChat && (
          <div
            className="fixed inset-0 z-[200] flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ilk-end-session-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-cyan-500/30 bg-slate-950/95 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
              <h4 id="ilk-end-session-title" className="m-0 text-sm font-bold text-white">
                상담 종료
              </h4>
              <p className="mt-1.5 mb-3 text-[11px] leading-relaxed text-slate-400">
                「인사말 전송 후 종료」를 누르면 인사말 아래에 <span className="font-semibold text-slate-200">상담종료</span>가 붙어 한 번에
                전송되고, 이 방은 종료되어 더 이상 주고받을 수 없습니다. 동일 이용자의 다음 문의는{' '}
                <span className="font-semibold text-cyan-200/90">새 상담 방</span>에서 진행됩니다.
              </p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {FAREWELL_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-cyan-100/90 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/10"
                    onClick={() => setFarewellText(p)}
                  >
                    {p.length > 22 ? `${p.slice(0, 22)}…` : p}
                  </button>
                ))}
              </div>
              <textarea
                value={farewellText}
                onChange={(e) => setFarewellText(e.target.value)}
                rows={3}
                className="mb-3 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500/45"
                placeholder="인사말을 입력하세요…"
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <button
                  type="button"
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
                  onClick={() => setEndSessionOpen(false)}
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-50"
                  onClick={() => void handleFarewellAndEnd()}
                >
                  인사말 전송 후 종료
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  className="rounded-xl border border-rose-500/45 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-50 hover:bg-rose-500/30 disabled:opacity-50"
                  onClick={() => void handleLeaveToList()}
                >
                  목록으로 나가기
                </button>
              </div>
            </div>
          </div>
        )}

        <footer ref={dockRef} className="ilk-nexus-dock">
          {emojiOpen && (
            <div className="ilk-nexus-emoji-pop" role="dialog" aria-label="이모티콘 선택">
              <div className="ilk-nexus-emoji-tabs">
                {CHAT_EMOJI_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={`ilk-nexus-emoji-tab ${emojiCatKey === c.key ? 'ilk-nexus-emoji-tab--on' : ''}`}
                    onClick={() => setEmojiCatKey(c.key)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="ilk-nexus-emoji-grid">
                {emojiGrid.map((ch, i) => (
                  <button
                    key={`${emojiCatKey}-${i}-${ch}`}
                    type="button"
                    className="ilk-nexus-emoji-cell"
                    onClick={() => insertEmoji(ch)}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="ilk-nexus-compose-shell">
            <div className="ilk-nexus-slab ilk-nexus-slab--v2">
              <div className="ilk-nexus-slab-head">
                <div className="ilk-nexus-slab-head-left">
                  <span className="ilk-nexus-compose-label">메시지</span>
                  <div className="ilk-nexus-compose-inline-tools">
                    <label
                      title={`사진 첨부 · 입력란에 이미지 붙여넣기·파일 끌어다 놓기 가능 (전송 시 긴 변 최대 ${CHAT_MESSAGE_IMAGE_MAX_SIDE_PX}px)`}
                      className={`ilk-nexus-tool ilk-nexus-tool--file relative overflow-visible ${filePickDisabled ? 'cursor-not-allowed opacity-35' : 'cursor-pointer'}`}
                    >
                      <span
                        className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center"
                        aria-hidden
                      >
                        <ImagePlus size={17} strokeWidth={2} />
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={filePickDisabled}
                        className="ilk-chat-file-in-label"
                        aria-label="사진 첨부"
                        onChange={onFileChange}
                      />
                    </label>
                    <button
                      type="button"
                      className={`ilk-nexus-tool ${emojiOpen ? 'ilk-nexus-tool--on' : ''}`}
                      title="이모티콘"
                      disabled={sendBlocked || isSending}
                      onClick={() => setEmojiOpen((o) => !o)}
                    >
                      <Smile size={17} strokeWidth={2} />
                    </button>
                  </div>
                </div>
                <span className="ilk-nexus-compose-hint min-w-0 shrink-0 text-right">
                  Enter 전송 · Shift+Enter 줄바꿈 · {charCount.toLocaleString()}자
                </span>
              </div>

              <div
                className="ilk-nexus-input-well ilk-nexus-input-well--paper"
                onPointerDownCapture={() => setEmojiOpen(false)}
                onDragOver={(e) => {
                  if (sendBlocked || isSending || isAddingImages || pendingImages.length >= MAX_ATTACH) return;
                  if (![...e.dataTransfer.types].includes('Files')) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                }}
                onDrop={(e) => {
                  if (sendBlocked || isSending || isAddingImages || pendingImages.length >= MAX_ATTACH) return;
                  e.preventDefault();
                  const dropped = Array.from(e.dataTransfer.files ?? []).filter((f) => isLikelyImageFile(f));
                  if (dropped.length) void addImageFiles(dropped);
                }}
              >
                <div className="ilk-nexus-compose-editor">
                  {pendingImages.length > 0 && (
                    <div
                      className="ilk-nexus-attach-strip ilk-nexus-attach-strip--in-well"
                      role="region"
                      aria-label="첨부된 사진"
                    >
                      {pendingImages.map((src, i) => (
                        <div key={`${i}-${src.slice(0, 64)}`} className="ilk-nexus-attach-chip">
                          <img src={src} alt="" className="ilk-nexus-attach-thumb" />
                          <button
                            type="button"
                            className="ilk-nexus-attach-remove"
                            onClick={() => removePendingAt(i)}
                            aria-label="첨부 삭제"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="ilk-nexus-field-pad">
                    <textarea
                      ref={textareaRef}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onFocus={() => setEmojiOpen(false)}
                      onPaste={handlePasteImages}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      disabled={sendBlocked || isSending}
                      readOnly={sendBlocked}
                      rows={2}
                      placeholder="문의 내용을 입력하세요…"
                      autoComplete="off"
                      className="ilk-nexus-field"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sendBlocked || !canSend}
                  className="ilk-nexus-launch"
                  title="전송"
                >
                  {isSending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} strokeWidth={2.25} />}
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default ChatWindow;
