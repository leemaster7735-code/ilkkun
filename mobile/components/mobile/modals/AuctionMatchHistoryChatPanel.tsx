import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, Smile, X } from 'lucide-react';
import {
  appendAuctionMatchMessage,
  loadAuctionMatchMessages,
  subscribeAuctionMatchChat,
} from '../../../services/chat/auctionMatchChatStore';
import type { TradeChatMessage } from '../../../services/menuIsolation/aggregateMenuTradeChat';

const EMOJI_GRID: string[] = [
  '😀', '😃', '😄', '😁', '😅', '😂', '🤣', '🙂', '😊', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶',
  '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐',
  '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬',
  '👍', '👎', '👌', '🤌', '✌️', '🤞', '🤟', '🤘', '🤙', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '💪', '🦾', '💅', '🤳', '💯', '🔥', '✨', '⭐', '🌟', '💫', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️',
  '🎉', '🎊', '🎁', '🏆', '🥇', '🥈', '🥉', '⚡', '☀️', '🌙', '☁️', '⛈️', '🌈', '☕', '🍀', '🐶', '🐱', '🐻', '🦊', '🐸', '🐵', '🙈', '🙉', '🙊',
  '🦄', '🐲', '🐳', '🦋', '🐝', '🐧', '🦆', '🐙', '🦑', '🐬', '🦖', '🐢', '🐍', '🦎', '🐭', '🐹', '🐰', '🦁', '🐯', '🐮', '🐷', '🐽', '🐔', '🐣', '🦅', '🦉', '🦇',
  '🌺', '🌸', '💐', '🌷', '🥀', '🌻', '🌼', '🌹', '🪷', '🍀', '🌿', '🍃', '🪴', '🌴', '🌵',
  '🍕', '🍔', '🍟', '🌭', '🍿', '🧁', '🍰', '🎂', '🍫', '🍬', '🍭', '🍪', '🍩', '🍜', '🍱', '🍣', '🍙', '🥟', '🍺', '🍻', '🥂', '🍾', '🧃', '🥤', '☕', '🍵',
  '🚗', '🚕', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚜', '✈️', '🛫', '🚀', '🛸', '⛵', '🚢', '🚲', '🛵', '🏠', '🏢', '🗼', '🌉',
  '🎵', '🎶', '🎼', '🎹', '🎸', '🥁', '🎤', '🎧', '🎬', '📷', '📸', '🎮', '🕹️', '🎯', '🎲', '🃏', '🀄', '♠️', '♥️', '♦️', '♣️',
  '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏓', '🏸', '🥊', '🏋️', '🤸', '⛷️', '🏂', '🏄', '🏊', '🚴',
  '💎', '👑', '💍', '🔔', '📌', '📎', '✏️', '📝', '💼', '🛒', '💡', '🔦', '🔋', '🔑', '🧸', '🎀', '🧧', '🪙',
  '🇰🇷', '🇺🇸', '🇯🇵', '🇨🇳', '🇻🇳', '🇹🇭', '🇬🇧', '🇫🇷', '🇩🇪', '🇮🇹', '🇪🇸', '🇧🇷', '🇦🇺', '🇨🇦', '🇲🇽', '🇮🇳',
  '0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟', '💯', '✅', '❌', '❓', '❗', '‼️', '⁉️', '⭕', '🅾️',
];

async function compressImageFile(file: File, maxW = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const AuctionMatchHistoryChatPanel: React.FC<{
  matchId: string | number;
  userName: string;
  viewerUserId: string;
  heightPx?: number;
  /** 모바일 키보드 대비: 상·하단 고정 UI 숨김 연동 */
  onComposerFocus?: () => void;
  onComposerBlur?: () => void;
  onAfterMessageSent?: () => void;
}> = ({
  matchId,
  userName,
  viewerUserId,
  heightPx = 380,
  onComposerFocus,
  onComposerBlur,
  onAfterMessageSent,
}) => {
  const mid = String(matchId);
  const [messages, setMessages] = useState<TradeChatMessage[]>(() => loadAuctionMatchMessages(mid));
  const [input, setInput] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const refresh = useCallback(() => {
    setMessages(loadAuctionMatchMessages(mid));
  }, [mid]);

  useEffect(() => {
    return subscribeAuctionMatchChat(mid, refresh);
  }, [mid, refresh]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = () => {
    const text = String(input || '').trim();
    if (!text && !pendingImage) return;
    appendAuctionMatchMessage(mid, {
      senderId: viewerUserId || `name:${userName}`,
      senderName: userName,
      text: text || (pendingImage ? '[사진]' : ''),
      imageDataUrl: pendingImage || undefined,
    });
    setInput('');
    setPendingImage(null);
    setShowEmoji(false);
    refresh();
    onAfterMessageSent?.();
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  return (
    <div
      className="flex h-full w-full min-h-0 flex-col overflow-hidden rounded-none border-0 bg-[#070b14]"
      style={{ height: heightPx, maxHeight: heightPx }}
    >
      <div className="shrink-0 border-b border-white/10 bg-gradient-to-r from-stone-950 via-slate-950 to-stone-950 px-3 py-2.5">
        <p className="text-center text-[10px] font-semibold uppercase tracking-[0.32em] text-amber-200/90">
          거래 메시지
        </p>
      </div>
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-2 space-y-2 [-webkit-overflow-scrolling:touch]"
      >
        {messages.length === 0 ? (
          <p className="text-center text-[10px] text-white/35 py-6">첫 메시지를 남겨 보세요.</p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === viewerUserId || m.senderName === userName;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-2.5 py-1.5 border ${
                    mine
                      ? 'bg-amber-600/25 border-amber-400/35 text-amber-50'
                      : 'bg-slate-800/90 border-white/10 text-white/90'
                  }`}
                >
                  <p className="text-[9px] font-bold opacity-70 mb-0.5">{m.senderName}</p>
                  {m.imageDataUrl ? (
                    <img
                      src={m.imageDataUrl}
                      alt=""
                      className="max-w-full rounded-lg mb-1 max-h-40 object-contain bg-black/30"
                    />
                  ) : null}
                  {m.text ? <p className="text-[11px] leading-snug whitespace-pre-wrap break-words">{m.text}</p> : null}
                  <p className="text-[8px] opacity-45 mt-0.5 tabular-nums">
                    {new Date(m.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
      {pendingImage ? (
        <div className="shrink-0 px-2 py-1 flex items-center gap-2 border-t border-white/10 bg-black/30">
          <img src={pendingImage} alt="" className="h-12 w-12 rounded object-cover" />
          <button
            type="button"
            onClick={() => setPendingImage(null)}
            className="ml-auto p-1 rounded-full bg-white/10 text-white/70"
            aria-label="사진 취소"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
      {showEmoji ? (
        <div className="shrink-0 max-h-[10.5rem] overflow-y-auto overscroll-contain border-t border-white/10 bg-slate-900/95 p-2 [-webkit-overflow-scrolling:touch]">
          <div className="grid grid-cols-8 gap-0.5 sm:grid-cols-10">
            {EMOJI_GRID.map((em) => (
              <button
                key={em}
                type="button"
                className="h-8 w-8 flex items-center justify-center text-base hover:bg-white/10 rounded active:scale-90"
                onClick={() => {
                  setInput((v) => v + em);
                }}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="shrink-0 flex items-end gap-1.5 border-t border-white/10 bg-slate-950/95 p-2 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]">
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (f.size > 12 * 1024 * 1024) return;
          void compressImageFile(f).then(setPendingImage).catch(() => {});
        }} />
        <button
          type="button"
          className="shrink-0 rounded-lg bg-white/10 p-2 text-white/80"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileRef.current?.click()}
          aria-label="사진 첨부"
        >
          <ImagePlus size={18} />
        </button>
        <button
          type="button"
          className={`shrink-0 rounded-lg p-2 ${showEmoji ? 'bg-amber-500/30 text-amber-100' : 'bg-white/10 text-white/80'}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShowEmoji((v) => !v)}
          aria-label="이모지"
        >
          <Smile size={18} />
        </button>
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() => onComposerFocus?.()}
          onBlur={() => onComposerBlur?.()}
          rows={1}
          placeholder="메시지 입력"
          inputMode="text"
          enterKeyHint="send"
          className="min-h-[2.75rem] max-h-24 flex-1 resize-y rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-[13px] leading-snug text-white outline-none placeholder:text-white/35 focus:border-amber-400/40"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={send}
          className="shrink-0 rounded-xl bg-amber-500 p-2.5 text-stone-950"
          aria-label="전송"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
};
